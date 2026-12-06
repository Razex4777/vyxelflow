/**
 * Reply-Audience Gate
 * ─────────────────────────────────────────────────────────────────────────
 * An optional extra filter for the Comment Bridge: after the trigger mode
 * (keywords / questions / all) decides a comment is in scope, this runs the
 * merchant's free-text audience RULE against the comment and returns whether
 * the reply should actually fire. Lets an operator say, in plain language,
 * "only reply to serious buying questions, skip jokes & emoji-only comments".
 *
 * Uses Gemini Flash-Lite for low latency on the comment hot-path. Returns
 * `null` on any failure so the caller can fail-OPEN (a transient AI error must
 * not silently swallow a real customer) — the caller decides the fallback.
 *
 * Mirrors the question-detector so all comment classifiers stay consistent.
 */

import { AUDIENCE_GATE_INSTRUCTION } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export interface AudienceGateResult {
  should_reply: boolean;
  reason: string;
}

/**
 * Evaluate a single comment against the operator's plain-language audience rule.
 * Returns `null` on bad input or any API/parse failure (caller fails open).
 */
export async function evaluateReplyAudience(
  message: string,
  rule: string,
): Promise<AudienceGateResult | null> {
  if (!message || message.trim().length < 1) return null;
  if (!rule || rule.trim().length < 1) return null;

  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const systemInstruction = AUDIENCE_GATE_INSTRUCTION.replace('{rule}', rule.trim());

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents: [{ parts: [{ text: message }] }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 256,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('[AudienceGate] API Error:', err);
      return null;
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    try {
      return JSON.parse(text || '{}') as AudienceGateResult;
    } catch {
      console.warn('[AudienceGate] Failed to parse JSON:', text);
      return null;
    }
  } catch (err) {
    console.error('[AudienceGate] Execution Error:', err);
    return null;
  }
}
