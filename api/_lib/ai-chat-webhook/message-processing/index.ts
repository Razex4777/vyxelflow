/**
 * Message Processing Module
 * Main entry point for processing incoming Facebook messages
 */

import type { FacebookMessagingEvent } from '../../services/supabase/types/index.js';
import { FALLBACK_MESSAGES, sendMessage, setTypingIndicator, markAsSeen } from '../../services/facebook.js';
import { processAttachments } from '../../services/media.js';
import { generateAIResponse } from '../../gemini/index.js';
import { CHAT_CONFIG } from '../../gemini/config.js';
import {
  getPageConfig, getChatHistory, saveChatMessage, saveChatMessageWithSentiment,
  getChatbotSettings, reserveMessageProcessing,
  releaseMessageLock, isMessageProcessed,
  isUserBlacklisted,
  getAntiSpamConfig, getEngagementConfig, getVoiceConfig,
  getChatMessageByMid, buildReplyContextTag, buildStoryContextTag, type StoryContextMeta
} from '../../services/supabase.js';
import { getSupabaseClient } from '../../services/supabase/client.js';
import { HandoverService } from '../../messenger/handover-service.js';
import { handleAskOwnerFollowUp } from '../../messenger/ask-owner-handler.js';
import {
  PAIRING_CODE_REGEX, OWNER_SUBMIT_TOOL_NAME, OWNER_SUBMIT_TOOL_DECLARATION,
  tryCompleteOwnerPairing, resolveOwnerLink, getPendingGaps,
  buildOwnerModeContext, notifyOwnerOnMessenger,
} from '../../messenger/owner-channel.js';
import { executeAnswerGap } from '../../knowledge/answer-gap-core.js';
import { fetchUserProfile, buildUserContext } from '../../gemini/context/facebook_user.js';
import { buildUserBehaviorContext } from '../../gemini/context/user_behavior.js';
import { analyzeMessage, transcribeAudio } from '../../background-tasks/index.js';
import type { MessageAnalysis } from '../../background-tasks/index.js';
import { sendWithTTS } from '../../messenger/tts-handler.js';
import { debugLog } from '../constants.js';
import { getLocalizedMessage } from '../../utils/localization.js';
import { discoverAvailableUserSkills, loadRelevantUserSkills } from '../../services/skills.js';
// Import sub-modules
import { buildLogMessage, extractAttachmentMeta } from './log-builder.js';
import { checkAutoBlacklist } from './blacklist.js';
import { routeToolCall, tryParseToolCallFromText } from '../../mcp/tool-router.js';
import { insertToolApprovalRequest } from '../../services/supabase/approval-queue.js';
import { notify, getPageOwnerId } from '../../services/notifications/dispatcher.js';
import { generateQuickRepliesIfEnabled } from './quick-replies.js';
import { buildTTSContext } from './tts-context.js';
import { fetchVoicePersonaOverlay, maybeAdaptVoicePersona } from './voice-persona.js';
import { filterToolNameForDB } from './tool-filter.js';
import { enrichMessengerUserProfile } from './user-enrichment.js';
import { compactConversationIfNeeded } from './processors/conversation-compact/index.js';
import { logTokenUsage } from './token-logger.js';
import { sanitizeToolLeakage } from './sanitize.js';
import { maybeReactToCustomerMessage } from './emoji-reaction-runner.js';

/**
 * Quick DB lookup for a user's stored name from messenger_users JSONB.
 * Used as a fallback when the Graph API profile fetch fails.
 */
async function getStoredUserName(pageId: string, psid: string): Promise<string | null> {
  try {
    const supabase = getSupabaseClient();
    const { data } = await supabase
      .from('facebook_page_insights')
      .select('messenger_users')
      .eq('page_id', pageId)
      .single();
    const users = (data as any)?.messenger_users as Array<{ psid: string; name: string | null }> | null;
    if (!users || !Array.isArray(users)) return null;
    const entry = users.find(u => u.psid === psid);
    return entry?.name || null;
  } catch {
    return null;
  }
}
// Re-export sub-modules for external use
export { buildLogMessage, extractAttachmentMeta } from './log-builder.js';
export { checkAutoBlacklist } from './blacklist.js';
export { routeToolCall } from '../../mcp/tool-router.js';
export { generateQuickRepliesIfEnabled } from './quick-replies.js';
export { buildTTSContext } from './tts-context.js';
export { filterToolNameForDB } from './tool-filter.js';
export { enrichMessengerUserProfile } from './user-enrichment.js';
export { sanitizeToolLeakage } from './sanitize.js';
export * from './types.js';

/**
 * Main message processing function
 */
export async function processMessage(event: FacebookMessagingEvent): Promise<void> {
  const senderId = event.sender.id;
  const pageId = event.recipient.id;
  const platform = event.object || 'page';
  const igAccountId: string | undefined = platform === 'instagram' ? pageId : undefined;

  const messageMetadata = platform === 'instagram' ? { platform, ig_account_id: igAccountId } : undefined;


  const messageText = event.message?.text || '';
  const attachments = event.message?.attachments || [];
  const messageMid = event.message?.mid;
  const replyToMid = event.message?.reply_to?.mid;
  // The customer replied to one of OUR stories. Meta puts the story's own CDN
  // url + id here (NOT in attachments), so this is the only handle on what they
  // were actually looking at when they typed "still available?".
  const replyToStory = event.message?.reply_to?.story;

  // A story reply can arrive with NO text and NO attachments (e.g. a sticker or
  // quick tap). Without counting the story here, that event was dropped as
  // "empty" and the customer got total silence.
  if (!messageText && attachments.length === 0 && !replyToStory?.url) {
    debugLog('[Webhook] Empty message, skipping');
    return;
  }

  // Safety: Check if user is blacklisted
  const blacklisted = await isUserBlacklisted(pageId, senderId);
  if (blacklisted) {
    return;
  }

  // Fetch pageConfig early (needed for handover auto-reply and downstream processing)
  let pageConfig: any = null;
  pageConfig = await getPageConfig(pageId);
  if (!pageConfig) {
    console.log('[Webhook] Page not found');
    return;
  }

  // ═══════════════════════════════════════════════════════════════
  // 👑 OWNER HOTLINE — pairing capture + owner detection
  // ═══════════════════════════════════════════════════════════════
  const ownerUserId: string | null = pageConfig.user_id || null;

  // A message that LOOKS like a pairing code (VYX-XXXX) may be the owner
  // linking his personal Messenger from General settings. Consumed = done.
  if (ownerUserId && messageText && PAIRING_CODE_REGEX.test(messageText)) {
    const consumed = await tryCompleteOwnerPairing({
      pageId,
      ownerUserId,
      senderPsid: senderId,
      messageText,
      accessToken: pageConfig.access_token,
      platform: platform === 'instagram' ? 'instagram' : 'facebook',
    }).catch(() => false);
    // No lock release here — the reservation happens further down, so this
    // invocation holds nothing yet; releasing would clear another in-flight one.
    if (consumed) return;
  }

  // Is this sender the VERIFIED owner of the page? Then the AI runs in
  // OWNER MODE: boss context + pending gaps + the owner-only submit tool.
  let ownerMode: { contextBlock: string; extraToolDeclarations: Record<string, unknown>[] } | null = null;
  if (ownerUserId) {
    const ownerLink = await resolveOwnerLink(ownerUserId, pageId).catch(() => null);
    if (ownerLink?.psid && ownerLink.psid === senderId) {
      const pendingGaps = await getPendingGaps(pageId).catch(() => []);
      ownerMode = {
        // Pass the owner's REAL name so the AI never borrows a customer's
        // name from the history (it once greeted the owner as the customer).
        contextBlock: buildOwnerModeContext(pendingGaps, ownerLink.ownerName),
        extraToolDeclarations: [OWNER_SUBMIT_TOOL_DECLARATION],
      };
      console.log(`[OwnerChannel] 👑 OWNER MODE active — ${pendingGaps.length} pending gap(s) in context, owner=${ownerLink.ownerName || 'unnamed'}`);
    }
  }

  // Smart Handover Check: Is AI currently muted for this user?
  const handover = await HandoverService.getStatus(pageId, senderId);

  // ── ask_owner mute: the AI is waiting for the OWNER, not a slow human. ──
  // Customer follow-ups must NOT resume it (that would just re-guess the fact).
  // Record the follow-up, reassure once, re-ping the owner, and stay muted.
  if (handover?.isActive && handover.kind === 'ask_owner') {
    console.log(`[AskOwner] 🔇 ${senderId} messaged while awaiting owner answer — staying muted.`);
    await handleAskOwnerFollowUp({
      pageId,
      psid: senderId,
      accessToken: pageConfig.access_token,
      platform: platform as any,
    }).catch(() => {});
    return;
  }

  if (handover?.isActive) {
    // ═══════════════════════════════════════════════════════════════
    // 🚨 URGENCE MODE ACTIVE — Detailed diagnostics (only when active)
    // ═══════════════════════════════════════════════════════════════
    const activeSinceFormatted = handover.activeSince
      ? new Date(handover.activeSince).toLocaleString('en-US', { timeZone: 'Africa/Algiers' })
      : 'unknown';
    const elapsedMs = handover.activeSince
      ? Date.now() - new Date(handover.activeSince).getTime()
      : 0;
    const elapsedMinutes = Math.round(elapsedMs / 60000);

    console.log(`[Urgence] ══════════════════════════════════════════════`);
    console.log(`[Urgence] 🚨 HANDOVER ACTIVE for PSID: ${senderId}`);
    console.log(`[Urgence]    📋 Reason: ${handover.reason || 'No reason provided'}`);
    console.log(`[Urgence]    🕐 Active since: ${activeSinceFormatted} (${elapsedMinutes} min ago)`);
    console.log(`[Urgence]    🤖 AI Status: MUTED — message will NOT reach Gemini`);
    console.log(`[Urgence]    💬 User message: "${messageText?.substring(0, 80) || '[non-text]'}${(messageText?.length || 0) > 80 ? '...' : ''}"`);

    // Increment unattended message counter (customer sent a message, no human replied)
    // If counter reaches max_unattended_messages, getStatus() will auto-resolve on next call.
    await HandoverService.incrementUnattendedCount(pageId, senderId);

    // Check if handover was just resolved by the counter reaching the limit
    const recheckStatus = await HandoverService.getStatus(pageId, senderId);
    if (!recheckStatus.isActive) {
      console.log(`[Urgence] ✅ Handover auto-resolved (unattended limit reached) — AI will respond`);
      // Don't return — let the AI process this message normally
    } else {
      console.log(`[Urgence]    🤐 No auto-reply — human agent is handling this conversation.`);
      console.log(`[Urgence] ══════════════════════════════════════════════`);
      return;
    }
    console.log(`[Urgence] ══════════════════════════════════════════════`);
  }

  // ── Race condition guard: Check for a very recent human reply ──
  // If the human replied from Inbox in the last 15 seconds, the echo event
  // might still be in-flight (separate webhook POST). Check chat_logs for a
  // recent assistant message with metadata.source = 'human_inbox'.
  // If found, skip AI response — the human is handling this conversation.
  try {
    const { getSupabaseClient } = await import('../../services/supabase/client.js');
    const fifteenSecondsAgo = new Date(Date.now() - 15_000).toISOString();
    const { data: recentHumanReply } = await getSupabaseClient()
      .from('chat_logs')
      .select('message, timestamp')
      .eq('page_id', pageId)
      .eq('user_sender_id', senderId)
      .eq('role', 'assistant')
      .eq('metadata->>source', 'human_inbox')
      .gte('timestamp', fifteenSecondsAgo)
      .order('timestamp', { ascending: false })
      .limit(1);

    if (recentHumanReply && recentHumanReply.length > 0) {
      console.log(`[Webhook] Human reply detected in chat_logs (race condition guard) — skipping AI response`);
      console.log(`[Webhook]    Recent reply: "${recentHumanReply[0].message?.substring(0, 60) || '[empty]'}..."`);
      // Activate handover now since the echo might not have arrived yet
      await HandoverService.requestHandover(pageId, senderId, 'Human agent replied manually from Inbox (detected via chat_logs)');
      if (messageMid) await releaseMessageLock(senderId);
      return;
    }
  } catch (raceErr) {
    // Non-critical: if check fails, proceed with AI response
    console.warn('[Webhook] Recent human reply check failed (non-critical):', raceErr instanceof Error ? raceErr.message : raceErr);
  }


  // ── Incoming message QUEUE (per user/PSID) ──
  // A customer sending more messages while one is being processed no longer
  // gets those messages DROPPED: each later webhook invocation WAITS for the
  // per-user lock and processes its message when the current turn finishes —
  // queue semantics, one reply per message, roughly in arrival order.
  let ownsMessageLock = false;
  if (messageMid) {
    const { pollIntervalMs, maxWaitMs } = CHAT_CONFIG.incomingQueue;
    const queueStartedAt = Date.now();
    let reserved = await reserveMessageProcessing(messageMid, senderId);

    while (!reserved && Date.now() - queueStartedAt < maxWaitMs) {
      // reserveMessageProcessing returns false for BOTH "lock busy" and
      // "already processed" (Meta retry). Bail out fast on true duplicates
      // instead of pointlessly holding a lambda for maxWaitMs.
      const alreadyProcessed = await isMessageProcessed(messageMid).catch(() => false);
      if (alreadyProcessed) {
        debugLog(`[Webhook] ⏭️ Message ${messageMid} already processed (Meta retry) — skipping`);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
      reserved = await reserveMessageProcessing(messageMid, senderId);
    }

    if (!reserved) {
      console.log(`[Webhook] ⏭️ Message ${messageMid} still locked after queueing ${Math.round((Date.now() - queueStartedAt) / 1000)}s for user ${senderId} — giving up`);
      return;
    }

    ownsMessageLock = true;

    const queuedMs = Date.now() - queueStartedAt;
    if (queuedMs > 1000) {
      console.log(`[Webhook] 📥 Message ${messageMid} waited in queue ${Math.round(queuedMs / 1000)}s for user ${senderId} — processing now`);
    }
  }

  try {

    if (attachments.length > 0) {
      debugLog(`[Webhook] Attachments: ${attachments.map(a => a.type).join(', ')}`);
    }

    const chatbotSettings = await getChatbotSettings(pageId);

    // ── Master kill switch: if chatbot_active is false, the AI is disabled ──
    // The page owner turned off the bot from the dashboard. Do not respond.
    if (chatbotSettings && chatbotSettings.chatbot_active === false) {
      console.log(`[Webhook] Chatbot is DISABLED for page ${pageId} — skipping AI response`);
      return;
    }

    const antiSpamConfig = await getAntiSpamConfig(pageId);
    const engagementConfig = await getEngagementConfig(pageId);
    const voiceConfig = await getVoiceConfig(pageId);

    // Reset engagement follow-up count when user sends a new message
    const { resetEngagementFollowUpCount } = await import('../../services/supabase/index.js');
    await resetEngagementFollowUpCount(pageId, senderId).catch(() => { });

    await markAsSeen(senderId, pageConfig.access_token, { platform: platform as any });
    await setTypingIndicator(senderId, pageConfig.access_token, true, { platform: platform as any });

    // ── Human reply pacing ──
    // Random pause before working on the reply (customer sees "typing…").
    // Instant answers read as a bot; this also soft rate-limits rapid senders.
    const { minMs: delayMin, maxMs: delayMax } = CHAT_CONFIG.humanReplyDelay;
    await new Promise(resolve =>
      setTimeout(resolve, delayMin + Math.random() * (delayMax - delayMin))
    );

    const userProfile = await fetchUserProfile(senderId, pageConfig.access_token);
    const userContext = buildUserContext(userProfile);
    if (userContext) {
      userContext.platform = platform; // Inject the detected platform (instagram or page)
    }

    // Fetch referral context (ad source, campaign ref) if the user came from an ad or link
    // The referral event arrives before the message event and is stored in user_referrals table
    if (userContext) {
      try {
        const { getReferralContext } = await import('./processors/referral-handler/index.js');
        let referral = await getReferralContext(pageId, senderId);
        // Retry once after a brief delay — the referral webhook may still be in-flight
        // (Meta delivers referral and message as separate HTTP requests on Vercel serverless)
        if (!referral) {
          await new Promise(r => setTimeout(r, 1500));
          referral = await getReferralContext(pageId, senderId);
        }
        if (referral) {
          userContext.acquisitionSource = {
            source: referral.source,
            refParam: referral.refParam,
            adId: referral.adId,
            campaignId: referral.campaignId,
            createdAt: referral.createdAt,
          };
          console.log(`[Webhook] 📣 Acquisition source: ${referral.source}${referral.refParam ? ` (ref: ${referral.refParam})` : ''}`);
        }
      } catch (refErr) {
        // Non-critical: if referral lookup fails, AI still works without acquisition context
        console.warn('[Webhook] Referral context lookup failed (non-critical):', refErr instanceof Error ? refErr.message : refErr);
      }
    }

    // Enrich messenger_users in facebook_page_insights with profile data (fire-and-forget).
    // fetchUserProfile falls back to the Conversations API when the User
    // Profile API is blocked by Standard Access (error 100/33 for anyone
    // without a role on the app), so real customer names still come through.
    enrichMessengerUserProfile(pageId, senderId, userProfile, platform).catch((err: any) =>
      console.warn('[Webhook] Non-critical: messenger user profile enrichment failed:', err?.message || err)
    );

    let history = await getChatHistory(pageId, senderId, CHAT_CONFIG.historyLimit);

    // ── Conversation Backfill: Check if we have a stored summary for this user.
    // If not, fetch their conversation from Graph API and generate an AI summary
    // so the bot has context about prior discussions (pre-integration chats, manual
    // Inbox replies, etc.). This runs whenever no summary exists, regardless of
    // whether chat_logs already has entries.
    let conversationSummary: string | null = null;

    // First, check if we already have a stored summary
    try {
      const { getConversationSummary } =
        await import('./processors/conversation-backfill/index.js');
      conversationSummary = await getConversationSummary(pageId, senderId);
    } catch { /* non-critical */ }

    // If no summary exists, run the backfill (Graph API + Gemini + store)
    if (!conversationSummary && pageConfig.access_token) {
      try {
        const { backfillConversationSummary } =
          await import('./processors/conversation-backfill/index.js');
        console.log(`[Webhook] No conversation summary for ${senderId} — running backfill from Graph API`);
        conversationSummary = await backfillConversationSummary(pageId, senderId, pageConfig.access_token);
      } catch (backfillErr) {
        // Non-critical: if backfill fails, AI still works without prior context
        console.warn('[Webhook] Conversation backfill failed (non-critical):', backfillErr instanceof Error ? backfillErr.message : backfillErr);
      }
    }

    if (conversationSummary && userContext) {
      userContext.priorConversationSummary = conversationSummary;
      console.log(`[Webhook] Prior conversation summary available (${conversationSummary.length} chars)`);
    }

    // Media the AI can actually LOOK at. A story reply carries its media on
    // `reply_to.story` rather than in `attachments`, so we feed it through the
    // same downloader — tagged `story_reply` so the prompt can say "this is the
    // story they replied to" instead of just "here's an image".
    const mediaInputs: Array<{ type: string; payload: { url: string } }> = [
      ...attachments,
      ...(replyToStory?.url
        ? [{ type: 'story_reply', payload: { url: replyToStory.url } }]
        : []),
    ];
    const media = mediaInputs.length > 0
      ? await processAttachments(mediaInputs)
      : undefined;

    // Transcribe audio if present
    let transcription: string | null = null;
    const audioAttachment = media?.find(m => m.type === 'audio');
    if (audioAttachment) {
      transcription = await transcribeAudio(audioAttachment).catch(err => {
        console.warn('[Webhook] Transcription failed:', err instanceof Error ? err.message : err);
        return null;
      });
    }

    // ── Messenger quote-reply resolution ──
    // When the customer replies to a specific earlier message (message.reply_to),
    // resolve that mid into the original text so the AI knows exactly what a
    // bare "هدا" points at instead of asking the customer to repeat themselves.
    // Stored in metadata.reply_to so future history reads keep the context too
    // (getChatHistory surfaces it via buildReplyContextTag). Not found → skip.
    let replyMeta: { mid: string; role: 'user' | 'assistant'; snippet: string } | null = null;
    if (replyToMid) {
      const quoted = await getChatMessageByMid(pageId, senderId, replyToMid).catch(() => null);
      if (quoted) {
        replyMeta = {
          mid: replyToMid,
          role: quoted.role,
          snippet: quoted.message.replace(/\s+/g, ' ').trim().slice(0, 200),
        };
        console.log(`[Webhook] ↩️ Quote-reply resolved → ${quoted.role} message: "${replyMeta.snippet.slice(0, 60)}"`);
      } else {
        debugLog(`[Webhook] ↩️ Quote-reply mid not found in chat_logs — skipping context injection`);
      }
    }

    // ── Story / shared-post context ──
    // Which Meta surface was the customer looking at? `seen` records whether the
    // media actually downloaded, so the AI never claims to have read a story
    // whose CDN url had already expired.
    const storyAttachment = attachments.find(a =>
      ['story_mention', 'share', 'reel', 'ig_reel'].includes(a.type));
    const storyKind = replyToStory?.url ? 'story_reply' : storyAttachment?.type;
    // Only media that came from THIS story surface counts. processAttachments
    // records Meta's original type as `sourceKind`, so a photo the customer
    // attached alongside a story whose CDN url had expired can no longer make
    // `seen` true — or flip the tag's photo/video wording.
    const storyMedia = storyKind
      ? media?.filter(m => m.sourceKind === storyKind)
      : undefined;
    const storyMeta: StoryContextMeta | null = storyKind
      ? {
        kind: storyKind,
        storyId: replyToStory?.id || null,
        seen: !!storyMedia?.length,
      }
      : null;
    if (storyMeta) {
      console.log(`[Webhook] 📖 Story context: ${storyMeta.kind} (media ${storyMeta.seen ? 'attached ✅' : 'unavailable ⚠️'})`);
    }

    // Build the log text from mediaInputs, not `attachments`: a textless story
    // reply has no text AND no attachments, so passing `attachments` yielded an
    // empty message — and getChatHistory drops empty-message rows, taking the
    // row's story_context metadata with it. Labelling the synthetic story_reply
    // entry keeps the row non-empty so the context survives into history.
    const logMessage = buildLogMessage(messageText, mediaInputs, transcription);

    // Extract attachment URLs for media rendering in Live Inbox
    const attachmentMeta = attachments.length > 0 ? extractAttachmentMeta(attachments) : [];

    // Analyze message for sentiment AND spam patterns
    const textToAnalyze = messageText.trim() || transcription;
    const messageAnalysis: MessageAnalysis | null = textToAnalyze
      ? await analyzeMessage(textToAnalyze).catch(() => null)
      : null;

    const sentiment = messageAnalysis?.sentiment || null;
    const isSpam = messageAnalysis?.is_spam || false;
    const spamConfidence = messageAnalysis?.confidence || 0;
    const intent = messageAnalysis?.intent || 'General/Greeting';

    // Merge intent into metadata so the DB trigger can increment topics_distribution
    const enrichedMetadata = {
      ...(messageMetadata || {}),
      intent,
      ...(attachmentMeta.length > 0 ? { attachments: attachmentMeta } : {}),
      ...(replyMeta ? { reply_to: replyMeta } : {}),
      // Persist WHICH surface this came from (story/share/reel). The media url
      // is intentionally NOT stored — Meta forbids caching story media and the
      // url dies in ~24h. getChatHistory replays this with seen:false.
      ...(storyMeta ? { story_context: storyMeta } : {}),
    };

    await saveChatMessageWithSentiment({
      page_id: pageId,
      user_sender_id: senderId,
      message: logMessage,
      role: 'user',
      message_id: messageMid || null,
      metadata: enrichedMetadata
    }, sentiment);

    // Attribute this response to the latest pending Soul outreach. This feeds
    // Blocker Memory, the Nudge Lab, and Director's automatic rollback rules.
    // Fire-and-forget with an explicit bound: attribution must NEVER delay the
    // owner notification or the AI reply, and a slow/hung Supabase call must not
    // hold the lambda. `sent_at <= messageAt` keeps the reply matched to outreach
    // that actually preceded it.
    const soulMessageAt = new Date(event.timestamp || Date.now()).toISOString();
    void (async () => {
      try {
        const { recordSoulOutcomeOnUserMessage } = await import('../../services/supabase/index.js');
        await Promise.race([
          recordSoulOutcomeOnUserMessage(pageId, senderId, sentiment, soulMessageAt),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('soul-attribution-timeout')), 5000)
          ),
        ]);
      } catch (soulErr) {
        console.warn('[Webhook] Soul outcome attribution skipped (non-critical):', soulErr instanceof Error ? soulErr.message : soulErr);
      }
    })();

    // ─── Notification: New Message ───────────────────────────────
    const pageOwnerId = pageConfig.user_id || null;
    if (pageOwnerId) {
      // Try userContext.name first, then DB lookup, then friendly fallback
      let senderName = userContext?.name || null;
      if (!senderName) {
        senderName = await getStoredUserName(pageId, senderId);
      }
      if (!senderName) {
        senderName = 'Facebook User'; // Neutral placeholder — better than showing a raw PSID
      }
      notify({
        type: 'new_message',
        userId: pageOwnerId,
        pageId,
        groupKey: `msg:${pageId}:${senderId}`,
        title: `New message from ${senderName}`,
        body: (messageText || '[Attachment]').substring(0, 120),
        senderPsid: senderId,
        senderName,
        senderAvatar: userContext?.profilePicUrl || undefined,
        actionUrl: `/dashboard/insights/facebook/inbox?psid=${senderId}`,
        templateData: { senderName, preview: (messageText || '[Attachment]').substring(0, 120), psid: senderId },
      }).catch(() => { });

      // Negative sentiment notification
      if (sentiment === 'negative') {
        notify({
          type: 'system', // Fallback type to avoid notifications_type_check DB constraint violation
          userId: pageOwnerId,
          pageId,
          severity: 'medium',
          title: 'Negative Sentiment Detected',
          body: `${senderName} sent a message with negative sentiment`,
          senderPsid: senderId,
          senderName,
          actionUrl: `/dashboard/insights/facebook/inbox?psid=${senderId}`,
          templateData: { senderName, psid: senderId },
        }).catch(() => { });
      }
    }



    // Auto-blacklist check (uses protocols.anti_spam config + spam detection + confidence)
    if (antiSpamConfig.enabled) {
      const blacklistResult = await checkAutoBlacklist(pageId, senderId, antiSpamConfig, isSpam, spamConfidence, logMessage);
      if (blacklistResult.blocked) {
        if (blacklistResult.temporary) {
          console.log(`[Webhook] ⏱️ User ${senderId} timed out for ${blacklistResult.timeoutMinutes} minutes, stopping response`);
        } else {
          console.log(`[Webhook] 🚫 User ${senderId} permanently blacklisted, stopping response`);
        }
        return;
      }
    }



    // ═══════════════════════════════════════════════════════════════
    // 🚨 AUTO-URGENCE: If intent is "Urgent" — auto-trigger handover
    //    The customer explicitly asked for a human/owner. Mute AI.
    // ═══════════════════════════════════════════════════════════════
    if (intent === 'Urgent') {
      const urgenceConfig = await HandoverService.getUrgenceConfig(pageId);
      if (urgenceConfig?.enabled) {
        console.log(`[Urgence] ══════════════════════════════════════════════`);
        console.log(`[Urgence] 🚨 AUTO-TRIGGERED by intent detection`);
        console.log(`[Urgence]    💬 User message: "${messageText?.substring(0, 80) || '[non-text]'}"`);
        console.log(`[Urgence]    📊 Detected intent: Urgent (confidence: ${spamConfidence})`);

        // Activate handover for this user
        const handoverActivated = await HandoverService.requestHandover(
          pageId, senderId, `Auto-detected: Customer requested human agent`
        ).catch(() => false);

        if (handoverActivated) {
          console.log(`[Urgence]    ✅ Handover ACTIVATED — AI now MUTED for ${senderId}`);
          console.log(`[Urgence]    🤐 No auto-reply fired — owner notification dispatched, customer will be addressed by the human.`);

          // Notify page owner
          const pageOwnerId = pageConfig.user_id || null;
          if (pageOwnerId) {
            notify({
              type: 'system',
              userId: pageOwnerId,
              pageId,
              severity: 'high',
              title: '🚨 Customer Requested Human Agent',
              body: `${userContext?.name || senderId} is asking to speak with a human. AI has been muted automatically.`,
              senderPsid: senderId,
              senderName: userContext?.name || senderId,
              actionUrl: `/dashboard/owner-inbox?tab=urgence`,
              templateData: { senderName: userContext?.name || senderId, psid: senderId },
            }).catch(() => { });
          }
        } else {
          console.log(`[Urgence]    ⚠️  Handover activation failed (rate-limited or error) — falling through to AI`);
        }

        console.log(`[Urgence] ══════════════════════════════════════════════`);
        if (handoverActivated) return; // Stop — don't let AI respond
      } else {
        console.log(`[Webhook] ⚠️ Intent=Urgent detected but urgence protocol is DISABLED for this page`);
      }
    }

    const behaviorContext = await buildUserBehaviorContext(
      pageId, senderId, antiSpamConfig.enabled
    );

    if (behaviorContext) {
      console.log(`[Webhook] 🧠 Behavior: ${behaviorContext.warningLevel} (${behaviorContext.consecutiveNegative}/${behaviorContext.thresholds.consecutive} negative)`);
    }

    const profileId = pageConfig.user_id || null;

    // ── Pre-fetch Skills Context ──
    let skillsContext = '';
    let skillsUsed: string[] = [];
    if (profileId) {
      try {
        const discovery = await discoverAvailableUserSkills(profileId, 'outside_agent', pageConfig.page_id);
        if (discovery.availableSkills.length > 0) {
          // Incorporate Discovery metadata into context block
          skillsContext += discovery.discoveryContext + '\n\n';

          // Load specific skills relevant to this message
          const loaded = await loadRelevantUserSkills(profileId, messageText, discovery.availableSkills, history, pageConfig.page_id);
          if (loaded.context) {
            skillsContext += loaded.context;
            skillsUsed = loaded.skillNames;
          }
        }
      } catch (err) {
        console.error('[Webhook] Error loading skills, proceeding without them:', err);
      }
    }

    // ── Token budget enforcement ──
    // Check billing-cycle-aware token limit BEFORE calling Gemini
    if (profileId) {
      try {
          const budgetClient = getSupabaseClient();
          const { data: budget } = await budgetClient.rpc('check_token_budget', {
            p_user_id: profileId,
          });
          if (budget?.[0]?.is_exceeded) {
            console.log(`[Webhook] 🚫 Token limit exceeded for user ${profileId}, sending service paused message`);
            const language = chatbotSettings?.preferred_language || 'en_US';
            const pausedMsg = getLocalizedMessage('service_paused', language);
            await sendMessage(senderId, pausedMsg, pageConfig.access_token, { platform: platform as any });
            return;
          }
      } catch (budgetCheckErr) {
        // Non-blocking: if budget check fails, allow the request through
        console.warn('[Webhook] Token budget check failed:', budgetCheckErr);
      }
    }

    // Prepend the resolved quote-reply context so THIS turn's model input
    // carries what the customer replied to (history rows get it via metadata).
    const replyContextTag = replyMeta ? buildReplyContextTag('user', { reply_to: replyMeta }) : '';
    // Story / shared-post context. The media itself is already attached above so
    // the model can SEE it; this line tells it WHAT it is looking at, otherwise a
    // story reads as a random image the customer sent.
    const storyContextTag = buildStoryContextTag(storyMeta, storyMedia);
    const aiInputText = [replyContextTag, storyContextTag, messageText]
      .filter(Boolean)
      .join('\n\n');

    // ══════════════════════════════════════════════════════════════
    // PARALLEL: emoji reaction ‖ reply generation
    // The reaction is tapped on the customer's message WHILE the reply is
    // still being written — like a human who hits ❤️ then types.
    //
    // Fire-and-forget, deliberately NOT awaited: awaiting it (even inside
    // Promise.allSettled) would make every reply wait for the reaction's own
    // model call, so a slow pick would delay the actual answer — the opposite
    // of the point. The runner never throws and swallows its own errors; the
    // .catch here is a final guard against an unhandled rejection.
    // ══════════════════════════════════════════════════════════════
    void maybeReactToCustomerMessage({
      engagementConfig,
      chatbotSettings,
      pageId,
      senderId,
      messageId: messageMid,
      messageText,
      history,
      accessToken: pageConfig.access_token,
      platform,
    }).catch(() => { });

    const aiResponse = await generateAIResponse(
      aiInputText, history, pageConfig, media, userContext,
      chatbotSettings, behaviorContext, profileId, skillsContext, ownerMode
    );

    // Fire-and-forget: log token usage for this Gemini call
    if (profileId) {
      logTokenUsage({ userId: profileId, pageId, source: 'messenger', response: aiResponse }).catch(() => { });
    }

    // ── Adaptive Voice Persona: bump the cadence counter and, every Nth user
    //    message, re-analyze this customer's style and refresh the overlay.
    //    MUST run BEFORE the tool branch — tool turns return early below and
    //    the analysis is about how the CUSTOMER talks, not what we replied.
    //    Fire-and-forget: never blocks the response path; errors swallowed.
    // NEVER in owner mode — the adaptive persona learns how the CUSTOMER
    // talks; re-tuning it on the owner's own messages poisons the overlay.
    const adaptiveEnabled = !!(voiceConfig?.enabled && voiceConfig?.adaptive_persona_enabled && !ownerMode);
    if (adaptiveEnabled) {
      maybeAdaptVoicePersona({
        pageId,
        senderId,
        history,
        userMessage: messageText,
        intensity: voiceConfig?.adaptive_persona_intensity ?? 'balanced',
        mode: voiceConfig?.adaptive_persona_mode ?? 'append',
      }).catch(() => { });
    }

    // Handle tool calls via MCP Gateway
    let activeToolCalls = aiResponse.functionCalls ||
      (aiResponse.functionCall ? [aiResponse.functionCall] : undefined);

    // Fallback: parse tool call from text if native function calling wasn't used
    if ((!activeToolCalls || activeToolCalls.length === 0) && aiResponse.text) {
      const parsedCall = tryParseToolCallFromText(aiResponse.text);
      if (parsedCall) {
        activeToolCalls = [parsedCall];
      }
    }

    // ═══════════════════════════════════════════════════════════════
    // 🧠 ASK-THE-OWNER escalation runs INSIDE the normal tool loop as the
    //    built-in `vyxel_ask_owner` on the edge MCP worker. Like every other
    //    tool it does SIDE-EFFECTS ONLY (files the ticket, mutes the AI,
    //    notifies the owner) and returns an instruction; the AI's own next
    //    turn writes the reassurance to the customer (its language, its voice,
    //    no fixed text) and that reply is sent normally. The mute then parks
    //    all FUTURE turns until the owner answers or the SLA resumes.
    // ═══════════════════════════════════════════════════════════════
    if (activeToolCalls && activeToolCalls.length > 0 && profileId) {
      console.log(`[MCP] 🔧 Starting tool execution loop with initial tools: ${activeToolCalls.map(t => t.name).join(', ')}`);

      let depth = 0;
      const MAX_DEPTH = CHAT_CONFIG.maxAgenticDepth;
      // Loop runs until the model stops calling tools. The real limit is
      // wall-clock time (Vercel maxDuration), not depth — MAX_DEPTH is only
      // a runaway failsafe.
      const loopStartedAt = Date.now();
      const timeBudgetExceeded = () =>
        Date.now() - loopStartedAt > CHAT_CONFIG.agenticTimeBudgetMs;
      let finalAIResponseText = '';
      let allToolsUsed: string[] = [];

      while (activeToolCalls && activeToolCalls.length > 0 && profileId && depth < MAX_DEPTH && !timeBudgetExceeded()) {
        console.log(`[MCP] 🔄 Loop Depth: ${depth + 1}/${MAX_DEPTH} | Elapsed: ${Math.round((Date.now() - loopStartedAt) / 1000)}s | Executing ${activeToolCalls.length} tool(s) in parallel`);

        const currentToolNames = activeToolCalls.map(t => t.name).join(',');
        allToolsUsed.push(...activeToolCalls.map(t => t.name));

        // Execute all tools concurrently using Promise.allSettled to handle partial failures
        const settledResults = await Promise.allSettled(
          activeToolCalls.map(async (toolCall) => {
            console.log(`[MCP] ⚡ Executing: ${toolCall.name}`);

            // 👑 Owner-only tool: executed LOCALLY (never routed to the edge
            // worker) and hard-gated on verified owner mode.
            if (toolCall.name === OWNER_SUBMIT_TOOL_NAME) {
              if (!ownerMode || !ownerUserId) {
                return {
                  name: toolCall.name,
                  result: { success: false, isError: true, content: 'This tool is only available to the verified page owner.' },
                };
              }
              const args = (toolCall.args || {}) as Record<string, unknown>;
              // Normalize save_to_brain — Gemini sometimes sends booleans as
              // strings ("false" is truthy!). Absent/true-ish → save (default).
              const rawSave = args.save_to_brain;
              const saveToBrain = typeof rawSave === 'string'
                ? rawSave.trim().toLowerCase() !== 'false'
                : rawSave !== false;
              const submitResult = await executeAnswerGap({
                gapId: String(args.gap_id || ''),
                answer: String(args.answer || ''),
                saveToBrain,
                overrideCategory: typeof args.category === 'string' && args.category.trim() ? args.category.trim() : undefined,
                overrideTags: Array.isArray(args.tags) && args.tags.length > 0 ? args.tags.map(String) : undefined,
                requireOwnerUserId: ownerUserId,
              }).catch((e) => ({ status: 500, data: { error: e instanceof Error ? e.message : 'unknown' } }));
              const submitOk = submitResult.status === 200 && !!(submitResult.data as any)?.success;
              const skipped = !!(submitResult.data as any)?.skipped;
              return {
                name: toolCall.name,
                result: {
                  success: submitOk || skipped,
                  isError: !(submitOk || skipped),
                  content: skipped
                    ? 'ℹ️ That gap was already answered — nothing to do. Tell the owner it was already handled.'
                    : submitOk
                      ? `✅ Answer delivered to the customer${(submitResult.data as any)?.learned ? ' and saved to the AI brain' : ''}. Now confirm to the owner in ONE short line — what was sent and whether it was saved.`
                      : `Submission failed: ${JSON.stringify(submitResult.data).slice(0, 300)}. Tell the owner honestly and suggest answering from the dashboard Owner Inbox.`,
                },
              };
            }

            const result = await routeToolCall(
              { name: toolCall.name, args: toolCall.args },
              profileId,
              {
                // Server-known ground truth — overrides anything the AI hallucinated
                // (especially page_id, which the model loves writing as the page NAME).
                contextOverrides: {
                  page_id: pageId,
                  psid: senderId,
                },
                // Pass pageId for per-page tool config isolation
                pageId,
                // Bypass approval for Messenger path — the security overrides in
                // user_agent_config are the gatekeeper. Tools set to 'public' run
                // freely; tools set to 'requires_approval' still get queued via the
                // requires_approval detection in the result parsing below.
                bypassApproval: true,
              }
            );
            return { name: toolCall.name, result };
          })
        );

        const results = settledResults.map((settled, index) => {
          if (settled.status === 'fulfilled') {
            return settled.value;
          } else {
            return {
              name: activeToolCalls![index].name,
              result: { isError: true, content: String(settled.reason), success: false }
            };
          }
        });

        // 👑 Owner Hotline mirror: when an ask_owner escalation just fired,
        // DM the question to the owner's linked personal Messenger too
        // (best-effort — the dashboard bell/email is the guaranteed channel).
        if (ownerUserId && !ownerMode) {
          // results is index-aligned with activeToolCalls (Promise.allSettled
          // over the same array) — read the args from the MATCHING call, not
          // the first one with that name.
          results.forEach(({ name, result }, idx) => {
            if (name === 'vyxel_ask_owner' && result && !result.isError) {
              const escalatedQuestion = String(
                activeToolCalls![idx]?.args?.message || 'A customer question needs your answer',
              );
              notifyOwnerOnMessenger({
                pageId,
                ownerUserId,
                accessToken: pageConfig.access_token,
                question: escalatedQuestion,
                customerName: userContext?.name || null,
              }).catch(() => { });
            }
          });
        }

        // ── Detect requires_approval responses & queue them ──
        for (const { name, result } of results) {
          if (!result?.content) continue;
          try {
            const parsed = JSON.parse(result.content);
            if (parsed?.status === 'requires_approval') {
              insertToolApprovalRequest({
                profile_id: profileId,
                page_id: pageId,
                sender_psid: senderId,
                sender_name: userContext?.name || null,
                tool_name: parsed.tool_name || name,
                provider_name: parsed.provider || 'unknown',
                tool_args: parsed.submitted_args || {},
                ai_reason: parsed.message || `Tool ${name} requires approval`,
              }).catch(err => console.error('[ApprovalQueue] Insert failed:', err));
            }
          } catch {
            // Not JSON — skip
          }
        }

        // Feed tool results back to Gemini for natural language summary or next step
        const toolResultMessages = results.map(({ name, result }) => {
          const safeContent = result?.content != null ? String(result.content) : '';
          return result.isError
            ? `[SYSTEM: Tool "${name}" returned an error:]\n${safeContent}`
            : `[SYSTEM: Tool "${name}" returned data:]\n${safeContent.substring(0, 4000)}`;
        });

        const systemPromptToolMessage = toolResultMessages.join('\n\n');

        // Add the tool results to history. Use a neutral placeholder for the
        // assistant turn — NEVER include tool names here, or Gemini will
        // replicate the pattern in its visible output and leak it to the customer.
        const augmentedHistory: typeof history = [
          ...history,
          // aiInputText (not raw messageText) keeps the resolved quote-reply
          // context in front of Gemini through every tool continuation turn.
          { role: 'user', content: aiInputText } as any,
          { role: 'assistant', content: 'ثواني برك نجدّد المعلومات.' } as any,
          { role: 'user', content: systemPromptToolMessage } as any,
        ];

        // Ensure we pass the history with the new tool output back into Gemini
        history = augmentedHistory;

        const followUpResponse = await generateAIResponse(
          '', // The history now contains the system tool results, no need to pass it as current user message
          history,
          pageConfig,
          undefined, // no media for follow-up
          userContext,
          chatbotSettings,
          behaviorContext,
          profileId,
          skillsContext,
          ownerMode
        );

        // Fire-and-forget: log token usage for tool follow-up call
        if (profileId) {
          logTokenUsage({ userId: profileId, pageId, source: 'messenger', response: followUpResponse, metadata: { tool_followup: true, depth } }).catch(() => { });
        }

        // Check if Gemini wants to call ANOTHER set of tools
        let nextToolCalls = followUpResponse.functionCalls ||
          (followUpResponse.functionCall ? [followUpResponse.functionCall] : undefined);

        if ((!nextToolCalls || nextToolCalls.length === 0) && followUpResponse.text) {
          const parsedCall = tryParseToolCallFromText(followUpResponse.text);
          if (parsedCall) {
            nextToolCalls = [parsedCall];
          }
        }

        if (nextToolCalls && nextToolCalls.length > 0) {
          // It wants to chain another tool(s)
          activeToolCalls = nextToolCalls;
          depth++;
        } else {
          // Finished tool chaining, we have the final text answer
          if (followUpResponse.success && followUpResponse.text) {
            // Sanitize: strip any leaked tool names or bracketed process descriptions
            finalAIResponseText = sanitizeToolLeakage(followUpResponse.text);
          } else {
            // Fallback if final AI generation failed after tool success
            const anySuccess = results.some(r => r.result.success);
            finalAIResponseText = anySuccess
              ? 'I found some information but had trouble formatting it. Let me try again.'
              : 'I tried to use tools but they didn\'t work. Let me help you another way.';
            console.log(`[MCP] ⚠️ followUpResponse failed or lacked text. Used fallback. Any tool success: ${anySuccess}`);
          }
          activeToolCalls = undefined; // Break loop
        }
      }

      // Loop exited with tool calls still pending → we hit the time budget or
      // the runaway failsafe, not natural completion. Force a final summary.
      if (activeToolCalls && activeToolCalls.length > 0) {
        console.warn(`[MCP] ⚠️ Tool loop cut off (depth ${depth}/${MAX_DEPTH}, elapsed ${Math.round((Date.now() - loopStartedAt) / 1000)}s). Asking for final AI summary.`);
        if (!finalAIResponseText) {
          const finalPrompt = '[SYSTEM: Tool execution paused due to multi-step limits. Please provide your final response to the user summarizing the information you have gathered so far.]';

          const maxDepthHistory: typeof history = [
            ...history,
            { role: 'user', content: finalPrompt } as any,
          ];

          const finalResponse = await generateAIResponse(
            '',
            maxDepthHistory,
            pageConfig,
            undefined,
            userContext,
            chatbotSettings,
            behaviorContext,
            undefined, // Pass undefined to block further tool calls
            skillsContext,
            ownerMode ? { contextBlock: ownerMode.contextBlock, extraToolDeclarations: [] } : null
          );

          // Fire-and-forget: log token usage for max-depth summary call
          if (profileId) {
            logTokenUsage({ userId: profileId, pageId, source: 'messenger', response: finalResponse, metadata: { max_depth_summary: true } }).catch(() => { });
          }

          if (finalResponse.success && finalResponse.text) {
            finalAIResponseText = sanitizeToolLeakage(finalResponse.text);
          } else {
            finalAIResponseText = "I found some information but had trouble formatting it. Please let me know if you need more details.";
          }
        }
      }

      if (finalAIResponseText) {
        const uniqueToolsUsed = Array.from(new Set(allToolsUsed)).join(',');

        // Capture the outbound MID so future quote-replies to THIS message
        // resolve via getChatMessageByMid (same as the non-tool path below).
        const toolSendResult = await sendMessage(senderId, finalAIResponseText, pageConfig.access_token, { platform: platform as any });
        await saveChatMessage({
          page_id: pageId,
          user_sender_id: senderId,
          message: finalAIResponseText,
          role: 'assistant',
          message_id: toolSendResult.success ? (toolSendResult.messageId || null) : null,
          tools_used: filterToolNameForDB(uniqueToolsUsed || 'mcp_tool_chain'),
          skills_used: skillsUsed.length > 0 ? skillsUsed.join(',') : null,
          metadata: messageMetadata
        });
      }
      return;
    }

    // Tool call without MCP configured — graceful degradation
    if (activeToolCalls && activeToolCalls.length > 0 && !profileId) {
      const names = activeToolCalls.map(t => t.name).join(',');
      console.warn(`[MCP] Tool call detected but no profile_id: ${names}`);
      const pendingMsg = 'I\'d like to help with that capability, but it\'s not available right now.';
      const pendingSendResult = await sendMessage(senderId, pendingMsg, pageConfig.access_token, { platform: platform as any });
      await saveChatMessage({
        page_id: pageId,
        user_sender_id: senderId,
        message: pendingMsg,
        role: 'assistant',
        message_id: pendingSendResult.success ? (pendingSendResult.messageId || null) : null,
        tools_used: filterToolNameForDB(names),
        skills_used: skillsUsed.length > 0 ? skillsUsed.join(',') : null,
        metadata: messageMetadata
      });
      return;
    }

    if (!aiResponse.success) {
      const fallbackText = FALLBACK_MESSAGES.notUnderstood;
      const fallbackSendResult = await sendMessage(senderId, fallbackText, pageConfig.access_token, { platform: platform as any });
      await saveChatMessage({ page_id: pageId, user_sender_id: senderId, message: fallbackText, role: 'assistant', message_id: fallbackSendResult.success ? (fallbackSendResult.messageId || null) : null, skills_used: skillsUsed.length > 0 ? skillsUsed.join(',') : null, metadata: messageMetadata });
      return;
    }

    // Strip any read-time context tag the model echoed from its history
    // (`[📌]/[↩️]/[🛠️]/[👤]/[🎤]` provenance/tool markers). This DIRECT no-tool
    // reply path never passed through sanitizeToolLeakage — the tool-loop
    // branches do — so a parroted tag would otherwise be SENT to the customer
    // AND saved. Sanitizing in place here covers every downstream read: quick
    // replies, TTS, and the chat_logs save.
    if (aiResponse.text) {
      aiResponse.text = sanitizeToolLeakage(aiResponse.text);
    }

    // Generate quick replies (now uses Engagement Protocol)
    const quickReplies = engagementConfig?.enabled && engagementConfig?.quick_replies_enabled
      ? await generateQuickRepliesIfEnabled(chatbotSettings, aiResponse.text, messageText, history)
      : undefined;

    // ── Adaptive Voice Persona: load this customer's delivery overlay ──
    // Only when voice can actually fire (enabled + adaptive on + not text-only).
    const adaptiveOverlay = adaptiveEnabled && voiceConfig?.tts_mode !== 'text_only'
      ? await fetchVoicePersonaOverlay(pageId, senderId)
      : null;

    // Send response with TTS (uses dedicated Voice Protocol settings)
    const ttsContext = buildTTSContext(voiceConfig, chatbotSettings, audioAttachment, aiResponse.text, messageText, history, adaptiveOverlay);
    const sendResult = await sendWithTTS(ttsContext, {
      senderId,
      accessToken: pageConfig.access_token,
      quickReplies,
      platform: platform as any
    });

    // Always save assistant response to chat_logs (even if send failed)
    const cleanResponse = aiResponse.text
      .replace(/\[🔊 VOICE\]/g, '')
      .replace(/\[VOICE\]/g, '')
      .trim();

    const messageToSave = sendResult.usedVoice ? `[🔊 VOICE] ${cleanResponse}` : cleanResponse;

    // Persist the voice performance (annotated transcript) in metadata.tts —
    // NOT in `message` (which feeds LLM history + inbox UI). The annotator
    // reads it back on the next voice reply for performance continuity.
    const metadataToSave = sendResult.ttsAnnotation
      ? {
        ...(messageMetadata || {}),
        tts: {
          annotated_text: sendResult.ttsAnnotation.annotatedText,
          annotator: sendResult.ttsAnnotation.annotator,
          tags_count: sendResult.ttsAnnotation.tagCount,
        }
      }
      : messageMetadata;

    await saveChatMessage({
      page_id: pageId,
      user_sender_id: senderId,
      message: messageToSave,
      role: 'assistant',
      message_id: sendResult.success ? (sendResult.messageId || null) : null,
      tools_used: null,
      skills_used: skillsUsed.length > 0 ? skillsUsed.join(',') : null,
      metadata: metadataToSave
    });

    if (!sendResult.success) {
      console.warn('[Webhook] ⚠️ Send failed but response saved to chat_logs');
    }

    debugLog('[Webhook] ✅ Message processed');
  } catch (error) {
    console.error('[Webhook] Error:', error instanceof Error ? error.message : 'Unknown error');
    const fallbackText = FALLBACK_MESSAGES.error;
    let fallbackSendResult: Awaited<ReturnType<typeof sendMessage>> | null = null;
    if (pageConfig?.access_token) {
      fallbackSendResult = await sendMessage(senderId, fallbackText, pageConfig.access_token, { platform: platform as any }).catch(() => null);
    }
    await saveChatMessage({ page_id: pageId, user_sender_id: senderId, message: fallbackText, role: 'assistant', message_id: fallbackSendResult?.success ? (fallbackSendResult.messageId || null) : null, metadata: messageMetadata }).catch(() => { });
  } finally {
    if (ownsMessageLock) {
      try {
        await compactConversationIfNeeded(pageId, senderId);
      } finally {
        try {
          await releaseMessageLock(senderId);
        } finally {
          ownsMessageLock = false;
        }
      }
    }

    if (pageConfig?.access_token) {
      await setTypingIndicator(senderId, pageConfig.access_token, false, { platform: platform as any }).catch(() => { });
    }
  }
}
