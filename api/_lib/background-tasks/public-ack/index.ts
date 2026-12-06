/**
 * AI Public Acknowledgment Writer (Gemini Flash Lite)
 * ─────────────────────────────────────────────────────────────────────────
 * Writes the short PUBLIC comment the Bridge posts under a customer's comment
 * in DM mode — the "we've replied in your inbox 📩" nudge that also boosts the
 * post's reach.
 *
 * Deliberately NOT the main agentic path: no tools, no DM history, no post
 * media. This is a one-line acknowledgment, so it gets a small, fast, tool-free
 * call. Feeding it conversation history would risk leaking private details
 * into a public comment for no benefit.
 *
 * Non-blocking by contract: every failure path returns null, and the caller
 * falls back to the operator's fixed template. The acknowledgment never goes
 * silent just because generation failed.
 */

import { PUBLIC_ACK_INSTRUCTION } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

// ============================================
// CONFIG
// ============================================

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const GENERATION_CONFIG = {
    // Measured 2026-07-21: at 0.8 this model drifted into Franco-Arabe
    // ("Checki l'ibox taâk") and answered French comments in English. 0.5 keeps
    // enough variation that repeated acks don't read identically, without the
    // code-switching. Language itself is pinned in code (see resolveAckLanguage)
    // rather than left to the model to infer.
    temperature: 0.5,
    topP: 0.9,
    // Generous for a 12-word reply: Arabic script costs several tokens per word,
    // and a truncated public comment would be worse than none.
    maxOutputTokens: 128,
};

/** Hard cap — the customer is waiting on the DM behind this. */
const TIMEOUT_MS = 6000;

/** Public comments must stay short; anything longer is a generation failure. */
const MAX_ACK_LENGTH = 200;

// ============================================
// TYPES
// ============================================

export interface PublicAckInput {
    /** The customer's public comment we're acknowledging. */
    commentText: string;
    /** Commenter's display name, when Meta gave us one. */
    commenterName?: string | null;
    /** The post's caption — grounds the ack in what was actually posted. */
    postCaption?: string | null;
    /** Brand persona — chatbot_settings.system_prompt_custom when enabled. */
    personaPrompt?: string | null;
    /** chatbot_settings.conversation_style (e.g. 'luxury', 'playful'). */
    conversationStyle?: string | null;
    /** chatbot_settings.preferred_language. */
    language?: string | null;
    /** The operator's fixed template — shown to the AI as a tone reference. */
    templateExample?: string | null;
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
 * Write the public acknowledgment comment.
 * @returns the comment text, or null when generation fails or the result
 *          fails validation — the caller then posts the fixed template.
 */
export async function generatePublicAck(input: PublicAckInput): Promise<string | null> {
    const comment = (input.commentText || '').trim();
    if (!comment) return null;

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
        console.warn('[PublicAck] No Gemini API key, falling back to template');
        return null;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
        const response = await fetch(`${API_URL}?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                system_instruction: { parts: [{ text: PUBLIC_ACK_INSTRUCTION }] },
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
            console.warn(`[PublicAck] API error ${response.status}: ${errorText.slice(0, 150)}`);
            return null;
        }

        const data = await response.json() as GeminiResponse;
        if (data.error) {
            console.warn('[PublicAck] API returned error:', data.error.message);
            return null;
        }

        const rawText = data.candidates?.[0]?.content?.parts
            ?.filter(p => !p.thought && p.text)
            .map(p => p.text)
            .join('')
            .trim() || '';

        return sanitizeAck(rawText);
    } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
            console.warn(`[PublicAck] Timed out after ${TIMEOUT_MS}ms — using template`);
        } else {
            console.warn('[PublicAck] Failed:', err instanceof Error ? err.message : err);
        }
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
}

// ============================================
// HELPERS
// ============================================

/** Page-language code → the explicit instruction we hand the model. */
const LANGUAGE_DIRECTIVES: Record<string, string> = {
    ar_DZ: 'Algerian Darija, written in ARABIC SCRIPT only (no Latin letters)',
    ar_SA: 'Arabic, written in ARABIC SCRIPT only',
    fr_FR: 'French only (no English words)',
    en_US: 'English only',
};

/**
 * Decide the reply language IN CODE rather than letting the model infer it.
 *
 * Script detection is unambiguous and free, and the model proved unreliable at
 * this: asked to "match the customer's language" it answered French comments in
 * English and produced Franco-Arabe. Latin-vs-Arabic script is the signal that
 * actually matters here, since Darija is the mixed case.
 *
 * Falls back to the page default when the comment carries no letters at all
 * (emoji-only, "?", a bare mention) — the common low-signal case.
 */
function resolveAckLanguage(commentText: string, pageLanguage?: string | null): string {
    const hasArabic = /[؀-ۿ]/.test(commentText);
    const hasLatin = /[a-zA-Z]/.test(commentText);

    if (hasArabic && !hasLatin) return LANGUAGE_DIRECTIVES.ar_DZ;

    if (hasLatin && !hasArabic) {
        // Distinguish French from English on cheap, high-signal markers:
        // accented characters and a handful of unambiguous function words.
        const lower = commentText.toLowerCase();
        const frenchHint =
            /[àâçéèêëîïôûùüœ]/.test(lower) ||
            /\b(le|la|les|un|une|des|est|vous|votre|combien|prix|bonjour|salut|merci|svp|s'il|pour|avec|c'est|je|j'ai)\b/.test(lower);
        return frenchHint ? LANGUAGE_DIRECTIVES.fr_FR : LANGUAGE_DIRECTIVES.en_US;
    }

    // Mixed scripts, or none at all → trust the page's configured language.
    return LANGUAGE_DIRECTIVES[pageLanguage || ''] || LANGUAGE_DIRECTIVES.ar_DZ;
}

function buildContextPrompt(input: PublicAckInput): string {
    const persona = (input.personaPrompt || '').trim();
    const caption = (input.postCaption || '').replace(/\s+/g, ' ').trim();

    return [
        persona
            ? `BRAND PERSONA (match this voice):\n${persona.slice(0, 600)}`
            : 'BRAND PERSONA: not specified — stay warm but neutral.',
        input.conversationStyle ? `CONVERSATION STYLE: ${input.conversationStyle}` : '',
        `WRITE YOUR REPLY IN: ${resolveAckLanguage(input.commentText, input.language)}`,
        caption ? `THE POST THEY COMMENTED ON:\n"${caption.slice(0, 300)}"` : '',
        input.commenterName ? `COMMENTER'S NAME: ${input.commenterName}` : '',
        input.templateExample?.trim()
            ? `THE BUSINESS'S USUAL WORDING (match this tone, do NOT copy it verbatim):\n"${input.templateExample.trim().slice(0, 200)}"`
            : '',
        `THEIR PUBLIC COMMENT:\n"${input.commentText.slice(0, 500)}"`,
        'Write the public acknowledgment now. Remember: do NOT answer their question — the answer goes to their inbox. Output ONLY the comment text.',
    ]
        .filter(Boolean)
        .join('\n\n');
}

/**
 * Strip the wrappers models habitually add, then enforce the length ceiling.
 * A too-long result means the model ignored the brief (likely answering the
 * question publicly), so it is rejected outright rather than truncated —
 * truncation could cut mid-sentence or leave a half-disclosed detail public.
 */
function sanitizeAck(text: string): string | null {
    if (!text) return null;

    let cleaned = text.trim();

    // Models like to fence or quote a single-line answer.
    if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '').trim();
    }
    if (
        (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
        (cleaned.startsWith('«') && cleaned.endsWith('»'))
    ) {
        cleaned = cleaned.slice(1, -1).trim();
    }

    // Collapse any newlines — a public ack is one line by definition.
    cleaned = cleaned.replace(/\s*\n+\s*/g, ' ').trim();

    if (!cleaned) return null;

    if (cleaned.length > MAX_ACK_LENGTH) {
        console.warn(`[PublicAck] Rejected over-long ack (${cleaned.length} chars) — using template`);
        return null;
    }

    // Franco-Arabe guard. The model occasionally splices Latin letters into an
    // Arabic sentence ("عytك فالرسائل") — unprofessional under a public post,
    // and cheap to catch here. Emoji, digits and punctuation are script-neutral
    // and stay allowed; only real Latin letters mixed with Arabic are rejected.
    if (/[؀-ۿ]/.test(cleaned) && /[a-zA-Z]/.test(cleaned)) {
        console.warn('[PublicAck] Rejected mixed-script ack — using template');
        return null;
    }

    return cleaned;
}
