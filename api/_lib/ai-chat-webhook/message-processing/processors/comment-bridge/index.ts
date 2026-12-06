/**
 * The Comment Bridge Processor
 * Automatically converts Facebook post comments into private Messenger sales conversations.
 */

import { getPageConfig, getCommentBridgeConfig, getChatbotSettings, saveChatMessage, getChatHistory, getSupabaseClient, updateEngagementReadStatus } from '../../../../services/supabase.js';
import { HandoverService } from '../../../../messenger/handover-service.js';
import { sendPrivateReply, sendCommentReply, getPostDetails } from '../../../../services/facebook.js';
import { generateAIResponse } from '../../../../gemini/index.js';
import { CHAT_CONFIG } from '../../../../gemini/config.js';
import { fetchUserProfile, buildUserContext } from '../../../../gemini/context/facebook_user.js';
import { enrichMessengerUserProfile } from '../../user-enrichment.js';
import { detectSmartKeywords, detectQuestion, evaluateReplyAudience, evaluateReplyThread, generatePublicAck } from '../../../../background-tasks/index.js';
import { debugLog } from '../../../constants.js';
import { shouldBridgeOnPost, resolveEffectiveConfig, normalizePostId } from './post-scope.js';
import { buildPostMedia, buildInsightsNote } from './post-analysis.js';
import { isReplyToComment, fetchParentComment, hasThreadWithCommenter, buildReplyThreadNote, type ParentCommentContext } from './reply-thread.js';
import type { MediaAttachment } from '../../../../services/media.js';
import { routeToolCall, tryParseToolCallFromText } from '../../../../mcp/tool-router.js';
import { insertToolApprovalRequest } from '../../../../services/supabase/approval-queue.js';
import { logTokenUsage } from '../../token-logger.js';
import { sanitizeToolLeakage } from '../../sanitize.js';
import type { ChatMessage } from '../../../../services/supabase/types/index.js';

interface CommentEvent {
  value: {
    from: {
      id: string;
      name: string;
    };
    post_id: string;
    comment_id: string;
    created_time: number;
    item: string;
    parent_id: string;
    verb: string;
    message: string;
  };
  field: string;
}

/** In-memory TTL dedup cache: commentId → processed-at timestamp (ms) */
const processedComments = new Map<string, number>();
const COMMENT_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Evict stale entries to prevent unbounded memory growth.
 */
function evictExpiredComments(): void {
  const now = Date.now();
  for (const [id, ts] of processedComments) {
    if (now - ts > COMMENT_TTL_MS) processedComments.delete(id);
  }
}

/**
 * Returns true when a commentId was already processed within the TTL window.
 */
function isCommentBridged(commentId: string): boolean {
  evictExpiredComments();
  const ts = processedComments.get(commentId);
  return ts !== undefined && Date.now() - ts <= COMMENT_TTL_MS;
}

/**
 * Record a commentId as processed so subsequent duplicates are rejected.
 */
function markCommentBridged(commentId: string): void {
  processedComments.set(commentId, Date.now());
}

/**
 * Remove a commentId from the processed list on failure.
 */
function unmarkCommentBridged(commentId: string): void {
  processedComments.delete(commentId);
}

/**
 * Sanitize comment text for logging to prevent PII exposure.
 * Truncates and redacts potential phone/email patterns.
 */
function sanitizeComment(text: string): string {
  if (!text) return '';
  // Redact emails
  let sanitized = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]');
  // Redact potential phone numbers (simple pattern for local/international)
  sanitized = sanitized.replace(/(\+?\d{1,4}[-.\s]?)?(\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}/g, '[PHONE]');
  // Truncate to 100 chars
  return sanitized.length > 100 ? sanitized.slice(0, 100) + '...' : sanitized;
}

/**
 * Main entry point for processing feed changes (comments)
 */
export async function processCommentBridge(pageId: string, change: CommentEvent, platform: 'facebook' | 'instagram'): Promise<void> {
  const { value } = change;

  // Mask PSID and sanitize sender name for logging
  const maskedSenderId = value.from?.id ? `***${value.from.id.slice(-4)}` : 'unknown';
  const sanitizedSenderName = value.from?.name ? value.from.name.slice(0, 2) + '***' : 'unknown';

  await console.info('🔍 Processing feed change', {
    item: value.item,
    verb: value.verb,
    senderName: sanitizedSenderName,
    senderId: maskedSenderId,
    pageId
  });

  if (value.item !== 'comment' || value.verb !== 'add') {
    debugLog(`[TheBridge] ⏭️ Skipping non-comment or non-add event: ${value.item}/${value.verb}`);
    return;
  }

  // CRITICAL: Validate sender data exists (Facebook should always provide this)
  if (!value.from?.id || !value.from?.name) {
    await console.error('❌ Missing sender data in comment event', {
      hasFrom: !!value.from,
      hasId: !!value.from?.id,
      hasName: !!value.from?.name,
      commentId: value.comment_id
    });
    return;
  }

  const senderId = value.from.id;
  const commentText = value.message || '';
  const postId = value.post_id;
  const commentId = value.comment_id;

  // 1. Deduplication — check TTL cache before doing any work
  if (isCommentBridged(commentId)) {
    debugLog(`[TheBridge] ⏭️ Comment ${commentId} already processed, skipping`);
    return;
  }

  // Immediately reserve to prevent TOCTOU race conditions
  markCommentBridged(commentId);

  // Guard: if any check below fails, we must undo the reservation
  let bridgeCompleted = false;

  try {
    console.log(`[TheBridge] 🎯 Capturing comment on post ${postId}: "${commentText.slice(0, 30)}..."`);

    // 1. Safety Check: Ignore comments from the page itself — BUT capture
    //    human replies (page owner replying manually from Facebook's UI).
    //    AI-posted replies are already marked in processedComments so they
    //    get skipped by the dedup check above. An unmarked page comment means
    //    a human typed it manually.
    const pageConfig = await getPageConfig(pageId);
    if (!pageConfig) {
      debugLog(`[TheBridge] ⏭️ No page config, skipping`);
      return;
    }
    if (senderId === pageId) {
      // This is a comment/reply posted by the page itself. If it's already
      // in processedComments, it's our AI's reply — skip. Otherwise it's a
      // human manual reply — capture it so the AI has context.
      if (isCommentBridged(commentId)) {
        debugLog(`[TheBridge] ⏭️ Skipping AI-posted comment reply (already processed)`);
        return;
      }
      console.log(`[TheBridge] 👤 Page owner manual comment reply detected — capturing for context`);
      await captureHumanCommentReply(pageId, pageConfig, value, platform);
      bridgeCompleted = true;
      return;
    }

    // 2. Configuration Check
    const pageBridgeConfig = await getCommentBridgeConfig(pageId);

    if (!pageBridgeConfig.enabled) {
      debugLog(`[TheBridge] ⏸️ Protocol disabled for this page`);
      return;
    }

    // 2.5 Post Scoping — does this post even qualify for the Bridge?
    if (!shouldBridgeOnPost(pageBridgeConfig, postId)) {
      const mode = pageBridgeConfig.scope_mode;
      debugLog(
        `[TheBridge] ⏭️ Post ${postId} not in scope (mode=${mode}, ` +
        `selected=${pageBridgeConfig.selected_post_ids.length}, ` +
        `excluded=${pageBridgeConfig.excluded_post_ids.length})`,
      );
      return;
    }

    // 2.6 Resolve effective config — apply per-post overrides on top of defaults
    const config = resolveEffectiveConfig(pageBridgeConfig, postId);

    // 2.7 Reply-Thread Topology — is this a nested reply to another comment?
    //     Three very different situations hide behind the same webhook shape:
    //       top-level comment → customer talking to the page (normal pipeline)
    //       reply to OUR comment → conversation continuation (always engage,
    //                              bypass trigger/audience gates — a "yes" mid-
    //                              thread would never match keywords)
    //       reply to ANOTHER USER → engage only per reply_to_replies policy
    const isNestedReply = isReplyToComment(value);
    let parentComment: ParentCommentContext | null = null;
    let replyToPage = false;
    if (isNestedReply) {
      parentComment = await fetchParentComment(value.parent_id, pageConfig.access_token, pageId);

      // Who authored the parent comment? Four outcomes, and they are NOT the
      // same thing:
      //   • proven ours       → conversation continuation, always engage
      //   • FLATTENED to the  → Facebook only nests comments ONE level deep, so
      //     commenter's own      a reply-to-a-reply reports the TOP-LEVEL comment
      //     top-level comment    as its parent — often the commenter's OWN comment.
      //                          The customer is really continuing the thread we
      //                          started; the flattening just mislabels the parent.
      //   • proven someone    → a genuine user↔user thread; the fail-closed gate
      //     else's              decides (do NOT second-guess it — that is the point)
      //   • UNRESOLVED        → Graph omitted `from` (it does this for
      //                         page-authored comments under some token scopes)
      //                         or the lookup failed outright
      //
      // The chat_logs fallback covers the UNRESOLVED and FLATTENED cases: both
      // are "the parent is not provably ours, but we already have an exchange
      // with THIS commenter on THIS post, so the thread is demonstrably ours."
      // It is deliberately NOT applied when the parent belongs to a DIFFERENT
      // user — that would drag us into threads that are none of our business.
      const parentAttributionUnresolved = !parentComment || !parentComment.authorId;
      const parentIsThisCommenter =
        !!parentComment?.authorId && parentComment.authorId === senderId;

      if (parentComment?.isPageComment) {
        replyToPage = true;
        console.log(`[TheBridge] 🧵 Reply to OUR OWN comment — conversation continuation, engaging directly`);
      } else if ((parentAttributionUnresolved || parentIsThisCommenter) && await hasThreadWithCommenter(pageId, senderId, postId)) {
        // Either Graph could not tell us who owns the parent, OR Facebook
        // flattened this reply-to-a-reply onto the commenter's own top-level
        // comment. In both cases we already have an assistant exchange with THIS
        // commenter under THIS post — the thread is demonstrably ours. Engaging
        // beats ghosting a customer mid-conversation.
        replyToPage = true;
        console.log(`[TheBridge] 🧵 Parent not provably ours (unresolved or flattened onto the commenter's own comment), but we already have a thread with this commenter on this post — engaging directly`);
      } else if ((config.reply_to_replies ?? 'ai') === 'never') {
        await console.info('⏭️ Nested reply to another user and reply_to_replies=never — skipping', {
          parentAuthor: parentComment?.authorName ? parentComment.authorName.slice(0, 2) + '***' : 'unknown',
        });
        return;
      } else {
        console.log(`[TheBridge] 🧵 Reply to another user's comment — AI will decide (reply_to_replies=ai)`);
      }
    }

    // 3. Trigger Gate — three mutually-exclusive modes decide if we engage.
    //    Legacy configs default to 'keywords' (back-compat in getCommentBridgeConfig).
    const triggerMode = config.trigger_mode ?? 'keywords';
    let shouldBridge = false;

    if (replyToPage) {
      // Customer replying directly to the page's own comment — this is a live
      // thread WE are part of. Keyword/question gates would kill mid-thread
      // messages like "ok how much?" or "yes", so they don't apply here.
      shouldBridge = true;
      debugLog('[TheBridge] 🧵 Bypassing trigger gate — direct reply to the page\'s comment');
    } else if (triggerMode === 'all') {
      // Reply to everyone — never miss a single comment.
      shouldBridge = true;
      debugLog('[TheBridge] 🌐 trigger_mode=all — firing on every comment');
    } else if (triggerMode === 'questions') {
      // Fire only on genuine questions / buying inquiries; skip compliments + noise.
      await console.debug('❓ Triggering Question Detector', { comment: commentText.slice(0, 50) });
      const q = await detectQuestion(commentText).catch(async (err) => {
        await console.error('❌ Question Detector failed', { error: err instanceof Error ? err.message : String(err) });
        return null;
      });
      if (q?.is_question) {
        shouldBridge = true;
        await console.info('✅ Question detected', { confidence: q.confidence, reason: q.reason });
      }
    } else {
      // 'keywords' — exact keyword match, optionally widened by Smart Keywords AI.
      const lowerComment = commentText.toLowerCase();
      shouldBridge = config.keywords.some((k: string) => lowerComment.includes(k.toLowerCase()));

      if (!shouldBridge && config.ai_filtering) {
        await console.debug('🧠 Triggering Smart Keywords AI', { comment: commentText.slice(0, 50) });
        const smartResult = await detectSmartKeywords(commentText, config.keywords).catch(async (err) => {
          await console.error('❌ Smart Keywords AI failed', { error: err instanceof Error ? err.message : String(err) });
          return null;
        });

        if (smartResult && smartResult.has_match) {
          shouldBridge = true;
          await console.info(`✅ AI Match found: ${smartResult.matched_topic}`, { reason: smartResult.reason });
        }
      }
    }

    if (!shouldBridge) {
      await console.info(`⏭️ No match found (mode=${triggerMode}), skipping bridge`);
      return;
    }

    // 3.5 Audience Rule Gate — the operator's plain-language "who do I reply to?"
    //     filter, applied ON TOP of the trigger mode. Only runs when a rule is
    //     set. Fails OPEN: a transient AI error must never swallow a real lead.
    //     Skipped for direct replies to the page's own comment — the customer
    //     is already mid-conversation with us; ghosting them there breaks the
    //     thread the Bridge itself started.
    const audienceRule = (config.reply_audience_rule ?? '').trim();
    if (audienceRule && !replyToPage) {
      await console.debug('🎯 Triggering Audience Rule gate', { comment: commentText.slice(0, 50) });
      const verdict = await evaluateReplyAudience(commentText, audienceRule).catch(async (err) => {
        await console.error('❌ Audience Rule gate failed', { error: err instanceof Error ? err.message : String(err) });
        return null;
      });
      if (verdict && verdict.should_reply === false) {
        await console.info('⏭️ Audience rule says skip this comment', { reason: verdict.reason });
        return;
      }
      if (verdict) await console.info('✅ Audience rule matched', { reason: verdict.reason });
    }

    try {
      // 4. Context Extraction (Find product details in feed_cache)
      // Use the same short-id normalizer as the post-scope module so cached
      // posts (often stored as `pageId_postId`) match against the webhook's
      // post_id (which can be either form). Substring matching is unsafe —
      // it would conflate posts whose IDs share a suffix.
      const feedCache = (pageConfig as any).feed_cache;
      const posts = [...(feedCache?.engaging || []), ...(feedCache?.latest || [])];
      const targetShort = normalizePostId(postId);
      const postDetails = posts.find(
        (p: any) => p?.id && normalizePostId(p.id) === targetShort,
      );

      let productContext = '';
      if (postDetails) {
        productContext = `\n\n(Product: ${postDetails.message?.slice(0, 100)}...)`;
        console.log(`[TheBridge] 📰 Found context for post: ${postDetails.id}`);
      }

      // 4.2 Reply-Thread AI Gate — user→user nested replies only ('ai' mode;
      //     'never' already returned in step 2.7, replies to the page bypass).
      //     Judges whether the page joining the thread helps (a real question
      //     for us) or intrudes (two people talking to each other). Fails
      //     CLOSED: butting into a private exchange damages the brand more
      //     than skipping one borderline reply.
      if (isNestedReply && !replyToPage) {
        const verdict = await evaluateReplyThread({
          replyText: commentText,
          parentText: parentComment?.message || '',
          parentAuthorName: parentComment?.authorName || undefined,
          postCaption: postDetails?.message || undefined,
        }).catch(async (err) => {
          await console.error('❌ Reply-thread gate failed', { error: err instanceof Error ? err.message : String(err) });
          return null;
        });
        if (!verdict || verdict.should_reply === false) {
          await console.info('⏭️ Reply-thread gate: staying out of this user↔user thread', {
            reason: verdict?.reason || 'gate unavailable (fail closed)',
          });
          return;
        }
        await console.info('✅ Reply-thread gate: reply concerns the page — engaging', { reason: verdict.reason });
      }

      // 4.5 Commenter identity — fetch the Graph profile and persist it to
      //     messenger_users REGARDLESS of AI mode. This used to live inside the
      //     `if (useAI)` branch, so template-mode bridges never enriched the
      //     profile and commenters showed as "Unknown" in the inbox until they
      //     DM'd. Best-effort: a null profile still enriches with the public
      //     comment name from the webhook payload (value.from.name).
      const commenterProfile = await fetchUserProfile(senderId, pageConfig.access_token).catch(() => null);
      const profileForEnrichment = commenterProfile
        ? commenterProfile
        : { name: value.from?.name || undefined };
      enrichMessengerUserProfile(pageId, senderId, profileForEnrichment, platform).catch((err: any) =>
        console.warn('[TheBridge] Non-critical: commenter profile enrichment failed:', err?.message || err)
      );

      // 5. Build the answer ONCE — same body whether we DM it or post it publicly.
      //  • ai_reply OFF → static `private_intro` template (+ product context).
      //  • ai_reply ON  → the AI answers the customer's ACTUAL comment, grounded
      //    in the post, in the page's configured language/persona. Same brain
      //    that handles ongoing DMs, so the first reply already sounds alive.
      //    Falls back to the template if generation fails — never goes silent.
      const destination = config.reply_destination ?? 'dm';
      // Public mode is ALWAYS AI-generated — we never post a fixed template
      // publicly. DM mode follows the ai_reply toggle (template vs AI).
      const useAI = config.ai_reply || destination === 'public';
      let answer = `${config.private_intro}${productContext}`;
      let aiSucceeded = false;
      let toolsUsed: string[] = [];
      let freshPostCaption = ''; // hoisted — the audit save below reuses it for post_caption metadata
      if (useAI) {
        const chatbotSettings = await getChatbotSettings(pageId).catch(() => null);

        // Post grounding — ALWAYS fetch FRESH post details (caption + engagement
        // counts) so the AI knows exactly WHICH post the comment lives under,
        // even when feed_cache misses it (new posts, stale cache — the exact
        // failure that made replies read like context-free DMs). Downloading
        // the media itself stays gated by analyze_post_media; oversized media
        // (past Gemini's inline limits) is skipped and noted, never half-sent.
        let postMedia: MediaAttachment[] | undefined;
        let mediaGroundingNote = '';
        const freshPost = await getPostDetails(postId, pageConfig.access_token, { platform }).catch(() => null);
        if (freshPost) {
          freshPostCaption = freshPost.message || '';
          const noteBits: string[] = [];
          if (config.analyze_post_media) {
            const { media, skippedNotes } = await buildPostMedia(freshPost).catch(() => ({ media: [], skippedNotes: [] as string[] }));
            if (media.length > 0) {
              postMedia = media;
              noteBits.push(`(مرفقة معاها ${media.length} ميديا من المنشور باش تشوفها)`);
            }
            noteBits.push(...skippedNotes);
            console.log(`[TheBridge] 🖼️ Post analysis: ${media.length} media attached, ${skippedNotes.length} skipped`);
          }
          const insights = buildInsightsNote(freshPost);
          if (insights) noteBits.push(insights);
          if (noteBits.length > 0) mediaGroundingNote = `\n\n[${noteBits.join(' ')}]`;
        }

        // Public-mode rules: the operator's free-text instructions for HOW the
        // public answer should read (tone, what to include/avoid). DM mode
        // ignores this — its persona comes from the private_intro + chatbot.
        const publicRuleNote = destination === 'public' && config.public_instructions?.trim()
          ? `\n\n[تعليمات الرد العام (اتبعها بدقة): ${config.public_instructions.trim()}]`
          : '';

        // Frame the comment for the AI: WHO wrote it, WHERE it happened (which
        // post, with the real caption), the thread topology (top-level vs reply
        // to us vs reply to another user), and — for public replies — a hard
        // privacy wall so DM history can never leak under a public post.
        const postCaption = (freshPostCaption || postDetails?.message || '').replace(/\s+/g, ' ').trim();
        const commenterName = value.from?.name || '';
        const situationNote = `\n\n[سياق: هذا تعليق عام كتبو ${commenterName ? `"${commenterName}"` : 'زبون'} ضرك على منشور تاع الصفحة${postCaption ? ` اللي يقول: "${postCaption.slice(0, 300)}"` : ''} — ماشي رسالة خاصة في الماسنجر. إذا كاين محادثات قديمة معاه في التاريخ، استعملها باش تعرفو وتعرف وين وصلتو معاه، بصح ردك لازم يجاوب على التعليق هذا في سياق المنشور.]`;
        const threadNote = parentComment ? `\n\n${buildReplyThreadNote(parentComment, commenterName)}` : '';
        const privacyNote = destination === 'public'
          ? `\n\n[تنبيه خصوصية: ردك يتنشر عام تحت التعليق ويشوفو الجميع — عمرك ما تكشف معلومات من المحادثات الخاصة (أرقام هاتف، عناوين، طلبات، أسعار خاصة بيه).]`
          : '';

        const groundedComment = `${commentText}${situationNote}${threadNote}${mediaGroundingNote}${publicRuleNote}${privacyNote}`;

        // Conversation memory — the commenter may be an existing DM customer.
        // Passing their recent history lets the AI RECOGNIZE them instead of
        // greeting a regular like a stranger; getChatHistory's provenance tags
        // already mark which lines were public comments vs private DMs.
        const chatHistory: ChatMessage[] = await getChatHistory(pageId, senderId, CHAT_CONFIG.historyLimit).catch(() => []);
        // Who is this commenter? Profile was fetched in step 4.5 (always runs);
        // here we just shape it for the AI so it greets them by name and
        // matches their language.
        const commenterContext = buildUserContext(commenterProfile);
        if (commenterContext) commenterContext.platform = platform === 'instagram' ? 'instagram' : 'page';
        // ══════════════════════════════════════════════════════════════
        // MCP TOOL LOOP — same pattern as the Messenger processor.
        // The AI can call tools (browse feed, trigger handover, search KB,
        // etc.) in the background. Only the FINAL natural-language answer
        // is posted as the comment reply — tool execution steps are never
        // visible to the public.
        // ══════════════════════════════════════════════════════════════
        const profileId = pageConfig.user_id || null;

        const aiRes = await generateAIResponse(
          groundedComment, chatHistory, pageConfig as any, postMedia, commenterContext, chatbotSettings,
          undefined,  // behaviorContext — not built for comment bridge
          profileId,  // NOW PASSED — enables MCP tool loading + function calling
          undefined,  // skillsContext — not loaded for comment bridge
        ).catch((err) => {
          console.error('[TheBridge] AI reply generation failed, using template fallback', {
            error: err instanceof Error ? err.message : String(err),
          });
          return null;
        });

        // Fire-and-forget: log token usage for the initial AI call
        if (profileId && aiRes) {
          logTokenUsage({ userId: profileId, pageId, source: 'comment_bridge', response: aiRes }).catch(() => { });
        }

        if (aiRes?.success) {
          // Check for tool calls (function calling)
          let activeToolCalls = aiRes.functionCalls ||
            (aiRes.functionCall ? [aiRes.functionCall] : undefined);

          // Fallback: parse tool call from text if native function calling wasn't used
          if ((!activeToolCalls || activeToolCalls.length === 0) && aiRes.text) {
            const parsedCall = tryParseToolCallFromText(aiRes.text);
            if (parsedCall) {
              activeToolCalls = [parsedCall];
            }
          }

          if (activeToolCalls && activeToolCalls.length > 0 && profileId) {
            // ── TOOL LOOP: execute tools in the background, feed results back ──
            console.log(`[TheBridge] 🔧 Starting tool execution loop with initial tools: ${activeToolCalls.map(t => t.name).join(', ')}`);

            let depth = 0;
            const MAX_DEPTH = CHAT_CONFIG.maxAgenticDepth;
            // Depth is a runaway failsafe; the real limit is wall-clock time
            // (Vercel maxDuration) enforced below.
            const loopStartedAt = Date.now();
            const timeBudgetExceeded = () =>
              Date.now() - loopStartedAt > CHAT_CONFIG.agenticTimeBudgetMs;
            let finalAIResponseText = '';
            // Seed the loop with the SAME conversation memory the initial call
            // saw — otherwise the follow-up turns forget who the commenter is.
            let loopHistory: ChatMessage[] = [
              ...chatHistory,
              { role: 'user', content: groundedComment },
            ];

            while (activeToolCalls && activeToolCalls.length > 0 && profileId && depth < MAX_DEPTH && !timeBudgetExceeded()) {
              console.log(`[TheBridge] 🔄 Loop Depth: ${depth + 1}/${MAX_DEPTH} | Elapsed: ${Math.round((Date.now() - loopStartedAt) / 1000)}s | Executing ${activeToolCalls.length} tool(s) in parallel`);

              toolsUsed.push(...activeToolCalls.map(t => t.name));

              // Execute tools SEQUENTIALLY — public comment tool calls can have
              // side effects (handover, sheets write, etc.) that must not race
              // or reorder. Read-only tools could run concurrently, but without
              // a readOnly flag on the declaration we default to safe sequential.
              const results: Array<{ name: string; result: any }> = [];
              for (const toolCall of activeToolCalls) {
                console.log(`[TheBridge] ⚡ Executing: ${toolCall.name}`);
                try {
                  const result = await routeToolCall(
                    { name: toolCall.name, args: toolCall.args },
                    profileId,
                    {
                      contextOverrides: {
                        page_id: pageId,
                        psid: senderId,
                      },
                      pageId,
                      // Do NOT bypass approval — public comment AI-selected
                      // tools must go through the normal approval gate so
                      // requires_approval responses are surfaced correctly.
                      bypassApproval: false,
                    }
                  );
                  results.push({ name: toolCall.name, result });
                } catch (err) {
                  results.push({
                    name: toolCall.name,
                    result: { isError: true, content: String(err), success: false },
                  });
                }
              }

              // Detect requires_approval responses & queue them
              for (const { name, result } of results) {
                if (!result?.content) continue;
                try {
                  const parsed = JSON.parse(result.content);
                  if (parsed?.status === 'requires_approval') {
                    insertToolApprovalRequest({
                      profile_id: profileId,
                      page_id: pageId,
                      sender_psid: senderId,
                      sender_name: value.from?.name || null,
                      tool_name: parsed.tool_name || name,
                      provider_name: parsed.provider || 'unknown',
                      tool_args: parsed.submitted_args || {},
                      ai_reason: parsed.message || `Tool ${name} requires approval`,
                    }).catch(err => console.error('[TheBridge] ApprovalQueue Insert failed:', err));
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

              // Add tool results to history. Use a neutral placeholder for the
              // assistant turn — NEVER include tool names here, or Gemini will
              // replicate the pattern in its visible output and leak it publicly.
              loopHistory = [
                ...loopHistory,
                { role: 'assistant', content: 'ثواني برك نجدّد المعلومات.' } as any,
                { role: 'user', content: systemPromptToolMessage } as any,
              ];

              let followUpResponse;
              try {
                followUpResponse = await generateAIResponse(
                  '', loopHistory, pageConfig as any, undefined, commenterContext, chatbotSettings,
                  undefined, profileId, undefined
                );
              } catch (err) {
                console.error('[TheBridge] Follow-up AI generation threw, using fallback', { error: err instanceof Error ? err.message : String(err) });
                followUpResponse = { success: false, text: '' };
              }

              // Fire-and-forget: log token usage for tool follow-up call
              if (profileId) {
                logTokenUsage({ userId: profileId, pageId, source: 'comment_bridge', response: followUpResponse, metadata: { tool_followup: true, depth } }).catch(() => { });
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
                  finalAIResponseText = sanitizeToolLeakage(followUpResponse.text);
                } else if (destination !== 'public') {
                  const anySuccess = results.some(r => r.result.success);
                  finalAIResponseText = anySuccess
                    ? 'I found some information but had trouble formatting it. Let me try again.'
                    : 'I tried to use tools but they didn\'t work. Let me help you another way.';
                  console.log(`[TheBridge] ⚠️ followUpResponse failed or lacked text. Used fallback. Any tool success: ${anySuccess}`);
                } else {
                  // PUBLIC mode: an AI failure must stay a failure — never post a
                  // generic fallback under the comment. aiSucceeded stays false
                  // and the public guard below skips posting entirely.
                  console.warn('[TheBridge] ⚠️ followUpResponse failed in public mode — no fallback text, reply will be skipped');
                }
                activeToolCalls = undefined; // Break loop
              }
            }

            // Loop cut off with tool calls still pending (time budget or
            // runaway failsafe) — ask for a final summary
            if (activeToolCalls && activeToolCalls.length > 0) {
              console.warn(`[TheBridge] ⚠️ Tool loop cut off (depth ${depth}/${MAX_DEPTH}, elapsed ${Math.round((Date.now() - loopStartedAt) / 1000)}s). Asking for final AI summary.`);
              if (!finalAIResponseText) {
                const finalPrompt = '[SYSTEM: Tool execution paused due to multi-step limits. Please provide your final response to the user summarizing the information you have gathered so far.]';
                loopHistory = [...loopHistory, { role: 'user', content: finalPrompt } as any];

                let finalResponse;
                try {
                  finalResponse = await generateAIResponse(
                    '', loopHistory, pageConfig as any, undefined, commenterContext, chatbotSettings,
                    undefined, undefined, undefined  // Pass undefined to block further tool calls
                  );
                } catch (err) {
                  console.error('[TheBridge] Max-depth summary AI generation threw, using fallback', { error: err instanceof Error ? err.message : String(err) });
                  finalResponse = { success: false, text: '' };
                }

                // Fire-and-forget: log token usage for max-depth summary call
                if (profileId) {
                  logTokenUsage({ userId: profileId, pageId, source: 'comment_bridge', response: finalResponse, metadata: { max_depth_summary: true } }).catch(() => { });
                }

                if (finalResponse.success && finalResponse.text) {
                  finalAIResponseText = sanitizeToolLeakage(finalResponse.text);
                } else if (destination !== 'public') {
                  finalAIResponseText = 'I found some information but had trouble formatting it. Please let me know if you need more details.';
                } else {
                  // PUBLIC mode: never post a generic template — leave empty so
                  // aiSucceeded stays false and the public guard skips posting.
                  console.warn('[TheBridge] ⚠️ Cut-off summary failed in public mode — no fallback text, reply will be skipped');
                }
              }
            }

            if (finalAIResponseText?.trim()) {
              answer = finalAIResponseText.trim();
              aiSucceeded = true;
              const uniqueToolsUsed = Array.from(new Set(toolsUsed)).join(',');
              console.log(`[TheBridge] 🧠 AI reply with tools (${uniqueToolsUsed}) — final text only, tool steps hidden from public`);
            } else if (destination !== 'public' && aiRes.text?.trim()) {
              // Tool loop didn't produce final text, but initial response had text.
              // ONLY in DM mode — the initial pre-tool response is stale (generated
              // before tools ran) and may contain incomplete info or tool-call
              // narration that must never be posted publicly. In public mode,
              // aiSucceeded stays false so the public guard below skips posting.
              const sanitizedFallback = sanitizeToolLeakage(aiRes.text).trim();
              if (sanitizedFallback) {
                answer = sanitizedFallback;
                aiSucceeded = true;
                console.log('[TheBridge] 🧠 AI-generated reply (tool loop produced no final text, using initial response)');
              } else {
                console.warn('[TheBridge] ⚠️ Sanitized initial response was empty — falling back to private_intro template');
              }
            } else if (destination === 'public') {
              // PUBLIC mode: tool loop failed to produce final text, and we cannot
              // reuse the stale initial response. aiSucceeded stays false so the
              // public guard below skips posting entirely — consistent with the
              // followUpResponse and max-depth failure guards above.
              console.warn('[TheBridge] ⚠️ Tool loop failed in public mode — not reusing stale initial text, reply will be skipped');
            } else {
              console.warn('[TheBridge] ⚠️ AI reply empty — falling back to private_intro template');
            }
          } else if (aiRes.text?.trim()) {
            // No tool calls — just use the text directly
            const sanitizedDirect = sanitizeToolLeakage(aiRes.text).trim();
            if (sanitizedDirect) {
              answer = sanitizedDirect;
              aiSucceeded = true;
              console.log('[TheBridge] 🧠 AI-generated reply to the comment (no tools needed)');
            } else {
              console.warn('[TheBridge] ⚠️ Sanitized reply was empty — falling back to private_intro template');
            }
          } else {
            console.warn('[TheBridge] ⚠️ AI reply empty — falling back to private_intro template');
          }
        } else {
          console.warn('[TheBridge] ⚠️ AI reply failed — falling back to private_intro template');
        }
      }

      // 6. Delivery — route to a public comment reply OR the private DM handoff.
      //    The id of the comment WE post is captured here and persisted in 7b:
      //    it is how a later reply to our own comment is recognized as ours
      //    without asking Graph (whose `from` field on a page-authored comment
      //    is unreliable — see fetchParentComment).
      let ourCommentId: string | null = null;
      if (destination === 'public') {
        // PUBLIC MODE: answer right under the comment, visible to everyone. No DM,
        // so no 24h-window concern and no engagement/DM-thread state to seed.
        // Public is ALWAYS AI — if generation failed we skip rather than post a
        // canned template under the comment for the whole world to see. The
        // dedup reservation is released in finally{} so a redelivery can retry.
        if (!aiSucceeded) {
          await console.error('❌ Public reply skipped — AI generation failed (never post a template publicly)');
          return;
        }
        const posted = await sendCommentReply(commentId, answer, pageConfig.access_token, { platform });
        if (!posted.success) {
          // finally{} releases the dedup reservation so a redelivery can retry.
          await console.error('❌ Public reply failed — bridge incomplete');
          return;
        }
        // Mark the AI's reply comment ID so when Facebook echoes it back as a
        // feed event, we skip it instead of treating it as a human reply.
        if (posted.commentId) {
          markCommentBridged(posted.commentId);
          ourCommentId = posted.commentId;
        }
        console.log(`[TheBridge] 📣 Public reply posted under comment ${commentId}`);
      } else {
        // DM MODE: optional public acknowledgment that boosts the post's reach,
        // then the private reply itself. Use the comment-scoped Send API
        // (recipient.comment_id) via sendPrivateReply, NOT the PSID Send API —
        // a commenter who never DM'd has no open 24h window, so sendMessage()
        // fails with Graph error #10. Private Replies are allowed once per
        // comment within 7 days — exactly the comment→DM handoff here.
        // The ack is opt-out (public_reply_enabled) and can be AI-written
        // (public_reply_ai) instead of the fixed template. AI generation is a
        // short, tool-free, history-free call — it must never answer the
        // question publicly, only nudge them to their inbox — and it falls back
        // to the template on any failure so the ack never goes silent.
        let ackText = config.public_reply;
        if (config.public_reply_enabled && config.public_reply_ai) {
          const chatbotSettingsForAck = await getChatbotSettings(pageId).catch(() => null);
          const generatedAck = await generatePublicAck({
            commentText: sanitizeComment(commentText),
            commenterName: value.from?.name || null,
            postCaption: freshPostCaption || postDetails?.message || null,
            personaPrompt: chatbotSettingsForAck?.is_custom_prompt_enabled
              ? chatbotSettingsForAck?.system_prompt_custom
              : null,
            conversationStyle: chatbotSettingsForAck?.conversation_style || null,
            language: chatbotSettingsForAck?.preferred_language || null,
            templateExample: config.public_reply || null,
          }).catch(() => null);
          if (generatedAck) {
            ackText = generatedAck;
            console.log(`[TheBridge] 🤖 AI-written public acknowledgment`);
          } else {
            console.log(`[TheBridge] ↩️ AI ack unavailable — using template`);
          }
        }

        if (config.public_reply_enabled && ackText) {
          const ackResult = await sendCommentReply(commentId, ackText, pageConfig.access_token, { platform });
          if (ackResult.success && ackResult.commentId) {
            markCommentBridged(ackResult.commentId);
            // The ack is a page-authored comment too — customers reply to it,
            // so it must be recognizable as ours later.
            ourCommentId = ackResult.commentId;
          }
          if (ackResult.success) {
            console.log(`[TheBridge] ✅ Public acknowledgment sent`);
          } else {
            console.warn(`[TheBridge] ⚠️ Public acknowledgment failed`, ackResult);
          }
        }

        const dmResult = await sendPrivateReply(commentId, answer, pageConfig.access_token, { platform });
        if (!dmResult.ok) {
          // Surface the REAL cause instead of falsely logging success.
          await console.error('❌ Private reply failed — bridge incomplete', {
            reason: dmResult.reason,
            code: dmResult.errorCode,
            subcode: dmResult.errorSubcode,
            message: dmResult.errorMessage,
          });
          return;
        }
        console.log(`[TheBridge] 🚀 Private reply sent to ${maskedSenderId}`);
      }

      // 7. Audit & Persistence — save BOTH the user's comment and the AI reply
      //    so the AI has the full conversation context on next interaction.
      const sanitizedComment = sanitizeComment(commentText);

      // 7a. Save the user's original comment as a 'user' message.
      //     Without this, the AI only sees its own reply in chat_logs and has
      //     no idea what the customer originally asked.
      await saveChatMessage({
        page_id: pageId,
        user_sender_id: senderId,
        message: commentText,
        role: 'user',
        metadata: {
          source: 'comment_bridge',
          comment_id: commentId,
          post_id: postId,
          is_comment: true,
          // Post caption — lets getChatHistory's provenance tag tell the AI
          // WHICH post the customer commented on (a raw post_id means nothing
          // to the model). Fresh Graph caption first, feed_cache fallback.
          post_caption: (freshPostCaption || postDetails?.message || '').slice(0, 200) || undefined,
          commenter_name: value.from?.name || undefined,
          // Thread topology — when this was a REPLY to another comment, record
          // whose comment it answered so future history reads (DM or comment)
          // reconstruct the thread instead of flattening it.
          parent_comment_id: parentComment?.commentId || undefined,
          comment_reply_to: parentComment ? {
            author_name: parentComment.authorName || undefined,
            is_page: parentComment.isPageComment,
            snippet: parentComment.message ? parentComment.message.slice(0, 120) : undefined,
          } : undefined,
        },
      });

      // 7b. Save the AI's reply as an 'assistant' message.
      //     `comment_id` is the id of the comment WE posted (public replies and
      //     DM-mode acks alike). Persisting it is what lets a later reply to our
      //     own comment be recognized as ours — see fetchParentComment. Without
      //     it, the thread gate misreads a customer continuing OUR conversation
      //     as two strangers talking, and fails closed on them.
      const chatLogPayload: any = {
        page_id: pageId,
        user_sender_id: senderId,
        message: answer,
        role: 'assistant',
        metadata: {
          source: 'comment_bridge',
          post_id: postId,
          comment_id: ourCommentId || undefined,
          is_comment: destination === 'public' ? true : undefined,
          trigger_comment: sanitizedComment,
          trigger_mode: triggerMode,
          reply_destination: destination,
          ai_reply: useAI,
          tools_used: toolsUsed.length ? Array.from(new Set(toolsUsed)).join(',') : undefined,
        }
      };

      await saveChatMessage(chatLogPayload);

      // Refresh TTL for the processed comment so it doesn't expire too early
      markCommentBridged(commentId);

      // 8. Engagement Tracking — only the DM path opens a conversation the
      //    Anticipatory Soul can follow up on. A public reply has no DM thread.
      if (destination === 'dm') {
        await updateEngagementReadStatus(pageId, senderId, Date.now());
        console.log(`[TheBridge] 👁️ Engagement state initialized for ${senderId}`);
      }

      // Bridge succeeded — keep the reservation
      bridgeCompleted = true;

    } catch (error) {
      await console.error('❌ Execution failed', { error: error instanceof Error ? error.message : String(error) });
    }
  } finally {
    // Release the reservation if bridging didn't complete (early returns or errors)
    if (!bridgeCompleted) {
      unmarkCommentBridged(commentId);
    }
  }
}

// ───────────────────────────────────────────────────────────────────────────
// captureHumanCommentReply — when the page owner manually replies to a
// comment from Facebook's UI (not via AI). We need to:
//   1. Find the original commenter's PSID (from chat_logs or Graph API)
//   2. Save the reply to chat_logs so the AI has context
//   3. Activate handover so the AI doesn't override the human's conversation
// ───────────────────────────────────────────────────────────────────────────

async function captureHumanCommentReply(
  pageId: string,
  pageConfig: any,
  value: CommentEvent['value'],
  platform: 'facebook' | 'instagram',
): Promise<void> {
  const replyText = value.message || '';
  const replyCommentId = value.comment_id;
  const parentCommentId = value.parent_id;
  const postId = value.post_id;

  if (!replyText) {
    debugLog('[TheBridge] 👤 Human comment reply has no text, skipping');
    return;
  }

  try {
    // 1. Find the original commenter's PSID.
    //    Try chat_logs first — we store comment_id in metadata when the bridge
    //    processes a user's comment. If the comment wasn't processed by the
    //    bridge (e.g. it didn't match keywords), fall back to Graph API.
    let customerPsid: string | null = null;

    // Query chat_logs for the specific user message whose metadata.comment_id
    // matches the parent comment — scoped to this thread, not a page-wide scan.
    if (parentCommentId) {
      try {
        const supabase = getSupabaseClient();
        const { data: existingMsgs } = await supabase
          .from('chat_logs')
          .select('user_sender_id')
          .eq('page_id', pageId)
          .eq('role', 'user')
          .eq('metadata->>comment_id', String(parentCommentId))
          .limit(1);

        if (existingMsgs && existingMsgs.length > 0) {
          customerPsid = existingMsgs[0].user_sender_id;
        }
      } catch {
        // Non-critical — fall through to Graph API lookup
      }
    }

    // 2. If not found in chat_logs, fetch the parent comment from Graph API
    if (!customerPsid && parentCommentId && pageConfig.access_token) {
      try {
        const baseUrl = platform === 'instagram'
          ? 'https://graph.facebook.com/v25.0'
          : 'https://graph.facebook.com/v25.0';
        const res = await fetch(
          `${baseUrl}/${parentCommentId}?fields=from{id,name}&access_token=${pageConfig.access_token}`
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.from?.id && data.from.id !== pageId) {
            customerPsid = data.from.id;
          }
        }
      } catch {
        // Non-critical — we'll save with a placeholder
      }
    }

    if (!customerPsid) {
      console.warn('[TheBridge] 👤 Could not determine original commenter PSID for human reply — skipping save to avoid polluting messenger_users and handover state');
      return;
    }

    console.log(`[TheBridge] 👤 Capturing human comment reply for customer ${customerPsid}: "${replyText.slice(0, 50)}..."`);

    // 3. Save the human reply to chat_logs
    await saveChatMessage({
      page_id: pageId,
      user_sender_id: customerPsid,
      message: replyText,
      role: 'assistant',
      metadata: {
        source: 'human_comment',
        comment_id: replyCommentId,
        parent_comment_id: parentCommentId,
        post_id: postId,
        is_comment: true,
      },
    });

    // 4. Activate handover so the AI knows the human is handling this
    try {
      const handoverStatus = await HandoverService.getStatus(pageId, customerPsid);
      if (handoverStatus.isActive) {
        await HandoverService.refreshHandover(pageId, customerPsid);
        console.log(`[TheBridge] 👤 Handover already active — refreshed for ${customerPsid}`);
      } else {
        await HandoverService.requestHandover(pageId, customerPsid, 'Human agent replied manually to a comment');
        console.log(`[TheBridge] 👤 Handover activated for ${customerPsid} — human agent replied to comment`);
      }
    } catch (handoverErr) {
      console.warn('[TheBridge] 👤 Handover activation failed (non-critical):', handoverErr instanceof Error ? handoverErr.message : handoverErr);
    }
  } catch (error) {
    console.error('[TheBridge] 👤 Failed to capture human comment reply:', error instanceof Error ? error.message : String(error));
  }
}
