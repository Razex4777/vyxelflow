/**
 * Smart Keywords Detection Service
 * Uses Gemini 2.5 Flash Lite for high-accuracy semantic keyword matching
 */

import { SMART_KEYWORDS_INSTRUCTION } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export interface SmartKeywordResult {
  has_match: boolean;
  confidence: number;
  matched_topic: string;
  reason: string;
}

/**
 * Detects if a comment matches the provided keywords semantically
 */
export async function detectSmartKeywords(message: string, keywords: string[]): Promise<SmartKeywordResult | null> {
  if (!message || message.trim().length < 1) return null;
  if (!keywords || keywords.length < 5) {
    console.warn('[SmartKeywords] Minimum 5 keywords required for AI mode');
    return null;
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  try {
    const formattedInstruction = SMART_KEYWORDS_INSTRUCTION.replace('{keywords}', keywords.join(', '));

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: formattedInstruction }] },
        contents: [{ parts: [{ text: message }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 256,
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('[SmartKeywords] API Error:', err);
      return null;
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    try {
      return JSON.parse(text || '{}') as SmartKeywordResult;
    } catch {
      console.warn('[SmartKeywords] Failed to parse JSON:', text);
      return null;
    }
  } catch (err) {
    console.error('[SmartKeywords] Execution Error:', err);
    return null;
  }
}
