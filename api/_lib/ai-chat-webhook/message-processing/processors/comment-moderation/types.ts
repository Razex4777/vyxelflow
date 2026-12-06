/**
 * Comment Moderation — Shared Types
 * Razex Xelite — kept tiny so every other file in the folder can import without
 * pulling in heavyweight runtime code.
 */

import type { ModerationAction, CommentModerationConfig } from '../../../../services/supabase/protocols.js';

export type { ModerationAction, CommentModerationConfig };

/**
 * Every reason the moderation pipeline can fire on. Stable string union so
 * `protocol_logs.action_type` stays grep-able across the dashboard.
 */
export type ModerationReason =
  // ── Text-based ──
  | 'keyword_match'
  | 'pii_phone'
  | 'pii_email'
  | 'pii_external_link'
  | 'caps_lock'
  | 'emoji_flood'
  | 'repetition'
  | 'short_gibberish'
  | 'ai_toxicity'
  // ── Phase 2: cluster ──
  | 'coordinated_attack'
  // ── Phase 3: media ──
  | 'media_toxicity'
  // ── Phase 4: hard attachment guard ──
  | 'attachment_image'
  | 'attachment_video'
  | 'attachment_sticker'
  | 'attachment_gif';

/** Final structured outcome returned to the webhook handler. */
export interface ModerationOutcome {
  wasHandled: boolean;
  action: ModerationAction | null;
  reason: ModerationReason | null;
  details: string | null;
  bypassed?: 'allowlist' | 'echo' | 'protocol_disabled' | 'duplicate';
  /** Set when the repeat-offender ladder escalated to a page-level ban. */
  bannedFromPage?: boolean;
  /** Strikes after this offense (post-increment). */
  strikeCount?: number;
}

/** Rich envelope for the educate-DM dispatch. Persisted under
 *  `protocol_logs.metadata.dm_status`. */
export interface DmStatus {
  dispatched: boolean;
  reason?: string;
  errorCode?: number;
  errorSubcode?: number;
  errorMessage?: string;
}

/** Webhook feed-event shape (subset we care about). */
export interface CommentEvent {
  value: {
    from?: { id: string; name: string };
    post_id: string;
    comment_id: string;
    created_time: number;
    item: string;
    parent_id: string;
    verb: string;
    message?: string;
  };
  field: string;
}
