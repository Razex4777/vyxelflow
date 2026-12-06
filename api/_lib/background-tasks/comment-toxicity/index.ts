/**
 * Comment Toxicity Classifier
 * Uses Gemini 2.5 Flash Lite for fast, cheap, high-accuracy classification
 * of public comments. Powers the AI Filter inside the Comment Moderation
 * Protocol.
 *
 * Two operating modes that compose together:
 *   1. Fixed checks   — 5 pre-built axes (profanity, hate, spam_promo, harassment, scam)
 *   2. Custom rules   — operator-written natural-language policy (e.g. "anyone
 *                       trying to trick people, talking down on the brand, or
 *                       posting negative reviews on every post")
 */

import { COMMENT_TOXICITY_INSTRUCTION, formatCustomRulesBlock } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export type ToxicityCategory =
    | 'profanity'
    | 'hate_speech'
    | 'spam_promo'
    | 'harassment'
    | 'scam'
    | 'custom'   // matched the operator's custom_rules block
    | 'clean';

export interface ToxicityCheckFlags {
    check_profanity: boolean;
    check_hate_speech: boolean;
    check_spam_promo: boolean;
    check_harassment: boolean;
    check_scam: boolean;
    /** Operator-written natural-language rules. Empty string = disabled. */
    custom_rules?: string;
}

export interface ToxicityResult {
    is_toxic: boolean;
    confidence: number;
    category: ToxicityCategory;
    reason: string;
}

/**
 * Classify a public comment for toxicity along the enabled axes.
 * Returns null on hard failure (network, no key, parse error) so callers
 * can fall back to non-AI rules safely.
 */
export async function classifyCommentToxicity(
    comment: string,
    checks: ToxicityCheckFlags
): Promise<ToxicityResult | null> {
    if (!comment || comment.trim().length < 1) return null;

    const customRules = (checks.custom_rules ?? '').trim();
    const fixedFlags = {
        check_profanity: !!checks.check_profanity,
        check_hate_speech: !!checks.check_hate_speech,
        check_spam_promo: !!checks.check_spam_promo,
        check_harassment: !!checks.check_harassment,
        check_scam: !!checks.check_scam,
    };

    // Short-circuit: nothing to check.
    const anyFixed = Object.values(fixedFlags).some(Boolean);
    if (!anyFixed && customRules.length === 0) return null;

    const apiKey = getGeminiApiKey();
    if (!apiKey) return null;

    const filledInstruction = COMMENT_TOXICITY_INSTRUCTION
        .replace('{check_profanity}', String(fixedFlags.check_profanity))
        .replace('{check_hate_speech}', String(fixedFlags.check_hate_speech))
        .replace('{check_spam_promo}', String(fixedFlags.check_spam_promo))
        .replace('{check_harassment}', String(fixedFlags.check_harassment))
        .replace('{check_scam}', String(fixedFlags.check_scam))
        .replace('{custom_rules_block}', formatCustomRulesBlock(customRules));

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
                system_instruction: { parts: [{ text: filledInstruction }] },
                contents: [{ parts: [{ text: comment }] }],
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 256,
                    responseMimeType: 'application/json',
                },
            }),
        });

        if (!response.ok) {
            const err = await response.text();
            console.error('[CommentToxicity] API error:', err);
            return null;
        }

        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!text) return null;

        const parsed = JSON.parse(text) as ToxicityResult;

        return {
            is_toxic: !!parsed.is_toxic,
            confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
            category: (parsed.category ?? 'clean') as ToxicityCategory,
            reason: parsed.reason ?? '',
        };
    } catch (err) {
        console.error('[CommentToxicity] Execution error:', err);
        return null;
    }
}
