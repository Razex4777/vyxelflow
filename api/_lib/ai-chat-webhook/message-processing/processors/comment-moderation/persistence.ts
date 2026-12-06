/**
 * Comment Moderation — Persistence Helpers
 * ─────────────────────────────────────────────────────────────────────────
 * Insert protocol_logs rows + dispatch admin notifications. Kept here so the
 * orchestrator stays focused on flow and doesn't shrug at Supabase failures.
 */

import { getSupabaseClient } from '../../../../services/supabase.js';
import { createNotification } from '../../../../services/supabase/notifications.js';
import type { ModerationAction, ModerationReason, DmStatus } from './types.js';

/** Severity bucket — escalates with the reason class. */
function severityFor(reason: ModerationReason): 'high' | 'moderate' {
  if (
    reason === 'ai_toxicity' ||
    reason === 'pii_phone' ||
    reason === 'pii_email' ||
    reason === 'pii_external_link' ||
    reason === 'media_toxicity' ||
    reason === 'coordinated_attack'
  ) {
    return 'high';
  }
  return 'moderate';
}

export async function logProtocolAction(params: {
  pageId: string;
  senderId: string;
  action: ModerationAction;
  reason: ModerationReason;
  details: string;
  commentId: string;
  postId: string;
  commentTextSafe: string;
  dmStatus?: DmStatus;
  /** Anything extra the new features want to surface in the dashboard. */
  extra?: Record<string, unknown>;
}): Promise<void> {
  try {
    await getSupabaseClient().from('protocol_logs').insert({
      page_id: params.pageId,
      sender_id: params.senderId,
      protocol_type: 'comment_moderation',
      action_type: `${params.action}_${params.reason}`,
      severity: severityFor(params.reason),
      reason: params.details,
      metadata: {
        comment_id: params.commentId,
        post_id: params.postId,
        comment_preview: params.commentTextSafe,
        ...(params.dmStatus ? { dm_status: params.dmStatus } : {}),
        ...(params.extra || {}),
      },
    });
  } catch (err) {
    console.error('[CommentMod] protocol_logs insert failed:', err instanceof Error ? err.message : err);
  }
}

export async function notifyAdmin(params: {
  pageId: string;
  userId: string;
  senderName: string;
  senderId: string;
  action: ModerationAction;
  reason: ModerationReason;
  commentTextSafe: string;
  /** Optional override title for special cases (ban, cluster). */
  titleOverride?: string;
}): Promise<void> {
  try {
    const title =
      params.titleOverride ??
      `Comment ${params.action === 'flag_only' ? 'flagged' : params.action + 'd'}`;

    await createNotification({
      userId: params.userId,
      pageId: params.pageId,
      type: 'comment_moderation_action',
      category: 'protocols',
      severity: params.action === 'delete' ? 'high' : 'medium',
      title,
      body: `${params.senderName}: "${params.commentTextSafe}" — reason: ${params.reason}`,
      senderName: params.senderName,
      senderPsid: params.senderId,
      groupKey: `comment_moderation:${params.pageId}`,
      actionData: { reason: params.reason, action: params.action },
    });
  } catch (err) {
    console.error('[CommentMod] notification create failed:', err instanceof Error ? err.message : err);
  }
}
