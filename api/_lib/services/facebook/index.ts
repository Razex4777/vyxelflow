/**
 * Facebook Graph API — Barrel re-export
 * ─────────────────────────────────────────────────────────────────────────
 * Single import surface for the rest of the codebase. Every existing
 * `import ... from '../services/facebook.js'` keeps working because the
 * top-level `facebook.ts` simply re-exports this index.
 *
 * Folder layout (Razex Xelite):
 *   facebook/
 *   ├─ types.ts        — shared shapes
 *   ├─ constants.ts    — Graph base URLs + FALLBACK_MESSAGES
 *   ├─ messaging.ts    — sendMessage / setTypingIndicator / markAsSeen
 *   ├─ reactions.ts    — sendReaction / removeReaction
 *   ├─ media.ts        — sendAudio/Image/Video + sendMediaFromUrl
 *   ├─ comments.ts     — comments, private replies, hide/delete, ban, post fetch
 *   └─ index.ts        — this file
 */

// ── Constants ────────────────────────────────────────────────────────────
export { FALLBACK_MESSAGES } from './constants.js';

// ── Types (named) ────────────────────────────────────────────────────────
export type {
    SendResult,
    SendOptions,
    PrivateReplyResult,
    CommentAttachment,
    PostDetails,
    QuickReply,
} from './types.js';

// ── Messaging ────────────────────────────────────────────────────────────
export { sendMessage, setTypingIndicator, markAsSeen } from './messaging.js';

// ── Reactions ────────────────────────────────────────────────────────────
export { sendReaction, removeReaction } from './reactions.js';

// ── Media (audio / image / video / URL) ──────────────────────────────────
export {
    sendAudioMessage,
    sendImageMessage,
    sendVideoMessage,
    sendMediaFromUrl,
} from './media.js';

// ── Comments / Private replies / Moderation actions / Post fetch ─────────
export {
    sendCommentReply,
    sendPrivateReply,
    getCommentAttachment,
    hideComment,
    unhideComment,
    deleteComment,
    banUserFromPage,
    getPostDetails,
} from './comments.js';
