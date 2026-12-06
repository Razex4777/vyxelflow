/**
 * Facebook Graph API — Shared types
 * ─────────────────────────────────────────────────────────────────────────
 * All shapes shared across messaging, reactions, media, and comment helpers.
 * Importers can grab these straight from the barrel
 *   `import type { SendResult, SendOptions } from '../services/facebook.js'`
 * exactly like before the split.
 */

import type { QuickReply } from '../supabase/types/messenger.js';

/** Send result with optional message ID. */
export interface SendResult {
    success: boolean;
    messageId?: string;
    /** Facebook error message (only set when success=false). */
    error?: string;
}

/** Send options for enhanced messages. */
export interface SendOptions {
    quickReplies?: QuickReply[];
    /** Quote-reply to specific message. */
    replyToMessageId?: string;
    platform?: 'facebook' | 'instagram';
}

/**
 * Rich result envelope for sendPrivateReply — surfaces Meta's full error
 * triplet (code/subcode/message + fbtrace_id) so callers can persist the
 * real cause of failure in protocol_logs.metadata, instead of silently
 * dropping a `false`.
 */
export interface PrivateReplyResult {
    ok: boolean;
    reason?:
        | 'sent'
        | 'invalid_input'
        | 'cannot_reply_privately' // can_reply_privately === false (Dev Mode / >7d / page can't DM)
        | 'graph_error'
        | 'network_error';
    errorCode?: number;
    errorSubcode?: number;
    errorType?: string;
    errorMessage?: string;
    fbtraceId?: string;
}

/** Comment attachment shape — what Gemini will be asked to look at. */
export interface CommentAttachment {
    type:
        | 'photo'
        | 'video'
        | 'animated_image_share'
        | 'sticker'
        | 'sticker_share'
        | 'link'
        | string;
    mediaUrl: string | null;
    mimeType: string | null;
}

/**
 * Post details — what we extract from a Graph `/{post-id}?fields=...` lookup.
 * Used by the Mention Responder so Gemini can reason over the actual post
 * content (text + media), not just the mention sentence.
 */
export interface PostDetails {
    id: string;
    message: string | null;
    created_time: string | null;
    permalink_url: string | null;
    full_picture: string | null;
    /** Image URLs from `attachments.subattachments` (carousel + media). */
    image_urls: string[];
    /** Video source URLs (mp4) from attachments. */
    video_urls: string[];
    /** Total reactions (likes + loves + …). Undefined when not requested/available. */
    reactions_count?: number;
    /** Total top-level comments. */
    comments_count?: number;
    /** Total shares. */
    shares_count?: number;
    /** Total impressions/views (Graph `post_impressions` / IG `impressions`). Needs read_insights. */
    impressions?: number;
    /** Unique reach (Graph `post_impressions_unique` / IG `reach`). Needs read_insights. */
    reach?: number;
}

// Re-export QuickReply for convenience so consumers can grab it from the barrel too.
export type { QuickReply } from '../supabase/types/messenger.js';
