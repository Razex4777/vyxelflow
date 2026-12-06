/**
 * Quick Replies Generator
 * Generates AI-powered or rule-based quick reply suggestions
 */

import type { QuickReply } from '../../services/supabase/types/messenger.js';
import type { ChatMessage, ChatbotSettings } from '../../services/supabase/types/index.js';
import { detectConversationContext, suggestQuickReplies, buildQuickReplies } from '../../messenger/quick-replies.js';
import { generateQuickReplies as generateAIQuickReplies } from '../../background-tasks/index.js';

/**
 * Generate quick replies if enabled in settings
 * Falls back to rule-based generation if AI fails
 */
export async function generateQuickRepliesIfEnabled(
  chatbotSettings: ChatbotSettings | null,
  aiResponseText: string,
  messageText: string,
  history: ChatMessage[]
): Promise<QuickReply[] | undefined> {
  const preferredLang = chatbotSettings?.preferred_language || 'ar_DZ';
  console.log(`[Webhook] 🔄 Generating quick replies (lang: ${preferredLang})...`);

  // Try AI-generated quick replies first
  const aiQuickReplies = await generateAIQuickReplies({
    aiResponse: aiResponseText,
    userMessage: messageText,
    conversationHistory: history.map(h => ({ role: h.role, content: h.content })),
    language: preferredLang
  }).catch(() => null);

  if (aiQuickReplies && aiQuickReplies.buttons.length > 0) {
    console.log(`[Webhook] ✅ AI-generated ${aiQuickReplies.buttons.length} quick replies`);
    return aiQuickReplies.buttons;
  }

  // Fallback to rule-based
  console.log('[Webhook] ⚠️ AI quick replies failed/empty, using rule-based fallback');
  const conversationContext = detectConversationContext(
    messageText,
    history.map(h => ({ role: h.role, content: h.content }))
  );
  const quickReplySuggestion = suggestQuickReplies(aiResponseText, conversationContext, preferredLang);

  return buildQuickReplies(quickReplySuggestion, preferredLang);
}
