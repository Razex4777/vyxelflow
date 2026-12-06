/**
 * Question / Buying-Inquiry Detector
 * ─────────────────────────────────────────────────────────────────────────
 * Powers the Comment Bridge `questions` trigger mode: fire only on comments
 * that are real questions / buying inquiries, skip compliments + noise.
 * Uses Gemini Flash-Lite for low latency on the comment hot-path.
 *
 * Mirrors the smart-keywords detector so both classifiers stay consistent.
 */

import { QUESTION_DETECTOR_INSTRUCTION } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export interface QuestionDetectionResult {
  is_question: boolean;
  confidence: number;
  reason: string;
}

/**
 * Returns whether a comment is a genuine question / buying inquiry.
 * Returns `null` on any failure so the caller can decide its own fallback
 * (the Bridge treats null as "don't fire" to avoid spamming on noise).
 */
export async function detectQuestion(message: string): Promise<QuestionDetectionResult | null> {
  if (!message || message.trim().length < 1) return null;

  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: QUESTION_DETECTOR_INSTRUCTION }] },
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
      console.error('[QuestionDetector] API Error:', err);
      return null;
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    try {
      return JSON.parse(text || '{}') as QuestionDetectionResult;
    } catch {
      console.warn('[QuestionDetector] Failed to parse JSON:', text);
      return null;
    }
  } catch (err) {
    console.error('[QuestionDetector] Execution Error:', err);
    return null;
  }
}
