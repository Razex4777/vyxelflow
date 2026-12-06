/**
 * Sentiment & Spam Analysis Service
 * Gemini primary, NVIDIA NIM fallback (Groq removed — model retired)
 * 
 * Enhanced to detect both:
 * - Sentiment: positive | neutral | negative
 * - Spam: repetitive symbols, excessive emojis, gibberish
 * 
 * API Reference: https://ai.google.dev/gemini-api/docs/text-generation
 */

import { SENTIMENT_SPAM_INSTRUCTION } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';
import { generateNvidiaCompletion, isNvidiaAvailable, stripThinkTags } from '../../nvidia/index.js';

// ============================================
// CONFIG
// ============================================

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const GENERATION_CONFIG = {
  temperature: 0.3, // Lower for more consistent JSON output
  topP: 0.8,
  topK: 20,
  maxOutputTokens: 256,
};

// ============================================
// TYPES
// ============================================

export type SentimentResult = 'positive' | 'neutral' | 'negative';

/** Full analysis result with spam and intent detection */
export interface MessageAnalysis {
  sentiment: SentimentResult;
  is_spam: boolean;
  confidence: number;
  intent?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string };
}

// ============================================
// MAIN FUNCTIONS
// ============================================

/**
 * Analyze message for both sentiment AND spam patterns
 * Gemini primary; NVIDIA NIM fallback on rate limit / outage
 * Returns structured result with independent flags
 */
export async function analyzeMessage(message: string): Promise<MessageAnalysis | null> {
  if (!message || message.trim().length < 2) {
    console.log('[Analysis] Message too short, returning neutral/not spam');
    return { sentiment: 'neutral', is_spam: false, confidence: 1.0 };
  }

  // Gemini is PRIMARY (~0.7s on this task). NIM is the fallback for when
  // Gemini rate-limits (15 RPM vs NIM's 40) — the reverse of the old order,
  // which put the now-dead Groq layer first and 404'd on every message.
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    console.warn('[Analysis] No GEMINI_API_KEY, trying NVIDIA NIM fallback');
    return analyzeMessageNvidia(message);
  }

  try {
    const requestBody = {
      system_instruction: {
        parts: [{ text: SENTIMENT_SPAM_INSTRUCTION }]
      },
      contents: [
        {
          parts: [{ text: message.slice(0, 500) }]
        }
      ],
      generationConfig: GENERATION_CONFIG
    };

    console.log(`[Analysis] Analyzing: "${message.slice(0, 50)}..."`);

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.warn(`[Analysis] API error ${response.status}:`, errorText.slice(0, 200));
      // 429 (rate limit) is exactly what the NIM fallback exists for.
      return analyzeMessageNvidia(message);
    }

    const data = await response.json() as GeminiResponse;

    if (data.error) {
      console.warn('[Analysis] API returned error:', data.error.message);
      return analyzeMessageNvidia(message);
    }

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    console.log(`[Analysis] Raw response: "${text}"`);

    // Parse JSON response
    try {
      const parsed = JSON.parse(text || '{}');
      const result: MessageAnalysis = {
        sentiment: ['positive', 'neutral', 'negative'].includes(parsed.sentiment)
          ? parsed.sentiment
          : 'neutral',
        is_spam: Boolean(parsed.is_spam),
        confidence: typeof parsed.confidence === 'number'
          ? Math.max(0, Math.min(1, parsed.confidence))
          : 0.5,
        intent: typeof parsed.intent === 'string' && parsed.intent.trim()
          ? parsed.intent.trim()
          : undefined,
      };
      console.log(`[Analysis] Result: sentiment=${result.sentiment}, is_spam=${result.is_spam}, confidence=${result.confidence}, intent=${result.intent || 'none'}`);
      return result;
    } catch (parseErr) {
      // Fallback: try to parse as simple sentiment word and check for spam keywords
      console.warn(`[Analysis] malformed JSON incident recorded:`, parseErr);

      const lowerText = (text || '').toLowerCase();
      const lowerMessage = (message || '').toLowerCase();
      const spamKeywords = ['spam', 'buy now', 'free', 'click here'];
      const textHasSpam = spamKeywords.some(keyword => lowerMessage.includes(keyword));

      const result: MessageAnalysis = {
        sentiment: 'neutral',
        is_spam: textHasSpam,
        confidence: 0.5,
        intent: textHasSpam ? 'Spam/Junk' : 'General/Greeting',
      };

      if (lowerText.includes('positive')) result.sentiment = 'positive';
      else if (lowerText.includes('negative')) result.sentiment = 'negative';

      return result;
    }

  } catch (err) {
    console.warn('[Analysis] Failed:', err instanceof Error ? err.message : err);
    return analyzeMessageNvidia(message);
  }
}

/**
 * NVIDIA NIM fallback — used only when Gemini is unavailable or rate-limited.
 * Returns null on any failure so the caller degrades gracefully (the webhook
 * treats a null analysis as "no sentiment", never as an error).
 */
async function analyzeMessageNvidia(message: string): Promise<MessageAnalysis | null> {
  if (!isNvidiaAvailable()) return null;

  const result = await generateNvidiaCompletion(
    [
      { role: 'system', content: SENTIMENT_SPAM_INSTRUCTION },
      { role: 'user', content: message.slice(0, 500) },
    ],
    // Leave maxTokens at the module default (2048). Measured 2026-07-21:
    // at 512 the reasoning model burned the entire budget on chain-of-thought
    // and returned EMPTY for 3 of 4 sample messages; at 2048 it was 4/4.
    { temperature: 0.3, timeoutMs: 30_000 },
  );

  if (!result.success) {
    console.warn('[Analysis/NIM] Fallback failed:', result.error);
    return null;
  }

  try {
    // Some open models wrap chain-of-thought in <think> tags before the JSON.
    const cleaned = stripThinkTags(result.text);
    const match = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : cleaned);
    const analysis: MessageAnalysis = {
      sentiment: ['positive', 'neutral', 'negative'].includes(parsed.sentiment)
        ? parsed.sentiment
        : 'neutral',
      is_spam: Boolean(parsed.is_spam),
      confidence: typeof parsed.confidence === 'number'
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.5,
      intent: typeof parsed.intent === 'string' && parsed.intent.trim()
        ? parsed.intent.trim()
        : undefined,
    };
    console.log(`[Analysis/NIM] ✅ sentiment=${analysis.sentiment}, is_spam=${analysis.is_spam}`);
    return analysis;
  } catch {
    console.warn('[Analysis/NIM] Malformed JSON from fallback');
    return null;
  }
}

/**
 * Legacy function: Analyze sentiment only (for backward compatibility)
 * Returns just the sentiment without spam detection
 */
export async function analyzeSentiment(message: string): Promise<SentimentResult | null> {
  const result = await analyzeMessage(message);
  return result?.sentiment || null;
}

/**
 * Batch analyze multiple messages
 * Returns map of message id -> full analysis
 */
export async function analyzeMessageBatch(
  messages: Array<{ id: string; text: string }>
): Promise<Map<string, MessageAnalysis>> {
  const results = new Map<string, MessageAnalysis>();

  const BATCH_SIZE = 5;
  for (let i = 0; i < messages.length; i += BATCH_SIZE) {
    const batch = messages.slice(i, i + BATCH_SIZE);
    const promises = batch.map(async (msg) => {
      const analysis = await analyzeMessage(msg.text);
      if (analysis) {
        results.set(msg.id, analysis);
      }
    });
    await Promise.allSettled(promises);
  }

  return results;
}

// Legacy batch function for backward compatibility
export async function analyzeSentimentBatch(
  messages: Array<{ id: string; text: string }>
): Promise<Map<string, SentimentResult>> {
  const results = new Map<string, SentimentResult>();
  const fullResults = await analyzeMessageBatch(messages);
  for (const [id, analysis] of Array.from(fullResults)) {
    results.set(id, analysis.sentiment);
  }
  return results;
}
