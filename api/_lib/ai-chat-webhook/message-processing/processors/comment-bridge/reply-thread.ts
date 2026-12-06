/**
 * Comment Bridge — Reply-Thread Awareness
 * ─────────────────────────────────────────────────────────────────────────
 * A comment webhook can be a TOP-LEVEL comment on the post OR a nested REPLY
 * to another comment. The two are completely different conversations:
 *   • top-level  → customer talking to the PAGE about the post
 *   • reply→page → customer continuing a thread WE started (always engage)
 *   • reply→user → two people talking to EACH OTHER (engage only if the AI
 *                  judges the reply is actually directed at / useful for the
 *                  page — or never, per the operator's setting)
 *
 * This module detects which case we're in and fetches the PARENT comment
 * (author + text) from the Graph API so the AI is grounded in the actual
 * thread instead of reading the reply as a context-free comment.
 *
 * Razex Xelite — single responsibility: thread topology → grounded context.
 */

import { getSupabaseClient } from '../../../../services/supabase.js';

interface CommentEventValue {
    post_id: string;
    comment_id: string;
    parent_id?: string;
}

/** The parent comment a reply points at, resolved from the Graph API. */
export interface ParentCommentContext {
    /** Graph id of the parent comment. */
    commentId: string;
    /** Author's id (page-scoped). Empty when Graph withholds it. */
    authorId: string;
    /** Author's public display name. Empty when unavailable. */
    authorName: string;
    /** Parent comment text (may be empty for media-only comments). */
    message: string;
    /** True when the parent comment was written by the page itself —
     *  i.e. the customer is replying directly TO US. */
    isPageComment: boolean;
}

/**
 * True when the webhook event is a nested reply to another comment.
 * Facebook sets `parent_id` = `post_id` for top-level comments and
 * `parent_id` = the parent COMMENT id for replies (Instagram likewise).
 */
export function isReplyToComment(value: CommentEventValue): boolean {
    const parentId = value.parent_id;
    if (!parentId) return false;
    return parentId !== value.post_id && parentId !== value.comment_id;
}

/**
 * Fetch the parent comment's author + text so the AI can see WHO the
 * commenter is replying to and WHAT was said. Best-effort: returns null on
 * any failure — callers must treat "unknown parent" as a top-level comment
 * rather than blocking the pipeline.
 */
export async function fetchParentComment(
    parentCommentId: string,
    accessToken: string,
    pageId: string,
): Promise<ParentCommentContext | null> {
    // ── Ground truth first: is this a comment WE posted? ──────────────────
    // Graph's `from` on a page-authored comment is unreliable — it is omitted
    // outright under some token/permission scopes, which used to make our own
    // comment look like a stranger's (authorId === '' !== pageId). The customer
    // was then judged to be replying to "another user", hit the fail-closed
    // thread gate, and got silently ignored mid-conversation.
    //
    // We POSTED that comment, so we already know it is ours: the bridge records
    // its id on the assistant chat_log. Trust our own record over Graph.
    const ours = await lookupOwnComment(parentCommentId, pageId);
    if (ours) return ours;

    try {
        const res = await fetch(
            `https://graph.facebook.com/v25.0/${parentCommentId}?fields=from{id,name},message&access_token=${accessToken}`,
        );
        if (!res.ok) return null;
        const data = await res.json();
        const authorId = data?.from?.id ? String(data.from.id) : '';
        return {
            commentId: parentCommentId,
            authorId,
            authorName: data?.from?.name ? String(data.from.name) : '',
            message: data?.message ? String(data.message) : '',
            isPageComment: !!authorId && authorId === pageId,
        };
    } catch {
        return null;
    }
}

/**
 * Resolve a parent comment from our OWN chat_logs — returns a context only
 * when we posted that comment (bridge public reply or DM-mode ack).
 * Best-effort: any failure returns null so the Graph path still runs.
 */
async function lookupOwnComment(
    parentCommentId: string,
    pageId: string,
): Promise<ParentCommentContext | null> {
    try {
        const supabase = getSupabaseClient();
        const { data } = await supabase
            .from('chat_logs')
            .select('message')
            .eq('page_id', pageId)
            .eq('role', 'assistant')
            .eq('metadata->>comment_id', String(parentCommentId))
            .limit(1);

        if (!data?.length) return null;

        return {
            commentId: parentCommentId,
            authorId: pageId,
            authorName: '',
            message: data[0]?.message ? String(data[0].message) : '',
            isPageComment: true,
        };
    } catch {
        return null;
    }
}

/**
 * True when we have ALREADY exchanged comments with this commenter under this
 * post — i.e. the page is demonstrably part of this thread.
 *
 * This is the Graph-independent safety net. Proving "the parent comment is
 * ours" relies on Graph's `from` field, which is omitted for page-authored
 * comments under some token scopes; when that proof fails, a customer replying
 * to US would otherwise fall into the fail-closed user↔user gate and be
 * silently ghosted mid-conversation. Our own chat_logs settle it without
 * asking Facebook anything.
 */
export async function hasThreadWithCommenter(
    pageId: string,
    commenterPsid: string,
    postId: string,
): Promise<boolean> {
    try {
        const supabase = getSupabaseClient();
        const { data } = await supabase
            .from('chat_logs')
            .select('id')
            .eq('page_id', pageId)
            .eq('user_sender_id', commenterPsid)
            .eq('role', 'assistant')
            .eq('metadata->>post_id', String(postId))
            .limit(1);

        return !!data?.length;
    } catch {
        // Unknown → let the normal gates decide; never engage on a DB error.
        return false;
    }
}

/**
 * One grounding line describing the reply-thread situation, injected into the
 * AI's context. Written in the same Darija register as the rest of the
 * grounding notes so the model treats it as system context, not user text.
 */
export function buildReplyThreadNote(parent: ParentCommentContext, commenterName?: string): string {
    const who = commenterName ? `"${commenterName}"` : 'الزبون';
    const snippet = parent.message ? parent.message.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    if (parent.isPageComment) {
        return `[سياق الثريد: ${who} راه يرد مباشرة على تعليق كتبتيه إنت (الصفحة)${snippet ? `: "${snippet}"` : ''} — كمّل المحادثة معاه بشكل طبيعي.]`;
    }
    const author = parent.authorName ? `"${parent.authorName}"` : 'شخص آخر';
    return `[سياق الثريد: ${who} ماشي يهدر معانا مباشرة — راه يرد على تعليق تاع ${author}${snippet ? ` اللي قال: "${snippet}"` : ''}. رد غير إذا كان الرد يخص الصفحة ولا يفيد الزبون.]`;
}
