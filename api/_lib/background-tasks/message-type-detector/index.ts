/**
 * Message Type Detector Service
 * Gemini primary, NVIDIA NIM fallback (Groq removed — model retired)
 * 
 * Analyzes AI response content and context to decide delivery format
 * 
 * API Reference: https://ai.google.dev/gemini-api/docs/text-generation
 */

import { MESSAGE_TYPE_DETECTOR_INSTRUCTION } from './prompt.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';
import { generateNvidiaCompletion, isNvidiaAvailable, stripThinkTags } from '../../nvidia/index.js';

// ============================================
// CONFIG
// ============================================

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const GENERATION_CONFIG = {
  temperature: 0.3,  // Low temp for consistent classification
  topP: 0.8,
  topK: 20,
  maxOutputTokens: 16,  // Only need one word
};

// ============================================
// TYPES
// ============================================

export type MessageType = 'text' | 'voice';

export interface MessageTypeDetectorInput {
  aiResponse: string;
  userMessage: string;
  userSentVoice: boolean;
  userLanguage?: string;
  conversationHistory?: Array<{ role: string; content: string }>;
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
// MAIN FUNCTION
// ============================================

/**
 * Detect whether AI response should be delivered as text or voice
 * Gemini primary; NVIDIA NIM fallback on rate limit / outage
 * Returns 'text' as default if detection fails
 */
export async function detectMessageType(
  input: MessageTypeDetectorInput
): Promise<MessageType> {
  // ⚠️ HIGHEST PRIORITY: Check if user explicitly requested voice/text
  const explicitRequest = detectExplicitUserRequest(input.userMessage);
  if (explicitRequest) {
    console.log(`[MessageTypeDetector] 🎯 User explicitly requested: ${explicitRequest}`);
    return explicitRequest;
  }

  // Quick heuristics before AI call (optimization)
  const responseLength = input.aiResponse.length;

  // Very short responses → voice (only for truly short, non-structured)
  if (responseLength < 80 && !containsStructuredData(input.aiResponse)) {
    console.log(`[MessageTypeDetector] Short response (${responseLength} chars), using voice`);
    return 'voice';
  }

  // Very long responses → text (raised threshold to give voice more room)
  if (responseLength > 600) {
    console.log(`[MessageTypeDetector] Long response (${responseLength} chars), using text`);
    return 'text';
  }

  // Contains structured data → text (only clear-cut cases)
  if (containsStructuredData(input.aiResponse)) {
    console.log('[MessageTypeDetector] Structured data detected, using text');
    return 'text';
  }

  // User sent voice → reciprocate with voice
  if (input.userSentVoice && responseLength < 300) {
    console.log('[MessageTypeDetector] User sent voice, reciprocating');
    return 'voice';
  }

  // Gemini is PRIMARY; NIM is the fallback for rate limits / outages.
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    console.warn('[MessageTypeDetector] No GEMINI_API_KEY, trying NVIDIA NIM fallback');
    return detectMessageTypeNvidia(input);
  }

  try {
    const contextPrompt = buildContextPrompt(input);

    const requestBody = {
      system_instruction: {
        parts: [{ text: MESSAGE_TYPE_DETECTOR_INSTRUCTION }]
      },
      contents: [
        {
          parts: [{ text: contextPrompt }]
        }
      ],
      generationConfig: GENERATION_CONFIG
    };

    console.log(`[MessageTypeDetector] Analyzing response (${responseLength} chars)...`);

    // Create AbortController with 10s timeout to prevent hanging
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    let response: Response;
    try {
      response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      console.warn(`[MessageTypeDetector] API error ${response.status}, trying NIM fallback`);
      return detectMessageTypeNvidia(input);
    }

    const data = await response.json() as GeminiResponse;

    if (data.error) {
      console.warn('[MessageTypeDetector] API returned error:', data.error.message);
      return detectMessageTypeNvidia(input);
    }

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.toLowerCase().trim();
    console.log(`[MessageTypeDetector] Raw response: "${text}"`);

    if (text?.includes('voice')) {
      console.log('[MessageTypeDetector] ✅ Detected: voice');
      return 'voice';
    }

    console.log('[MessageTypeDetector] ✅ Detected: text');
    return 'text';

  } catch (err) {
    // Handle abort/timeout specifically
    if (err instanceof Error && err.name === 'AbortError') {
      console.warn('[MessageTypeDetector] Request timed out after 10s, defaulting to text');
      return 'text';
    }
    console.warn('[MessageTypeDetector] Detection failed:', err instanceof Error ? err.message : err);
    return detectMessageTypeNvidia(input);
  }
}

/**
 * NVIDIA NIM fallback — only when Gemini is unavailable or rate-limited.
 * Defaults to 'text' on any failure: text always renders, voice may not.
 */
async function detectMessageTypeNvidia(
  input: MessageTypeDetectorInput
): Promise<MessageType> {
  if (!isNvidiaAvailable()) return 'text';

  const result = await generateNvidiaCompletion(
    [
      { role: 'system', content: MESSAGE_TYPE_DETECTOR_INSTRUCTION },
      { role: 'user', content: buildContextPrompt(input) },
    ],
    { temperature: 0.3, maxTokens: 256 },
  );

  if (!result.success) {
    console.warn('[MessageTypeDetector/NIM] Fallback failed:', result.error, '— defaulting to text');
    return 'text';
  }

  const decision = stripThinkTags(result.text).toLowerCase().includes('voice') ? 'voice' : 'text';
  console.log(`[MessageTypeDetector/NIM] ✅ Detected: ${decision}`);
  return decision;
}

// ============================================
// HELPERS
// ============================================

function buildContextPrompt(input: MessageTypeDetectorInput): string {
  return `AI RESPONSE TO ANALYZE:
"${input.aiResponse.slice(0, 500)}"

CONTEXT:
- User message: "${input.userMessage.slice(0, 200)}"
- User language: ${input.userLanguage || 'auto'}
- User sent voice message: ${input.userSentVoice ? 'yes' : 'no'}
- Response length: ${input.aiResponse.length} characters

Should this response be delivered as TEXT or VOICE?`;
}

/**
 * Quick check for structured data that should be text
 */
function containsStructuredData(text: string): boolean {
  // Check for common patterns that indicate structured data
  // NOTE: Be conservative — Arabic conversational text often has colons and numbers
  // Only flag truly unambiguous structured patterns
  const patterns = [
    /https?:\/\//,                   // URLs
    /[#@]\d+/,                       // Order numbers, IDs
    /\d+\s*(دج|DA|€|\$|DZD)/i,      // Prices with currency
    /\n\s*[-•*]\s/,                  // Bullet lists
    /\d+\.\s+\S/,                    // Numbered lists (1. item)
    /\+\d{3}/,                       // Phone numbers
  ];

  return patterns.some(pattern => pattern.test(text));
}

/**
 * Detect if user explicitly requested voice or text format
 * Returns 'voice', 'text', or null if no explicit request
 */
function detectExplicitUserRequest(userMessage: string): MessageType | null {
  const msg = userMessage.toLowerCase();

  // Voice request keywords (Arabic + French + English)
  const voiceKeywords = [
    'vocal', 'voice', 'audio', 'صوت', 'فوكال', 'بالصوت', 'جاوبني بالصوت',
    'بعتلي صوت', 'بعتلي vocal', 'send voice', 'reply with voice', 'بالفوكال',
    'رد بالصوت', 'جاوب بالصوت', 'كلمني', 'هدر معايا', 'بعث vocal',
    'envoie vocal', 'réponds en vocal', 'message vocal', 'b3tli vocal', 'hder', 'sawt'
  ];

  // Text request keywords
  const textKeywords = [
    'text', 'كتابة', 'اكتبلي', 'بالكتابة', 'send text', 'reply with text',
    'جاوبني بالكتابة', 'رد بالكتابة', 'اكتب', 'بالنص', 'message écrit',
    'ktiba', 'msg', 'only messages', 'just text', 'messagess', 'ktb', 'write it',
    'send message', 'text message', 'send text message'
  ];

  // Check voice keywords first (more common request)
  for (const keyword of voiceKeywords) {
    if (msg.includes(keyword)) {
      return 'voice';
    }
  }

  // Check text keywords
  for (const keyword of textKeywords) {
    if (msg.includes(keyword)) {
      return 'text';
    }
  }

  return null;
}
