/**
 * Reply-Thread Gate
 * ─────────────────────────────────────────────────────────────────────────
 * Comment Bridge's "AI decides" mode for nested replies: when a user replies
 * to ANOTHER USER's comment (not to the page), this classifier judges whether
 * the page joining the thread helps (a real question for the page) or hurts
 * (two people just talking to each other).
 *
 * Uses Gemini Flash-Lite for low latency on the comment hot-path. Returns
 * `null` on any failure — the caller decides the fallback (the Bridge fails
 * CLOSED here: wrongly crashing a user↔user exchange damages the brand more
 * than missing one borderline reply).
 *
 * Mirrors the audience-gate so all comment classifiers stay consistent.
 */

import { REPLY_THREAD_GATE_INSTRUCTION } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export interface ReplyThreadGateResult {
  should_reply: boolean;
  reason: string;
}

export interface ReplyThreadGateInput {
  /** The nested reply the user just wrote. */
  replyText: string;
  /** Text of the parent comment being replied to. */
  parentText: string;
  /** Display name of the parent comment's author (best-effort). */
  parentAuthorName?: string;
  /** Caption of the post the whole thread lives under (best-effort). */
  postCaption?: string;
}

/**
 * Judge whether the page should reply to a user→user comment reply.
 * Returns `null` on bad input or any API/parse failure (caller fails closed).
 */
export async function evaluateReplyThread(input: ReplyThreadGateInput): Promise<ReplyThreadGateResult | null> {
  if (!input.replyText || input.replyText.trim().length < 1) return null;

  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const parts = [
    input.postCaption ? `POST: "${input.postCaption.slice(0, 300)}"` : '',
    `PARENT COMMENT${input.parentAuthorName ? ` (by "${input.parentAuthorName}")` : ''}: "${(input.parentText || '(no text)').slice(0, 300)}"`,
    `REPLY: "${input.replyText.slice(0, 500)}"`,
  ].filter(Boolean).join('\n');

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: REPLY_THREAD_GATE_INSTRUCTION }] },
        contents: [{ parts: [{ text: parts }] }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 256,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('[ReplyThreadGate] API Error:', err);
      return null;
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    try {
      return JSON.parse(text || '{}') as ReplyThreadGateResult;
    } catch {
      console.warn('[ReplyThreadGate] Failed to parse JSON:', text);
      return null;
    }
  } catch (err) {
    console.error('[ReplyThreadGate] Execution Error:', err);
    return null;
  }
}
