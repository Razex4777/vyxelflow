/**
 * Comment Moderation — Action Dispatchers
 * ─────────────────────────────────────────────────────────────────────────
 * Thin wrappers around Graph API ops. Returns booleans/envelopes so the
 * orchestrator can persist the truth without re-throwing.
 */

import { hideComment, deleteComment, sendPrivateReply, banUserFromPage } from '../../../../services/facebook.js';
import type { ModerationAction } from './types.js';
import type { DmStatus } from './types.js';

/** Dispatch hide / delete / flag-only on Graph. */
export async function executeAction(params: {
  action: ModerationAction;
  commentId: string;
  accessToken: string;
  platform: 'facebook' | 'instagram';
}): Promise<boolean> {
  if (params.action === 'flag_only') return true;
  if (params.action === 'hide') {
    return hideComment(params.commentId, params.accessToken, { platform: params.platform });
  }
  if (params.action === 'delete') {
    return deleteComment(params.commentId, params.accessToken, { platform: params.platform });
  }
  return false;
}

/** Send the educate-offender DM via Send API (`/me/messages` with `recipient.comment_id`). */
export async function sendEducateDM(params: {
  commentId: string;
  message: string;
  accessToken: string;
  platform: 'facebook' | 'instagram';
}): Promise<DmStatus> {
  if (!params.message?.trim()) return { dispatched: false, reason: 'empty_message' };
  try {
    const result = await sendPrivateReply(params.commentId, params.message, params.accessToken, {
      platform: params.platform,
    });
    return {
      dispatched: result.ok,
      reason: result.reason,
      errorCode: result.errorCode,
      errorSubcode: result.errorSubcode,
      errorMessage: result.errorMessage,
    };
  } catch (err) {
    console.error('[CommentMod] educate DM threw:', err instanceof Error ? err.message : err);
    return {
      dispatched: false,
      reason: 'thrown',
      errorMessage: err instanceof Error ? err.message : 'unknown',
    };
  }
}

/** Repeat-offender escalation: ban user from page via Graph. */
export async function banOffenderFromPage(params: {
  pageId: string;
  userId: string;
  accessToken: string;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  try {
    const result = await banUserFromPage(params.pageId, params.userId, params.accessToken);
    return result;
  } catch (err) {
    return { ok: false, errorMessage: err instanceof Error ? err.message : 'unknown' };
  }
}
