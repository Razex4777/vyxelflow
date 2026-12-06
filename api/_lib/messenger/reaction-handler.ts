/**
 * Reaction Handler for Messenger
 * Processes user reactions to bot messages and generates contextual responses
 */

import type { FacebookMessagingEvent } from '../services/supabase/types/index.js';
import { sendMessage, setTypingIndicator, markAsSeen } from '../services/facebook.js';
import { generateAIResponse } from '../gemini/index.js';
import { CHAT_CONFIG } from '../gemini/config.js';
import { getPageConfig, getChatHistory, saveChatMessage, getChatbotSettings, updateMessageReaction, getEngagementConfig } from '../services/supabase.js';
import { fetchUserProfile, buildUserContext } from '../gemini/context/facebook_user.js';
import { generateQuickReplies as generateAIQuickReplies } from '../background-tasks/index.js';
import type { QuickReply } from '../services/supabase/types/messenger.js';

// Debug mode
const DEBUG_MODE = process.env.WEBHOOK_DEBUG === 'true';
const debugLog = (msg: string, ...args: unknown[]) => { if (DEBUG_MODE) console.log(msg, ...args); };

/**
 * Process a reaction event from Facebook Messenger
 */
export async function processReaction(event: FacebookMessagingEvent): Promise<void> {
  const senderId = event.sender.id;
  const pageId = event.recipient.id;
  const platform = event.object || 'page';
  const igAccountId: string | undefined = platform === 'instagram' ? pageId : undefined;

  const messageMetadata = platform === 'instagram' ? { platform, ig_account_id: igAccountId } : undefined;


  const reaction = event.reaction;

  debugLog(`[Reaction] 🎯 Processing reaction`);

  if (!reaction) {
    debugLog(`[Reaction] ❌ No reaction object`);
    return;
  }

  const messageId = reaction.mid;
  const action = reaction.action;
  const emoji = reaction.emoji || reaction.reaction;

  if (action === 'react' && emoji) {
    // Store reaction
    debugLog(`[Reaction] 💾 Storing ${emoji}`);
    await updateMessageReaction(messageId, emoji);

    const pageConfig = await getPageConfig(pageId);
    if (!pageConfig) {
      console.log(`[Reaction] ❌ Page not found: ${pageId}`);
      return;
    }

    // Use Engagement Protocol config instead of chatbot_settings
    let engagementConfig;
    try {
      engagementConfig = await getEngagementConfig(pageId);
    } catch (engagementError) {
      console.error(`[Reaction] ❌ Failed to fetch engagement config for page ${pageId}:`, engagementError);
      debugLog(`[Reaction] ⚠️ Failed to fetch engagement config:`, engagementError);
      return; // Return safely without crashing the webhook
    }

    // Check if protocol is enabled AND reactions are enabled
    if (!engagementConfig.enabled || !engagementConfig.reactions_enabled) {
      debugLog(`[Reaction] ⏭️ Engagement protocol or reactions disabled`);
      return;
    }

    // Get chatbot settings for language/style (still needed for AI generation)
    const chatbotSettings = await getChatbotSettings(pageId);

    try {
      await markAsSeen(senderId, pageConfig.access_token, { platform: platform as any });
      await setTypingIndicator(senderId, pageConfig.access_token, true, { platform: platform as any });

      const history = await getChatHistory(pageId, senderId, CHAT_CONFIG.historyLimit);
      const reactionMessage = `[USER REACTED WITH ${emoji} TO MY PREVIOUS MESSAGE]`;

      const userProfile = await fetchUserProfile(senderId, pageConfig.access_token);
      const userContext = buildUserContext(userProfile);

      const aiResponse = await generateAIResponse(
        reactionMessage, history, pageConfig, undefined, userContext, chatbotSettings
      );

      if (aiResponse.success && aiResponse.text) {
        const preferredLang = chatbotSettings?.preferred_language || 'ar_DZ';

        let quickReplies: QuickReply[] | undefined;

        // Use Engagement Protocol for quick_replies_enabled
        if (engagementConfig.quick_replies_enabled) {
          const aiQuickReplies = await generateAIQuickReplies({
            aiResponse: aiResponse.text,
            userMessage: reactionMessage,
            conversationHistory: history.map(h => ({ role: h.role, content: h.content })),
            language: preferredLang
          }).catch(() => null);

          quickReplies = aiQuickReplies?.buttons || undefined;
        }

        const sendResult = await sendMessage(
          senderId, aiResponse.text, pageConfig.access_token, { quickReplies, platform: platform as any }
        );

        if (sendResult.success) {
          await saveChatMessage({
            page_id: pageId,
            user_sender_id: senderId,
            message: aiResponse.text,
            role: 'assistant',
            message_id: sendResult.messageId || null,
            metadata: messageMetadata
          });
          debugLog(`[Reaction] ✅ Response sent`);
        }
      }
    } catch (error) {
      console.error(`[Reaction] ❌ Error:`, error instanceof Error ? error.message : 'Unknown');
    } finally {
      await setTypingIndicator(senderId, pageConfig.access_token, false, { platform: platform as any });
    }
  } else if (action === 'unreact') {
    debugLog(`[Reaction] 🗑️ Removing reaction`);
    await updateMessageReaction(messageId, null);
  }
}
