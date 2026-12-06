/**
 * AI Emoji Reaction Picker (Gemini Flash Lite)
 * ─────────────────────────────────────────────────────────────────────────
 * Picks ONE emoji for the AI to tap on the CUSTOMER'S message — the outbound
 * direction. (The inbound direction, where a customer reacts to OUR message
 * and the AI replies in text, lives in messenger/reaction-handler.ts and is a
 * completely separate feature with its own toggle.)
 *
 * Runs in PARALLEL with reply generation, so the reaction lands while the bot
 * is still "typing" — the way a human taps ❤️ and then writes.
 *
 * Non-blocking by contract: every failure path returns null, and null means
 * "react with nothing". A reaction is a garnish; it must never delay, break,
 * or replace the actual reply.
 */

import { EMOJI_REACTION_INSTRUCTION } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

// ============================================
// CONFIG
// ============================================

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const GENERATION_CONFIG = {
    // Low temperature: reaction choice should be predictable and safe, not creative.
    temperature: 0.3,
    topP: 0.9,
    maxOutputTokens: 64,
};

/** Hard cap so a hung request can never hold up the reply it races against. */
const TIMEOUT_MS = 6000;

/**
 * Emojis the AI is allowed to send. An allowlist (not a regex) is the only
 * reliable guard: it blocks prompt-injected text, multi-emoji strings, and
 * anything tonally unsafe (no 💩/🤡/🖕 style reactions ever reaching a customer).
 */
export const ALLOWED_REACTION_EMOJIS = [
    '❤️', '😍', '🥰', '😊', '😂', '🙏', '👍', '✅',
    '🔥', '🎉', '👏', '💪', '🤍', '👌', '🙌', '⭐',
] as const;

// ============================================
// TYPES
// ============================================

export interface EmojiReactionInput {
    /** The customer's message we may react to. */
    userMessage: string;
    /** Brand persona — chatbot_settings.system_prompt_custom when enabled. */
    personaPrompt?: string | null;
    /** chatbot_settings.conversation_style (e.g. 'luxury', 'playful'). */
    conversationStyle?: string | null;
    /** chatbot_settings.preferred_language. */
    language?: string | null;
    /** A little recent context so the emoji fits the thread, not just one line. */
    recentHistory?: Array<{ role: string; content: string }>;
}

export interface EmojiReactionResult {
    emoji: string;
    reason: string;
}

interface GeminiResponse {
    candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
    error?: { message?: string };
}

// ============================================
// MAIN
// ============================================

/**
 * Choose an emoji reaction for the customer's message.
 * @returns the emoji + reason, or null when the AI decides not to react
 *          (the common, correct outcome) or anything at all fails.
 */
export async function pickEmojiReaction(
    input: EmojiReactionInput,
): Promise<EmojiReactionResult | null> {
    const message = (input.userMessage || '').trim();
    if (!message) return null;

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
        console.warn('[EmojiReaction] No Gemini API key, skipping');
        return null;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
        const response = await fetch(`${API_URL}?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                system_instruction: { parts: [{ text: EMOJI_REACTION_INSTRUCTION }] },
                contents: [{ parts: [{ text: buildContextPrompt(input) }] }],
                generationConfig: {
                    ...GENERATION_CONFIG,
                    thinkingConfig: { thinkingLevel: 'minimal' },
                },
            }),
            signal: controller.signal,
        });

        if (!response.ok) {
            const errorText = await response.text().catch(() => '');
            console.warn(`[EmojiReaction] API error ${response.status}: ${errorText.slice(0, 150)}`);
            return null;
        }

        const data = await response.json() as GeminiResponse;
        if (data.error) {
            console.warn('[EmojiReaction] API returned error:', data.error.message);
            return null;
        }

        const rawText = data.candidates?.[0]?.content?.parts
            ?.filter(p => !p.thought && p.text)
            .map(p => p.text)
            .join('')
            .trim() || '';

        return parseReactionResponse(rawText);
    } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
            console.warn(`[EmojiReaction] Timed out after ${TIMEOUT_MS}ms — skipping reaction`);
        } else {
            console.warn('[EmojiReaction] Failed:', err instanceof Error ? err.message : err);
        }
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
}

// ============================================
// HELPERS
// ============================================

function buildContextPrompt(input: EmojiReactionInput): string {
    const persona = (input.personaPrompt || '').trim();
    const history = (input.recentHistory || [])
        .slice(-3)
        .map(h => `${h.role === 'user' ? 'Customer' : 'Business'}: ${h.content.slice(0, 120)}`)
        .join('\n');

    return [
        persona
            ? `BRAND PERSONA (match this voice):\n${persona.slice(0, 600)}`
            : 'BRAND PERSONA: not specified — stay neutral and restrained.',
        input.conversationStyle ? `CONVERSATION STYLE: ${input.conversationStyle}` : '',
        input.language ? `LANGUAGE: ${input.language}` : '',
        history ? `RECENT CONTEXT:\n${history}` : '',
        `CUSTOMER'S MESSAGE TO REACT TO:\n${input.userMessage.slice(0, 500)}`,
        'Pick ONE emoji, or "none". Output ONLY the JSON object.',
    ]
        .filter(Boolean)
        .join('\n\n');
}

/**
 * Parse + validate the model's answer. Anything not on the allowlist becomes
 * null ("don't react") rather than being forwarded to Meta.
 */
function parseReactionResponse(text: string): EmojiReactionResult | null {
    if (!text) return null;

    try {
        let cleaned = text.trim();
        if (cleaned.startsWith('```')) {
            cleaned = cleaned.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
        }

        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (!jsonMatch) return null;

        const parsed = JSON.parse(jsonMatch[0]) as { emoji?: unknown; reason?: unknown };
        const emoji = typeof parsed.emoji === 'string' ? parsed.emoji.trim() : '';

        // "none" is the expected, healthy answer for most messages.
        if (!emoji || emoji.toLowerCase() === 'none') return null;

        if (!(ALLOWED_REACTION_EMOJIS as readonly string[]).includes(emoji)) {
            console.log(`[EmojiReaction] Rejected non-allowlisted emoji: ${JSON.stringify(emoji.slice(0, 20))}`);
            return null;
        }

        const reason = typeof parsed.reason === 'string' ? parsed.reason.slice(0, 80) : '';
        return { emoji, reason };
    } catch (err) {
        console.warn('[EmojiReaction] Parse failed:', err instanceof Error ? err.message : err);
        return null;
    }
}
