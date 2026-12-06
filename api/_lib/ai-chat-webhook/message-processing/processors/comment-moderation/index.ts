/**
 * Comment Moderation Protocol — Orchestrator (v2)
 * ─────────────────────────────────────────────────────────────────────────
 * Runs BEFORE Comment Bridge on every `feed/comment/add` event.
 *
 * Pipeline (first hit short-circuits, except the cluster + strike layers
 * which augment whatever fired):
 *   1. Echo guard / dedup / allowlist / banned-already
 *   2. Keyword filter
 *   3. PII protection
 *   4. Spam patterns
 *   5. AI text classifier (Gemini Lite + custom rules)
 *   6. AI media classifier (Gemini multimodal — only if comment has attachment)
 *   ─── decision point ───
 *   7. Coordinated cluster check → may escalate to mass-action
 *   8. Educate-DM dispatch
 *   9. Execute action on this comment (+ siblings if cluster)
 *  10. Repeat Offender strike → may escalate to page-level ban
 *  11. Persist + notify
 *
 * Razex Xelite — keep this file under 250 lines by delegating heavy lifting
 * to siblings (detectors, actions, persistence, spam-cluster).
 */

import {
  getPageConfig,
  getCommentModerationConfig,
} from '../../../../services/supabase.js';
import {
  classifyCommentToxicity,
  classifyCommentMedia,
} from '../../../../background-tasks/index.js';
import { getCommentAttachment, deleteComment } from '../../../../services/facebook.js';
import {
  recordStrike,
  isOffenderBanned,
} from '../../../../services/supabase/comment-strikes.js';
import { debugLog } from '../../../constants.js';

import { checkKeywords, checkPII, checkSpamPatterns, safePreview } from './detectors.js';
import { executeAction, sendEducateDM, banOffenderFromPage } from './actions.js';
import { logProtocolAction, notifyAdmin } from './persistence.js';
import { recordAndCheckCluster } from './spam-cluster.js';
import type {
  CommentEvent,
  CommentModerationConfig,
  DmStatus,
  ModerationAction,
  ModerationOutcome,
  ModerationReason,
} from './types.js';

// ───────────────────────────────────────────────────────────────────────────
// TTL dedup (mirrors Comment Bridge — comments often arrive twice from Meta)
// ───────────────────────────────────────────────────────────────────────────

const processedComments = new Map<string, number>();
const COMMENT_TTL_MS = 10 * 60 * 1000;

function isAlreadyProcessed(commentId: string): boolean {
  const now = Date.now();
  for (const [id, ts] of processedComments) {
    if (now - ts > COMMENT_TTL_MS) processedComments.delete(id);
  }
  const ts = processedComments.get(commentId);
  return ts !== undefined && now - ts <= COMMENT_TTL_MS;
}

// ───────────────────────────────────────────────────────────────────────────
// Repeat-Offender Ladder
// ───────────────────────────────────────────────────────────────────────────

/** Action strength order — higher means more destructive. */
const ACTION_STRENGTH: Record<ModerationAction, number> = {
  flag_only: 0,
  hide: 1,
  delete: 2,
};

/**
 * Apply the operator's strike → action ladder. Only ever UPGRADES the
 * action; never downgrades. Returns the new action plus a flag if the
 * upgrade fired.
 *
 * Why hide is lower than delete: a hide can be reversed (admin can unhide),
 * a delete cannot. The ladder naturally moves from least destructive to most.
 *
 * Razex Xelite — keeping this pure so unit-tests can pin behaviour.
 */
function applyRepeatOffenderLadder(
  current: ModerationAction,
  strikeCount: number,
  ladder: {
    escalate_to_hide_at_strike: number | null;
    escalate_to_delete_at_strike: number | null;
  },
): { action: ModerationAction; escalated: boolean; rung: 'hide' | 'delete' } {
  let action: ModerationAction = current;
  let rung: 'hide' | 'delete' = 'hide';

  if (
    ladder.escalate_to_hide_at_strike !== null &&
    strikeCount >= ladder.escalate_to_hide_at_strike &&
    ACTION_STRENGTH[action] < ACTION_STRENGTH.hide
  ) {
    action = 'hide';
    rung = 'hide';
  }
  if (
    ladder.escalate_to_delete_at_strike !== null &&
    strikeCount >= ladder.escalate_to_delete_at_strike &&
    ACTION_STRENGTH[action] < ACTION_STRENGTH.delete
  ) {
    action = 'delete';
    rung = 'delete';
  }

  return { action, escalated: action !== current, rung };
}

// ───────────────────────────────────────────────────────────────────────────
// Layered detection — first hit wins (text + visual)
// ───────────────────────────────────────────────────────────────────────────

interface DetectionHit {
  action: ModerationAction;
  reason: ModerationReason;
  details: string;
}

async function runTextDetection(
  text: string,
  config: CommentModerationConfig,
): Promise<DetectionHit | null> {
  // 1. Keyword
  if (config.keyword_filter.enabled) {
    const matched = checkKeywords(text, config.keyword_filter.banned_words);
    if (matched) {
      return {
        action: config.keyword_filter.action,
        reason: 'keyword_match',
        details: `Banned word: "${matched}"`,
      };
    }
  }

  // 2. PII (per-rule action falls back to top-level action)
  if (config.pii_protection.enabled) {
    const pii = checkPII(text, config.pii_protection, config.allowed_domains);
    if (pii) {
      const ruleAction =
        pii === 'pii_phone' ? config.pii_protection.phone_action :
        pii === 'pii_email' ? config.pii_protection.email_action :
        config.pii_protection.link_action;
      return {
        action: ruleAction ?? config.pii_protection.action,
        reason: pii,
        details:
          pii === 'pii_external_link' ? 'External non-allowlisted link' : `PII detected: ${pii}`,
      };
    }
  }

  // 3. Spam patterns (always hide — they're noisy enough that delete is overkill)
  if (config.spam_patterns.enabled) {
    const spam = checkSpamPatterns(text, config.spam_patterns);
    if (spam) {
      return { action: 'hide', reason: spam, details: `Spam pattern: ${spam}` };
    }
  }

  // 4. AI text classifier
  if (config.ai_filter.enabled) {
    const result = await classifyCommentToxicity(text, {
      check_profanity: config.ai_filter.check_profanity,
      check_hate_speech: config.ai_filter.check_hate_speech,
      check_spam_promo: config.ai_filter.check_spam_promo,
      check_harassment: config.ai_filter.check_harassment,
      check_scam: config.ai_filter.check_scam,
      custom_rules: config.ai_filter.custom_rules,
    }).catch((err) => {
      console.error('[CommentMod] AI text classifier error:', err?.message || err);
      return null;
    });

    if (result && result.is_toxic && result.confidence >= config.ai_filter.toxicity_threshold) {
      return {
        action: config.ai_filter.action,
        reason: 'ai_toxicity',
        details: `AI(${result.category}, ${(result.confidence * 100).toFixed(0)}%): ${result.reason}`,
      };
    }
  }

  return null;
}

/**
 * Hard Attachment Guard — runs BEFORE the AI vision scan. If enabled, any
 * comment with a flagged media kind is auto-actioned without spending a
 * Gemini call. Use this when the operator wants strict text-only conversations.
 *
 * Returns the attachment alongside the hit so the orchestrator can decide
 * whether the visual moderator should still run (it won't, since this is
 * a hard rule).
 */
async function runAttachmentGuard(
  commentId: string,
  config: CommentModerationConfig,
  pageAccessToken: string,
  platform: 'facebook' | 'instagram',
): Promise<{ hit: DetectionHit | null; attachmentFetched: boolean; attachment: Awaited<ReturnType<typeof getCommentAttachment>> }> {
  const guard = config.attachment_guard;
  if (!guard.enabled) return { hit: null, attachmentFetched: false, attachment: null };

  const attachment = await getCommentAttachment(commentId, pageAccessToken, { platform });
  if (!attachment) return { hit: null, attachmentFetched: true, attachment: null };

  // Mutually-exclusive kind classification. GIF is checked FIRST so a
  // `photo` whose mimeType is `image/gif` is treated as a GIF (not an
  // image) — this keeps the per-kind toggles meaningful and matches the
  // expectation that `block_gifs` / `gif_action` win over the image rule.
  const isGif = attachment.type === 'animated_image_share' || attachment.mimeType === 'image/gif';
  const isSticker = !isGif && (attachment.type === 'sticker' || attachment.type === 'sticker_share');
  const isImage = !isGif && !isSticker && attachment.type === 'photo';
  const isVideo = !isGif && attachment.type === 'video';

  let kindAction: ModerationAction | null = null;
  let reason: ModerationReason | null = null;
  let label = '';

  if (isImage && guard.block_images) {
    kindAction = guard.image_action ?? guard.action;
    reason = 'attachment_image';
    label = 'image';
  } else if (isVideo && guard.block_videos) {
    kindAction = guard.video_action ?? guard.action;
    reason = 'attachment_video';
    label = 'video';
  } else if (isSticker && guard.block_stickers) {
    kindAction = guard.sticker_action ?? guard.action;
    reason = 'attachment_sticker';
    label = 'sticker';
  } else if (isGif && guard.block_gifs) {
    kindAction = guard.gif_action ?? guard.action;
    reason = 'attachment_gif';
    label = 'GIF / animated';
  }

  if (kindAction && reason) {
    return {
      hit: {
        action: kindAction,
        reason,
        details: `Attachment guard: ${label} attachments are blocked on this page`,
      },
      attachmentFetched: true,
      attachment,
    };
  }
  return { hit: null, attachmentFetched: true, attachment };
}

/**
 * Visual layer — runs only when text didn't already condemn the comment
 * AND the comment has an attachment AND the operator opted in.
 */
async function runMediaDetection(
  commentId: string,
  commentText: string,
  config: CommentModerationConfig,
  pageAccessToken: string,
  platform: 'facebook' | 'instagram',
): Promise<DetectionHit | null> {
  if (!config.media_moderation.enabled) return null;

  const attachment = await getCommentAttachment(commentId, pageAccessToken, { platform });
  if (!attachment || !attachment.mediaUrl || !attachment.mimeType) return null;

  // Mutually-exclusive kind classification — mirrors `runAttachmentGuard`
  // exactly so both layers agree on what an `animated_image_share` is.
  // GIFs win over photo when both signals are present (e.g. `type=photo`
  // with `mimeType=image/gif`), so the explicit `check_gifs` toggle wins.
  const isGif = attachment.type === 'animated_image_share' || attachment.mimeType === 'image/gif';
  const isSticker = !isGif && (attachment.type === 'sticker' || attachment.type === 'sticker_share');
  const isImage = !isGif && !isSticker && attachment.type === 'photo';
  const isVideo = !isGif && attachment.type === 'video';

  // Each kind is gated on its own toggle now. Sticker and GIF are
  // independent so an operator can scan animated GIFs (high spam vector)
  // without paying for sticker scans, or vice-versa.
  if (isImage && !config.media_moderation.check_images) return null;
  if (isVideo && !config.media_moderation.check_videos) return null;
  if (isSticker && !config.media_moderation.check_stickers) return null;
  if (isGif && !config.media_moderation.check_gifs) return null;
  if (!isImage && !isVideo && !isSticker && !isGif) return null; // unknown kind → skip

  const result = await classifyCommentMedia(
    {
      mediaUrl: attachment.mediaUrl,
      mimeType: attachment.mimeType,
      commentText,
    },
    {
      check_nsfw: config.media_moderation.check_nsfw,
      check_weapons: config.media_moderation.check_weapons,
      check_branded_competitor: config.media_moderation.check_branded_competitor,
      check_scam_screenshot: config.media_moderation.check_scam_screenshot,
      check_hate_imagery: config.media_moderation.check_hate_imagery,
      check_qr_codes: config.media_moderation.check_qr_codes,
      custom_visual_rules: config.media_moderation.custom_visual_rules,
    },
  );

  if (
    result &&
    result.is_violation &&
    result.confidence >= config.media_moderation.visual_threshold
  ) {
    return {
      action: config.media_moderation.action,
      reason: 'media_toxicity',
      details: `Vision(${result.category}, ${(result.confidence * 100).toFixed(0)}%): ${result.reason}`,
    };
  }
  return null;
}

// ───────────────────────────────────────────────────────────────────────────
// Main entry
// ───────────────────────────────────────────────────────────────────────────

export async function processCommentModeration(
  pageId: string,
  change: CommentEvent,
  platform: 'facebook' | 'instagram',
): Promise<ModerationOutcome> {
  const { value } = change;
  const noop = (bypassed: ModerationOutcome['bypassed'] = undefined): ModerationOutcome => ({
    wasHandled: false,
    action: null,
    reason: null,
    details: null,
    bypassed,
  });

  if (value.item !== 'comment' || value.verb !== 'add') return noop();
  if (!value.from?.id || !value.from?.name || !value.comment_id) return noop();

  const senderId = value.from.id;
  const senderName = value.from.name;
  const commentId = value.comment_id;
  const postId = value.post_id;
  const commentText = (value.message || '').trim();

  // Note: empty comments may still have attachments — we no longer skip them.
  // Dedup
  if (isAlreadyProcessed(commentId)) return noop('duplicate');
  processedComments.set(commentId, Date.now());

  // ── Resolve page + config first; we need them for media checks ──
  const pageConfig = await getPageConfig(pageId);
  if (!pageConfig || senderId === pageId) return noop('echo');

  const config: CommentModerationConfig = await getCommentModerationConfig(pageId);
  if (!config.enabled) return noop('protocol_disabled');

  // Allowlist bypass
  if (config.allowlist_user_ids.includes(senderId)) {
    debugLog(`[CommentMod] ⏭️ Allowlisted ${senderId}`);
    return noop('allowlist');
  }

  // Already-banned offenders → skip cheaply (Graph rejects their comments anyway)
  if (config.repeat_offender.enabled && (await isOffenderBanned(pageId, senderId))) {
    debugLog(`[CommentMod] ⏭️ ${senderId} already banned, skipping`);
    return noop('protocol_disabled');
  }

  // ── Run detection pipeline ──
  let hit: DetectionHit | null = null;

  // Text-based (only meaningful if there's text)
  if (commentText.length > 0) {
    hit = await runTextDetection(commentText, config);
  }

  // Hard Attachment Guard — runs before AI vision (no Gemini cost). Useful
  // for operators who simply don't want any media in their comment threads.
  if (!hit) {
    const guarded = await runAttachmentGuard(
      commentId,
      config,
      pageConfig.access_token,
      platform,
    );
    hit = guarded.hit;
    // If the guard already fetched the attachment AND fired, we can skip
    // the AI vision scan entirely. Otherwise, the AI scan will fetch its
    // own attachment data.
  }

  // Media-based (only if no text/guard hit yet)
  if (!hit) {
    hit = await runMediaDetection(
      commentId,
      commentText,
      config,
      pageConfig.access_token,
      platform,
    );
  }

  // Empty + no media hit → comment is clean, let Bridge run next
  if (!hit) return noop();

  return await applyOutcome({
    pageId,
    commentId,
    postId,
    senderId,
    senderName,
    commentText,
    hit,
    config,
    platform,
    accessToken: pageConfig.access_token,
    pageOwnerUserId: pageConfig.user_id,
  });
}

// ───────────────────────────────────────────────────────────────────────────
// applyOutcome — split out so the main entry stays readable.
// Lives here (not actions.ts) because it weaves cluster + strikes + DM + log.
// ───────────────────────────────────────────────────────────────────────────

interface ApplyOutcomeParams {
  pageId: string;
  commentId: string;
  postId: string;
  senderId: string;
  senderName: string;
  commentText: string;
  hit: DetectionHit;
  config: CommentModerationConfig;
  platform: 'facebook' | 'instagram';
  accessToken: string;
  pageOwnerUserId: string;
}

async function applyOutcome(p: ApplyOutcomeParams): Promise<ModerationOutcome> {
  let { action, reason, details } = p.hit;
  const safeText = safePreview(p.commentText);
  const extra: Record<string, unknown> = {};

  // ── Coordinated Spam Cluster check ──
  // We record THIS comment + check whether enough distinct users posted the
  // same content within the window. If yes, mass-action all of them.
  let clusterMembers: string[] = [];
  if (p.config.coordinated_detection.enabled && p.commentText.length > 0) {
    const cluster = recordAndCheckCluster({
      pageId: p.pageId,
      commentId: p.commentId,
      userId: p.senderId,
      text: p.commentText,
      windowSeconds: p.config.coordinated_detection.window_seconds,
      distinctUserThreshold: p.config.coordinated_detection.distinct_user_threshold,
    });
    if (cluster) {
      // Promote the action to coordinated_attack — it overrides whatever fired
      // unless the original was already a delete (we keep the strongest).
      action = 'delete';
      reason = 'coordinated_attack';
      details =
        `Coordinated attack: ${cluster.distinctUsers} distinct users posted near-identical content ` +
        `within ${p.config.coordinated_detection.window_seconds}s (was: ${p.hit.reason})`;
      clusterMembers = cluster.priorCommentIds;
      extra.cluster = {
        distinct_users: cluster.distinctUsers,
        total_comments: cluster.totalComments,
        prior_comment_ids: cluster.priorCommentIds,
        prior_user_ids: cluster.priorUserIds,
      };
    }
  }

  // ── Repeat Offender strike — RECORD FIRST so the ladder can escalate
  //    BEFORE we execute the action. Ban itself happens AFTER the action so
  //    Graph doesn't reject hide/delete on a freshly-banned user. ──
  let strikeRecord: Awaited<ReturnType<typeof recordStrike>> | null = null;
  let strikeCount: number | undefined;
  let escalation:
    | { from: ModerationAction; to: ModerationAction; rung: 'hide' | 'delete' }
    | null = null;
  let willBan = false;
  if (p.config.repeat_offender.enabled) {
    strikeRecord = await recordStrike({
      pageId: p.pageId,
      userId: p.senderId,
      reason,
      commentId: p.commentId,
      windowDays: p.config.repeat_offender.strike_window_days,
    });
    if (strikeRecord) {
      strikeCount = strikeRecord.strike_count;
      extra.strike_count = strikeRecord.strike_count;
      const ladder = applyRepeatOffenderLadder(
        action,
        strikeRecord.strike_count,
        p.config.repeat_offender,
      );
      if (ladder.escalated) {
        escalation = { from: action, to: ladder.action, rung: ladder.rung };
        action = ladder.action;
        details = `${details} → ladder escalated to ${ladder.rung} on strike ${strikeRecord.strike_count}`;
        extra.ladder_escalation = escalation;
      }
      willBan =
        p.config.repeat_offender.ban_threshold > 0 &&
        strikeRecord.strike_count >= p.config.repeat_offender.ban_threshold;
    }
  }

  // ── Educate-offender DM (must be BEFORE delete or /private_replies fails) ──
  let dmStatus: DmStatus | undefined;
  if (p.config.educate_offender) {
    dmStatus = await sendEducateDM({
      commentId: p.commentId,
      message: p.config.educate_message,
      accessToken: p.accessToken,
      platform: p.platform,
    });
  }

  // ── Execute action on the trigger comment ──
  const ok = await executeAction({
    action,
    commentId: p.commentId,
    accessToken: p.accessToken,
    platform: p.platform,
  });
  if (!ok && action !== 'flag_only') {
    console.warn(`[CommentMod] ⚠️ Graph ${action} failed for ${p.commentId}`);
  }

  // ── Mass-action cluster siblings (best-effort, don't block) ──
  if (clusterMembers.length > 0) {
    await Promise.all(
      clusterMembers.map((cid) =>
        deleteComment(cid, p.accessToken, { platform: p.platform }).catch(() => false),
      ),
    );
    debugLog(`[CommentMod] 💥 Mass-deleted ${clusterMembers.length} cluster siblings`);
  }

  // ── Ban happens LAST so the prior delete/hide can land while user is still
  //    a normal commenter. ──
  let bannedFromPage = false;
  if (willBan) {
    const banResult = await banOffenderFromPage({
      pageId: p.pageId,
      userId: p.senderId,
      accessToken: p.accessToken,
    });
    bannedFromPage = banResult.ok;
    extra.banned_from_page = banResult.ok;
    if (!banResult.ok) extra.ban_error = banResult.errorMessage;
  }

  // ── Persist + notify ──
  await logProtocolAction({
    pageId: p.pageId,
    senderId: p.senderId,
    action,
    reason,
    details,
    commentId: p.commentId,
    postId: p.postId,
    commentTextSafe: safeText,
    dmStatus,
    extra,
  });

  if (p.config.notify_admin_on_action) {
    const titleOverride = bannedFromPage
      ? `🚫 ${p.senderName} banned from page (${strikeCount} strikes)`
      : reason === 'coordinated_attack'
        ? `💥 Coordinated attack blocked (${(extra.cluster as { distinct_users?: number })?.distinct_users ?? '?'} accounts)`
        : undefined;
    await notifyAdmin({
      pageId: p.pageId,
      userId: p.pageOwnerUserId,
      senderName: p.senderName,
      senderId: p.senderId,
      action,
      reason,
      commentTextSafe: safeText,
      titleOverride,
    });
  }

  console.log(
    `[CommentMod] 🛡️ ${action.toUpperCase()} ${p.commentId} — ${reason}: ${details}` +
      (dmStatus?.dispatched ? ' + DM' : '') +
      (bannedFromPage ? ' + BAN' : '') +
      (strikeCount !== undefined ? ` [strikes=${strikeCount}]` : '') +
      (clusterMembers.length > 0 ? ` [+${clusterMembers.length} siblings]` : ''),
  );

  return {
    wasHandled: action !== 'flag_only',
    action,
    reason,
    details,
    bannedFromPage: bannedFromPage || undefined,
    strikeCount,
  };
}
