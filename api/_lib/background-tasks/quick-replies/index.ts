/**
 * AI-Powered Quick Reply Generator
 * Gemini primary, NVIDIA NIM fallback (Groq removed — model retired)
 * 
 * Generates dynamic quick reply buttons based on:
 * - AI response content
 * - Conversation context
 * - User language preference
 * 
 * API Reference: https://ai.google.dev/gemini-api/docs/thinking
 */

import { QUICK_REPLY_INSTRUCTION } from './prompt.js';
import type { QuickReply } from '../../services/supabase/types/messenger.js';
import type { PreferredLanguage } from '../../services/supabase/types/index.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';
import { generateNvidiaCompletion, isNvidiaAvailable, stripThinkTags } from '../../nvidia/index.js';

// ============================================
// CONFIG
// ============================================

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const GENERATION_CONFIG = {
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  maxOutputTokens: 256,
};

// ============================================
// TYPES
// ============================================

export interface QuickReplyGeneratorInput {
  aiResponse: string;
  userMessage: string;
  conversationHistory: Array<{ role: string; content: string }>;
  language: PreferredLanguage;
}

export interface GeneratedQuickReplies {
  buttons: QuickReply[];
  reason: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
  error?: { message?: string };
}

// ============================================
// MAIN GENERATOR
// ============================================

/**
 * Generate AI-powered quick reply buttons.
 * Gemini is PRIMARY; NVIDIA NIM is the fallback for rate limits / outages.
 * Returns null if generation fails (non-blocking — buttons are optional).
 */
export async function generateQuickReplies(
  input: QuickReplyGeneratorInput
): Promise<GeneratedQuickReplies | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    console.warn('[QuickReplyGen] No GEMINI_API_KEY, trying NVIDIA NIM fallback');
    return generateQuickRepliesNvidia(input);
  }

  try {
    const contextPrompt = buildContextPrompt(input);

    const requestBody = {
      system_instruction: {
        parts: [{ text: QUICK_REPLY_INSTRUCTION }]
      },
      contents: [
        {
          parts: [{ text: contextPrompt }]
        }
      ],
      generationConfig: {
        ...GENERATION_CONFIG,
        thinkingConfig: {
          thinkingLevel: 'minimal'
        }
      }
    };

    console.log(`[QuickReplyGen] Language: ${input.language}`);
    console.log(`[QuickReplyGen] Generating buttons for: "${input.aiResponse.slice(0, 50)}..."`);
    console.log(`[QuickReplyGen] Context prompt length: ${contextPrompt.length} chars`);

    const response = await fetch(`${API_URL}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });

    console.log(`[QuickReplyGen] Response status: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.warn(`[QuickReplyGen] API error ${response.status}:`, errorText.slice(0, 200));
      // 429 (rate limit) is exactly what the NIM fallback exists for.
      return generateQuickRepliesNvidia(input);
    }

    const data = await response.json() as GeminiResponse;

    if (data.error) {
      console.warn('[QuickReplyGen] API returned error:', data.error.message);
      return generateQuickRepliesNvidia(input);
    }

    const textParts = data.candidates?.[0]?.content?.parts?.filter(p => !p.thought && p.text);
    const rawText = textParts?.map(p => p.text).join('').trim() || '';

    console.log(`[QuickReplyGen] Raw response length: ${rawText.length} chars`);
    console.log(`[QuickReplyGen] Raw response: "${rawText.slice(0, 100)}..."`);

    const buttons = parseQuickReplyResponse(rawText);

    if (buttons.length === 0) {
      console.log('[QuickReplyGen] No valid buttons generated');
      return null;
    }

    console.log(`[QuickReplyGen] ✅ Generated ${buttons.length} buttons:`);
    buttons.forEach((b, i) => {
      console.log(`  [${i + 1}] "${b.title}" -> "${(b.payload || '').slice(0, 30)}..."`);
    });

    return {
      buttons,
      reason: 'AI-generated contextual buttons'
    };

  } catch (err) {
    console.warn('[QuickReplyGen] Generation failed:', err instanceof Error ? err.message : err);
    return generateQuickRepliesNvidia(input);
  }
}

/**
 * NVIDIA NIM fallback — only when Gemini is unavailable or rate-limited.
 * Reuses the same prompt + parser so button quality/shape is identical.
 */
async function generateQuickRepliesNvidia(
  input: QuickReplyGeneratorInput
): Promise<GeneratedQuickReplies | null> {
  if (!isNvidiaAvailable()) return null;

  const result = await generateNvidiaCompletion(
    [
      { role: 'system', content: QUICK_REPLY_INSTRUCTION },
      { role: 'user', content: buildContextPrompt(input) },
    ],
    // Leave maxTokens at the module default (2048). Measured 2026-07-21: at
    // 512 this task returned EMPTY (reasoning ate the whole budget); at 2048
    // it produced valid JSON in ~10s, hence the widened timeout too.
    { temperature: 0.7, timeoutMs: 30_000 },
  );

  if (!result.success) {
    console.warn('[QuickReplyGen/NIM] Fallback failed:', result.error);
    return null;
  }

  const buttons = parseQuickReplyResponse(stripThinkTags(result.text));
  if (buttons.length === 0) {
    console.log('[QuickReplyGen/NIM] No valid buttons generated');
    return null;
  }

  console.log(`[QuickReplyGen/NIM] ✅ Generated ${buttons.length} buttons`);
  return { buttons, reason: 'AI-generated contextual buttons (NIM fallback)' };
}

// ============================================
// HELPERS
// ============================================

function buildContextPrompt(input: QuickReplyGeneratorInput): string {
  const recentHistory = input.conversationHistory.slice(-4);
  const historyText = recentHistory
    .map(h => `${h.role === 'user' ? 'User' : 'Bot'}: ${h.content.slice(0, 100)}`)
    .join('\n');

  // Language-specific instructions
  const langInstructions: Record<string, string> = {
    'ar_DZ': 'Generate buttons in Algerian Darija Arabic (Darija, not Modern Standard Arabic)',
    'ar_SA': 'Generate buttons in Saudi Arabic',
    'fr_FR': 'Generate buttons in French',
    'en_US': 'Generate buttons in English'
  };

  return `LANGUAGE: ${input.language}
${langInstructions[input.language] || 'Generate buttons in the specified language'}

CONVERSATION CONTEXT:
${historyText || 'No previous messages'}

USER MESSAGE: ${input.userMessage.slice(0, 200)}

BOT RESPONSE: ${input.aiResponse.slice(0, 500)}

Generate 2-4 quick reply buttons for the user's next likely actions.
Output ONLY the JSON array, no explanation.`;
}

function parseQuickReplyResponse(text: string): QuickReply[] {
  try {
    let cleaned = text.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
    }

    const jsonMatch = cleaned.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.warn('[QuickReplyGen] No JSON array found in response');
      return [];
    }

    const parsed = JSON.parse(jsonMatch[0]);

    if (!Array.isArray(parsed)) {
      console.warn('[QuickReplyGen] Parsed result is not an array');
      return [];
    }

    const buttons: QuickReply[] = [];

    for (const item of parsed.slice(0, 4)) {
      if (typeof item.title === 'string' && typeof item.payload === 'string') {
        buttons.push({
          content_type: 'text',
          title: item.title.slice(0, 20),
          payload: item.payload.slice(0, 1000)
        });
      }
    }

    return buttons;

  } catch (err) {
    console.warn('[QuickReplyGen] JSON parse failed:', err instanceof Error ? err.message : err);
    return [];
  }
}
