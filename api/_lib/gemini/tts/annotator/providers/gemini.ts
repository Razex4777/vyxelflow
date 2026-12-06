/**
 * Annotator Provider — Gemini Flash Lite (direct API)
 *
 * FALLBACK annotation provider — steps in when Kimi fails, times out,
 * or its output is rejected by the validator.
 */

import { getGeminiApiKey } from '../../../key-rotator.js';

const GEMINI_ANNOTATOR_MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_ANNOTATOR_MODEL}:generateContent`;
const GEMINI_TIMEOUT_MS = 8_000;

const GENERATION_CONFIG = {
  temperature: 0.4,       // Slightly creative for natural tag placement
  topP: 0.85,
  topK: 30,
  maxOutputTokens: 2048,
  responseMimeType: 'text/plain',
};

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

/**
 * Run annotation through Gemini flash-lite.
 * Returns the raw annotated text, or null on any failure — caller falls back to raw text.
 */
export async function annotateWithGemini(systemInstruction: string, userPrompt: string): Promise<string | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    console.warn('[Annotator:Gemini] No API key, skipping');
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: GENERATION_CONFIG,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn(`[Annotator:Gemini] API error ${response.status}`);
      return null;
    }

    const data = await response.json() as GeminiResponse;
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    if (!content) {
      console.warn('[Annotator:Gemini] Empty completion');
      return null;
    }

    return content;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      console.warn(`[Annotator:Gemini] Timed out after ${GEMINI_TIMEOUT_MS}ms`);
    } else {
      console.warn('[Annotator:Gemini] Error:', err instanceof Error ? err.message : err);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
