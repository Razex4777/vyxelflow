/**
 * Emoji Reaction Runner
 * ─────────────────────────────────────────────────────────────────────────
 * Decides whether the AI should tap an emoji on the customer's message, picks
 * one, and sends it. Designed to be raced against reply generation via
 * Promise.allSettled so the reaction lands while the bot is still "typing".
 *
 * Single responsibility: gates + orchestration. The emoji CHOICE lives in
 * background-tasks/emoji-reaction, the SEND lives in services/facebook.
 *
 * Contract: never throws, never returns a value the caller must handle. Every
 * failure is swallowed and logged — a garnish must not break the meal.
 */

import { pickEmojiReaction } from '../../background-tasks/emoji-reaction/index.js';
import { sendReaction } from '../../services/facebook.js';
import type { EngagementConfig } from '../../services/supabase/protocols.js';
import type { ChatbotSettings, ChatMessage } from '../../services/supabase/types/index.js';

export interface EmojiReactionRunnerParams {
    engagementConfig: EngagementConfig | null | undefined;
    chatbotSettings: ChatbotSettings | null | undefined;
    pageId: string;
    senderId: string;
    /** mid of the CUSTOMER'S message — the reaction target. */
    messageId: string | undefined;
    messageText: string;
    history: ChatMessage[];
    accessToken: string;
    platform: string;
}

/**
 * Gate → pick → send. Resolves to true only when an emoji was actually sent.
 */
export async function maybeReactToCustomerMessage(
    params: EmojiReactionRunnerParams,
): Promise<boolean> {
    const {
        engagementConfig, chatbotSettings, pageId, senderId,
        messageId, messageText, history, accessToken, platform,
    } = params;

    try {
        // ── Gate 1: protocol switches ──
        // `ai_reacts_enabled` is the OUTBOUND switch and is deliberately NOT
        // `reactions_enabled` (that one governs the opposite feature: replying
        // in text when a customer reacts to us).
        if (!engagementConfig?.enabled || !engagementConfig.ai_reacts_enabled) return false;

        // ── Gate 2: we need a message id to react to ──
        // Instagram/echo edge cases can omit the mid; without it there is no target.
        if (!messageId) return false;

        // ── Gate 3: nothing to judge ──
        // Media-only messages carry no text for the picker to reason about.
        if (!messageText?.trim()) return false;

        // ── Gate 4: frequency roll ──
        // Its own probability, independent of the inbound feature's slider.
        const probability = clampProbability(engagementConfig.ai_react_probability);
        if (probability === 0) return false;
        if (Math.random() * 100 >= probability) return false;

        // ── Pick ──
        // Persona only when the operator actually enabled their custom prompt,
        // mirroring how the main reply path decides to use it.
        const personaPrompt = chatbotSettings?.is_custom_prompt_enabled
            ? chatbotSettings?.system_prompt_custom
            : null;

        const choice = await pickEmojiReaction({
            userMessage: messageText,
            personaPrompt,
            conversationStyle: chatbotSettings?.conversation_style,
            language: chatbotSettings?.preferred_language,
            recentHistory: history?.map(h => ({ role: h.role, content: h.content })),
        });

        // null = "don't react" — the common, healthy outcome.
        if (!choice) return false;

        const sent = await sendReaction(
            pageId, senderId, messageId, choice.emoji, accessToken,
            { platform: platform === 'instagram' ? 'instagram' : 'facebook' },
        );

        if (sent) {
            console.log(`[EmojiReaction] ✅ Reacted ${choice.emoji} — ${choice.reason}`);
        }
        return sent;
    } catch (err) {
        // Belt-and-braces: the picker and sender already swallow their own
        // errors, but this runner must never reject inside Promise.allSettled.
        console.warn('[EmojiReaction] Runner error:', err instanceof Error ? err.message : err);
        return false;
    }
}

/** Clamp a possibly-garbage config value into 0-100. */
function clampProbability(value: unknown): number {
    const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    return Math.max(0, Math.min(100, n));
}
