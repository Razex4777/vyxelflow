/**
 * Facebook Graph API — Comments & Posts
 * ─────────────────────────────────────────────────────────────────────────
 * Everything that touches public-facing post/comment objects lives here:
 *   • Public reply        → sendCommentReply
 *   • Private reply (DM)  → sendPrivateReply (with can_reply_privately probe)
 *   • Attachment lookup   → getCommentAttachment
 *   • Hide / unhide       → hideComment / unhideComment
 *   • Hard delete         → deleteComment
 *   • Page-level ban      → banUserFromPage
 *   • Post fetch          → getPostDetails (text + media for grounding)
 *
 * Razex Xelite — single source for the moderation + bridge
 * processors so they don't have to re-invent Graph schema details.
 */

import { FB_BASE_URL, baseUrlFor } from './constants.js';
import type {
    CommentAttachment,
    PostDetails,
    PrivateReplyResult,
    SendOptions,
} from './types.js';

// ───────────────────────────────────────────────────────────────────────────
// Public reply — POST /{comment-id}/comments
// ───────────────────────────────────────────────────────────────────────────

/**
 * Reply publicly to a comment on a post.
 *
 * @param commentId - The ID of the comment to reply to
 * @param text - The reply text
 * @param token - Page access token
 */
export async function sendCommentReply(
    commentId: string,
    text: string,
    token: string,
    options?: SendOptions,
): Promise<{ success: boolean; commentId?: string }> {
    const trimmedCommentId = commentId?.trim();
    const trimmedText = text?.trim();

    if (!trimmedCommentId || !trimmedText) {
        console.error('[FB] sendCommentReply failed: invalid input');
        return { success: false };
    }

    try {
        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/${trimmedCommentId}/comments`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ message: trimmedText }),
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            console.error(`[FB] Comment reply error:`, errData?.error?.message || res.statusText);
            return { success: false };
        }

        const data = await res.json().catch(() => ({}));
        return { success: true, commentId: data?.id };
    } catch (e) {
        console.error('[FB] Comment reply network error:', e);
        return { success: false };
    }
}

// ───────────────────────────────────────────────────────────────────────────
// Private reply — Send API with recipient.comment_id
// ───────────────────────────────────────────────────────────────────────────

/**
 * Cheap pre-check: ask Graph whether the page is even allowed to private-reply
 * to a given comment. Saves us a wasted POST when Meta has already decided no.
 *
 * Returns:
 *   - true  → green light, attempt the POST
 *   - false → comment exists but can_reply_privately is false (Dev Mode gating,
 *             >7d age, page already replied, or commenter ineligible)
 *   - null  → couldn't even read the comment (permissions / 404 / network)
 */
async function canReplyPrivately(
    commentId: string,
    token: string,
    platform: 'facebook' | 'instagram',
): Promise<{ allowed: boolean | null; rawError?: { code?: number; subcode?: number; message?: string } }> {
    const baseUrl = baseUrlFor(platform);
    try {
        const res = await fetch(`${baseUrl}/${commentId}?fields=can_reply_privately`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || body?.error) {
            return {
                allowed: null,
                rawError: {
                    code: body?.error?.code,
                    subcode: body?.error?.error_subcode,
                    message: body?.error?.message,
                },
            };
        }
        return { allowed: body.can_reply_privately === true };
    } catch (e) {
        return { allowed: null, rawError: { message: e instanceof Error ? e.message : 'network' } };
    }
}

/**
 * Send a Private Reply (DM) to the author of a public comment.
 *
 * Razex Xelite — used by the Comment Moderation educate-offender path.
 *
 * IMPORTANT — endpoint shape:
 *   We use the canonical Send API:
 *     POST /me/messages  with  recipient: { comment_id: ... }
 *   NOT the legacy `POST /{comment_id}/private_replies` path. The legacy
 *   path returns `100/33 GraphMethodException "Object does not exist"` on
 *   v18+, even when `can_reply_privately: true`. Tested live on v25.0
 *   with all the right scopes — only Send API works in 2026.
 *
 * Constraints (per Meta docs, 2024+):
 *   - Must be sent within 7 days of the comment being posted.
 *   - One private reply per top-level comment per author.
 *   - Requires `pages_messaging` (Live mode + Advanced Access for non-tester
 *     recipients). Admins/Devs/Testers receive in Dev mode.
 *
 * The function returns a structured result so callers can persist the real
 * cause of failure in `protocol_logs.metadata.dm_status` instead of guessing.
 */
export async function sendPrivateReply(
    commentId: string,
    text: string,
    token: string,
    options?: SendOptions,
): Promise<PrivateReplyResult> {
    const trimmedCommentId = commentId?.trim();
    const trimmedText = text?.trim();

    if (!trimmedCommentId || !trimmedText) {
        console.error('[FB] sendPrivateReply failed: invalid input');
        return { ok: false, reason: 'invalid_input' };
    }

    const platform = options?.platform === 'instagram' ? 'instagram' : 'facebook';

    // Pre-flight: don't waste a Send API call when Meta has already said no.
    // (e.g. comment >7d old, page lacks Advanced Access for that recipient).
    const probe = await canReplyPrivately(trimmedCommentId, token, platform);
    if (probe.allowed === false) {
        console.warn(
            `[FB] sendPrivateReply skipped: can_reply_privately=false for ${trimmedCommentId} ` +
                `(>7d old, already replied, or page can't DM this commenter)`,
        );
        return {
            ok: false,
            reason: 'cannot_reply_privately',
            errorMessage:
                'Page not allowed to private-reply to this comment. Common causes: comment older than 7 days, ' +
                'already replied to, or page lacks Advanced Access on pages_messaging for this commenter.',
        };
    }
    // probe.allowed === null → couldn't read the comment; let the POST surface
    // the canonical error.

    try {
        const baseUrl = baseUrlFor(platform);
        const res = await fetch(`${baseUrl}/me/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                recipient: { comment_id: trimmedCommentId },
                message: { text: trimmedText },
            }),
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            const e = errData?.error || {};
            console.error(
                `[FB] sendPrivateReply Graph error: ${e.code}/${e.error_subcode ?? '-'} ` +
                    `${e.type || ''} — ${e.message || res.statusText} (fbtrace=${e.fbtrace_id || '-'})`,
            );
            return {
                ok: false,
                reason: 'graph_error',
                errorCode: e.code,
                errorSubcode: e.error_subcode,
                errorType: e.type,
                errorMessage: e.message || res.statusText,
                fbtraceId: e.fbtrace_id,
            };
        }
        return { ok: true, reason: 'sent' };
    } catch (e) {
        const message = e instanceof Error ? e.message : 'unknown';
        console.error('[FB] sendPrivateReply network error:', message);
        return { ok: false, reason: 'network_error', errorMessage: message };
    }
}

// ───────────────────────────────────────────────────────────────────────────
// Comment attachment lookup
// ───────────────────────────────────────────────────────────────────────────

/**
 * Fetch the attachment metadata for a comment. Returns null when the
 * comment has no media payload.
 *
 * Graph shape: `attachment{type,media{image{src},source}}`
 *   - photo / sticker → media.image.src (PNG/JPEG)
 *   - video / animated_image_share → media.source (MP4 / GIF)
 *
 * Razex Xelite — feeds the multimodal classifier without dragging the rest
 * of the codebase into Graph schema details.
 */
export async function getCommentAttachment(
    commentId: string,
    token: string,
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<CommentAttachment | null> {
    const baseUrl = baseUrlFor(options?.platform);
    try {
        const res = await fetch(
            `${baseUrl}/${commentId}?fields=attachment{type,media,target,url}`,
            { headers: { Authorization: `Bearer ${token}` } },
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok || body?.error) {
            // Most "no attachment" responses still return 200 with attachment=null,
            // so a non-OK here is a real error worth logging.
            const msg = body?.error?.message || res.statusText;
            console.warn('[FB] getCommentAttachment failed:', msg);
            return null;
        }
        const att = body?.attachment;
        if (!att) return null;

        // Guess mime from the URL extension since Graph doesn't always return it.
        const url: string | null =
            att?.media?.image?.src ?? att?.media?.source ?? att?.url ?? null;

        let mimeType: string | null = null;
        if (url) {
            const lower = url.toLowerCase();
            if (lower.includes('.jpg') || lower.includes('.jpeg')) mimeType = 'image/jpeg';
            else if (lower.includes('.png')) mimeType = 'image/png';
            else if (lower.includes('.webp')) mimeType = 'image/webp';
            else if (lower.includes('.gif')) mimeType = 'image/gif';
            else if (lower.includes('.mp4')) mimeType = 'video/mp4';
            else if (lower.includes('.mov')) mimeType = 'video/quicktime';
            // sticker shares are usually webp or animated png; let Gemini sniff
            else if (att.type === 'sticker' || att.type === 'sticker_share') mimeType = 'image/webp';
            else if (att.type === 'video' || att.type === 'share_video' || att.media?.source) {
                mimeType = 'video/mp4';
            }
            // otherwise returning null is already the default for mimeType instead of forcing 'image/jpeg'
        }

        return {
            type: att.type ?? 'unknown',
            mediaUrl: url,
            mimeType,
        };
    } catch (e) {
        console.warn('[FB] getCommentAttachment exception:', e instanceof Error ? e.message : e);
        return null;
    }
}

// ───────────────────────────────────────────────────────────────────────────
// Hide / unhide / delete
// ───────────────────────────────────────────────────────────────────────────

/**
 * Hide a comment via Graph API (sets is_hidden=true).
 * Hidden comments stay visible to the commenter and their friends but are
 * removed from the public-facing post. Reversible — call unhideComment to undo.
 */
export async function hideComment(
    commentId: string,
    token: string,
    options?: SendOptions,
): Promise<boolean> {
    return _setCommentHidden(commentId, token, true, options);
}

/** Unhide a previously hidden comment (sets is_hidden=false). */
export async function unhideComment(
    commentId: string,
    token: string,
    options?: SendOptions,
): Promise<boolean> {
    return _setCommentHidden(commentId, token, false, options);
}

async function _setCommentHidden(
    commentId: string,
    token: string,
    hidden: boolean,
    options?: SendOptions,
): Promise<boolean> {
    const trimmed = commentId?.trim();
    if (!trimmed) {
        console.error('[FB] hideComment failed: invalid commentId');
        return false;
    }
    try {
        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/${trimmed}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ is_hidden: hidden }),
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            console.error(
                `[FB] ${hidden ? 'hide' : 'unhide'}Comment error:`,
                errData?.error?.message || res.statusText,
            );
            return false;
        }
        return true;
    } catch (e) {
        console.error(`[FB] ${hidden ? 'hide' : 'unhide'}Comment network error:`, e);
        return false;
    }
}

/**
 * Permanently delete a comment via Graph API.
 * Irreversible — prefer hideComment for moderation unless you really need
 * the comment gone. Required for spam/PII removal where hiding isn't enough.
 */
export async function deleteComment(
    commentId: string,
    token: string,
    options?: SendOptions,
): Promise<boolean> {
    const trimmed = commentId?.trim();
    if (!trimmed) {
        console.error('[FB] deleteComment failed: invalid commentId');
        return false;
    }
    try {
        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/${trimmed}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            console.error('[FB] deleteComment error:', errData?.error?.message || res.statusText);
            return false;
        }
        return true;
    } catch (e) {
        console.error('[FB] deleteComment network error:', e);
        return false;
    }
}

// ───────────────────────────────────────────────────────────────────────────
// Page-level ban
// ───────────────────────────────────────────────────────────────────────────

/**
 * Ban a user from commenting on a page.
 *
 * Uses Graph's `POST /{page-id}/blocked?asid={user_id}` endpoint, which is
 * the canonical "block this commenter from the page" call. Once banned, the
 * user can still see public posts but cannot comment, react, or send
 * messages to the page.
 *
 * Razex Xelite — used by the Repeat Offender Tracker after `ban_threshold`
 * strikes accumulate within the rolling window.
 */
export async function banUserFromPage(
    pageId: string,
    offenderId: string,
    token: string,
): Promise<{ ok: boolean; errorMessage?: string; errorCode?: number }> {
    const trimmedPageId = pageId?.trim();
    const trimmedOffender = offenderId?.trim();
    if (!trimmedPageId || !trimmedOffender) {
        return { ok: false, errorMessage: 'invalid input' };
    }
    try {
        const url = `${FB_BASE_URL}/${trimmedPageId}/blocked?asid=${encodeURIComponent(trimmedOffender)}`;
        const res = await fetch(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            const e = errData?.error || {};
            console.error(
                `[FB] banUserFromPage error: ${e.code}/${e.error_subcode ?? '-'} ${e.message || res.statusText}`,
            );
            return { ok: false, errorMessage: e.message || res.statusText, errorCode: e.code };
        }
        return { ok: true };
    } catch (e) {
        const message = e instanceof Error ? e.message : 'unknown';
        console.error('[FB] banUserFromPage network error:', message);
        return { ok: false, errorMessage: message };
    }
}

// ───────────────────────────────────────────────────────────────────────────
// Post lookup — used by the Comment Bridge protocol for grounding
// ───────────────────────────────────────────────────────────────────────────

/**
 * Fetch the original post body + media URLs.
 * Used by the Comment Bridge protocol so Gemini can ground its reply in
 * what was actually shared (text + images + optional video). We only
 * request a small set of fields to keep latency low.
 *
 * Razex Xelite — public posts only. Private posts return 100/200 errors
 * which we treat as `null` and let the caller decide whether to skip or
 * reply blind.
 */
export async function getPostDetails(
    postId: string,
    token: string,
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<PostDetails | null> {
    const baseUrl = baseUrlFor(options?.platform);
    const platform = options?.platform;
    const fields = [
        'id',
        'message',
        'created_time',
        'permalink_url',
        'full_picture',
        'attachments{type,media_type,url,media,subattachments{type,media,url}}',
        // Engagement counts — cheap, no extra permission. Powers the AI's
        // "how hot is this post" context in the Comment Bridge.
        'shares',
        'reactions.summary(total_count).limit(0)',
        'comments.summary(total_count).limit(0)',
    ].join(',');

    try {
        // Fetch the post node AND its reach/impressions insights in PARALLEL —
        // the insights edge is a separate call, so running it alongside avoids
        // adding a round-trip. Insights need read_insights + page ownership; on
        // anything less it just resolves to {} and we ship the post without them.
        const [res, insights] = await Promise.all([
            fetch(
                `${baseUrl}/${encodeURIComponent(postId)}?fields=${encodeURIComponent(fields)}`,
                { headers: { Authorization: `Bearer ${token}` } },
            ),
            fetchPostInsights(postId, token, baseUrl, platform),
        ]);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            const code = err?.error?.code;
            // Code 10 / 100 — post belongs to another user/page that this token
            // cannot read (most common for @-mentions in personal-profile posts
            // and posts on other pages). Soft-warn so logs stay readable; the
            // caller will fall back to the inline mention text.
            if (code === 10 || code === 100) {
                console.warn(
                    `[FB] getPostDetails: token can't read ${postId} (code ${code}) — falling back to mention text`,
                );
            } else {
                console.warn('[FB] getPostDetails error:', err?.error?.message || res.statusText);
            }
            return null;
        }
        const data: any = await res.json();

        const imageUrls: string[] = [];
        const videoUrls: string[] = [];

        if (data.full_picture) imageUrls.push(data.full_picture);

        const walk = (att: any) => {
            if (!att) return;
            const mediaType = (att.media_type || att.type || '').toLowerCase();
            const src = att.media?.image?.src || att.media?.source || att.url;
            if (!src) return;
            if (mediaType.includes('video')) {
                if (att.media?.source) videoUrls.push(att.media.source);
            } else if (mediaType.includes('photo') || mediaType.includes('image') || mediaType.includes('album')) {
                imageUrls.push(src);
            }
        };
        for (const att of data.attachments?.data ?? []) {
            walk(att);
            for (const sub of att?.subattachments?.data ?? []) walk(sub);
        }

        // Dedupe & cap to keep prompt cheap.
        const dedupedImages = Array.from(new Set(imageUrls)).slice(0, 5);
        const dedupedVideos = Array.from(new Set(videoUrls)).slice(0, 1);

        return {
            id: data.id ?? postId,
            message: data.message ?? null,
            created_time: data.created_time ?? null,
            permalink_url: data.permalink_url ?? null,
            full_picture: data.full_picture ?? null,
            image_urls: dedupedImages,
            video_urls: dedupedVideos,
            reactions_count: data.reactions?.summary?.total_count,
            comments_count: data.comments?.summary?.total_count,
            shares_count: data.shares?.count,
            impressions: insights.impressions,
            reach: insights.reach,
        };
    } catch (err) {
        console.error('[FB] getPostDetails network error:', err);
        return null;
    }
}

/**
 * Best-effort reach/impressions for a post via the `/insights` edge.
 * Facebook uses `post_impressions` (views) + `post_impressions_unique` (reach);
 * Instagram media uses `impressions` + `reach`. Requires read_insights and page
 * ownership — on any failure (perms, non-owned post, edge error) it resolves to
 * `{}` so the caller still ships the post with its cheap counts.
 */
async function fetchPostInsights(
    postId: string,
    token: string,
    baseUrl: string,
    platform?: 'facebook' | 'instagram',
): Promise<{ impressions?: number; reach?: number }> {
    const metrics = platform === 'instagram'
        ? 'impressions,reach'
        : 'post_impressions,post_impressions_unique';
    try {
        const res = await fetch(
            `${baseUrl}/${encodeURIComponent(postId)}/insights?metric=${metrics}`,
            { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!res.ok) return {};
        const json: any = await res.json();
        const rows: any[] = json?.data ?? [];
        const valueOf = (name: string): number | undefined => {
            const row = rows.find((r) => r?.name === name);
            const v = row?.values?.[0]?.value;
            return typeof v === 'number' ? v : undefined;
        };
        return {
            impressions: valueOf(platform === 'instagram' ? 'impressions' : 'post_impressions'),
            reach: valueOf(platform === 'instagram' ? 'reach' : 'post_impressions_unique'),
        };
    } catch {
        return {};
    }
}
