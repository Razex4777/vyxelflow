/**
 * Auto-Blacklist Logic
 * Checks if user should be auto-blacklisted based on:
 * - Negative sentiment patterns (when auto_block_sentiment is enabled)
 * - Spam patterns (when auto_block_repetitive is enabled)
 * 
 * Uses dynamic AntiSpamConfig from protocols table
 * Supports temporary timeouts instead of permanent bans
 * Supports AI-based timeout decision using conversation history
 */

import { CHAT_CONFIG } from '../../gemini/config.js';
import {
  autoBlacklistUser,
  temporaryTimeoutUser,
  getRecentNegativeCount,
  checkNegativeDominance,
  saveChatMessage,
  getChatHistory
} from '../../services/supabase.js';
import type { AntiSpamConfig } from '../../services/supabase.js';
import { getAITimeoutDecision } from './ai-timeout.js';

/**
 * Check if user should be auto-blacklisted based on sentiment patterns AND spam detection
 * Uses dynamic config from protocols.anti_spam
 * 
 * @param pageId - Facebook page ID
 * @param senderId - User sender ID
 * @param antiSpamConfig - Dynamic Anti-Spam configuration
 * @param isSpam - Whether the current message was detected as spam by the AI
 * @param spamConfidence - Confidence score from spam detection (0-1)
 * @returns Object with blocked status and timeout info
 */
export interface BlacklistResult {
  blocked: boolean;
  temporary: boolean;
  reason: string | null;
  timeoutMinutes: number | null;
}

export async function checkAutoBlacklist(
  pageId: string,
  senderId: string,
  antiSpamConfig: AntiSpamConfig,
  isSpam: boolean = false,
  spamConfidence: number = 0,
  messageText: string = ''
): Promise<BlacklistResult> {
  const result: BlacklistResult = {
    blocked: false,
    temporary: false,
    reason: null,
    timeoutMinutes: null
  };

  // If anti-spam is completely disabled, skip all checks
  if (!antiSpamConfig.enabled) {
    return result;
  }

  const historyLimit = CHAT_CONFIG.historyLimit;
  const { antiSpam } = CHAT_CONFIG;

  // Use dynamic sensitivity_threshold or fall back to hardcoded
  const dominanceThreshold = antiSpamConfig.sensitivity_threshold || antiSpam.dominanceThreshold;

  const consecutiveThreshold = Math.max(
    antiSpam.minConsecutiveThreshold,
    Math.ceil(historyLimit * antiSpam.consecutiveRatio)
  );
  const minMessagesForDominance = antiSpam.minMessagesForDominance;

  // Check sentiment-based blocking (if enabled) - PERMANENT BLACKLIST
  if (antiSpamConfig.auto_block_sentiment) {
    const recentNegativeCount = await getRecentNegativeCount(pageId, senderId, consecutiveThreshold + 2);
    const { stats } = await checkNegativeDominance(pageId, senderId, historyLimit);

    const negativityRatio = stats.total > 0 ? stats.negative / stats.total : 0;
    const isDominant = stats.total >= minMessagesForDominance && negativityRatio >= dominanceThreshold;

    if (recentNegativeCount >= consecutiveThreshold || isDominant) {
      console.log(`[AntiSpam] 🚨 User ${senderId} flagged for sentiment-based blacklist.`);
      const reason = isDominant
        ? `Auto-blacklisted: Negative sentiment is dominant (${(negativityRatio * 100).toFixed(1)}% of ${stats.total} messages, threshold: ${(dominanceThreshold * 100).toFixed(0)}%)`
        : `Auto-blacklisted: ${recentNegativeCount} consecutive negative messages`;
      await autoBlacklistUser(pageId, senderId, reason);

      result.blocked = true;
      result.temporary = false;
      result.reason = reason;
      return result;
    }
  }

  // Check spam-based blocking (if enabled) - TEMPORARY TIMEOUT
  if (antiSpamConfig.auto_block_repetitive && isSpam) {
    let timeoutMinutes: number;
    let aiDecided = false;
    let aiReason = '';

    if (antiSpamConfig.timeout_ai_decide) {
      // AI analyzes conversation history to decide timeout duration
      console.log(`[AntiSpam] 🤖 Fetching chat history for AI timeout decision...`);

      try {
        const chatHistory = await getChatHistory(pageId, senderId, 20);
        const formattedHistory = chatHistory.map(msg => ({
          role: msg.role as 'user' | 'assistant',
          message: msg.content // Use content as per ChatMessage type mapping in chat.ts
        }));

        const aiDecision = await getAITimeoutDecision(formattedHistory);
        timeoutMinutes = aiDecision.timeout_minutes;
        aiReason = aiDecision.reason;
        aiDecided = true;

        console.log(`[AntiSpam] 🤖 AI decision: ${timeoutMinutes} min (${aiDecision.severity}) - ${aiReason}`);
      } catch (err) {
        console.error(`[AntiSpam] ❌ AI decision failed, falling back to static timeout:`, err);
        timeoutMinutes = antiSpamConfig.timeout_duration_minutes || 30;
        aiDecided = false;
      }
    } else {
      timeoutMinutes = antiSpamConfig.timeout_duration_minutes || 30;
    }

    const reason = aiDecided
      ? `AI-decided timeout (${timeoutMinutes} min): ${aiReason}`
      : `Temporary timeout: Spam pattern detected. You are muted for ${timeoutMinutes} minutes. Please calm down.`;

    console.log(`[AntiSpam] ⏱️ User ${senderId} timed out for ${timeoutMinutes} minutes (spam detected)`);
    await temporaryTimeoutUser(pageId, senderId, reason, timeoutMinutes);

    // Save a system message for AI context (include messageText so AI knows what was spam)
    await saveChatMessage({
      page_id: pageId,
      user_sender_id: senderId,
      message: `[⏸️ SYSTEM] User has been ${aiDecided ? 'AI-timed out' : 'temporarily muted'} for ${timeoutMinutes} minutes due to spam behavior. They triggered this with the message: "${messageText}". ${aiDecided ? `AI reasoning: ${aiReason}` : ''} When they return, acknowledge this specific spam behavior and their return.`,
      role: 'assistant'
    });

    result.blocked = true;
    result.temporary = true;
    result.reason = reason;
    result.timeoutMinutes = timeoutMinutes;
    return result;
  }

  return result;
}
