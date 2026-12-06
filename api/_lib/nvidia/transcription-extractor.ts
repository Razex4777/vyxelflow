/**
 * Transcription Extractor — NVIDIA NIM
 * ─────────────────────────────────────────────────────────────────────────
 * Parses Gemini Live API's internal "thinking" text into the clean user and
 * assistant messages behind it.
 *
 * Moved here from the deleted `groq/` module (Groq's only model had been
 * retired, so every call 404'd). Behaviour and return shape are unchanged.
 */

import { generateNvidiaCompletion, stripThinkTags, isNvidiaAvailable } from './index.js';

export interface ExtractedTranscription {
    userMessage: string;
    assistantMessage: string;
}

const SYSTEM_PROMPT = `You are a transcription extractor. Your job is to analyze Gemini Live API's internal thinking text and extract the actual user message and assistant response.

The thinking text contains the AI's reasoning process about what the user said and how to respond. Extract:
1. What the user actually said (their voice input)
2. What the assistant is planning to say back (the response)

Return ONLY a JSON object with this exact structure:
{
  "userMessage": "the actual user's spoken message",
  "assistantMessage": "the assistant's planned response"
}

If you cannot determine either message, use empty string "".
Output ONLY the JSON, no explanation.`;

/**
 * Extract user/assistant messages from Live API thinking text.
 * Returns null on any failure — callers treat that as "no transcription".
 */
export async function extractTranscriptionFromThinking(
    thinkingText: string,
): Promise<ExtractedTranscription | null> {
    if (!thinkingText || thinkingText.trim().length < 10) {
        console.warn('[TranscriptionExtractor] Thinking text too short');
        return null;
    }
    if (!isNvidiaAvailable()) {
        console.warn('[TranscriptionExtractor] NVIDIA gateway not configured, skipping');
        return null;
    }

    const result = await generateNvidiaCompletion(
        [
            { role: 'system', content: SYSTEM_PROMPT },
            {
                role: 'user',
                content: `Extract the user message and assistant response from this thinking text:\n\n${thinkingText.slice(0, 2000)}`,
            },
        ],
        { temperature: 0.3, maxTokens: 1024 },
    );

    if (!result.success) {
        console.warn('[TranscriptionExtractor] Failed:', result.error);
        return null;
    }

    try {
        let cleaned = stripThinkTags(result.text);
        if (cleaned.startsWith('```')) {
            cleaned = cleaned.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
        }
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.warn('[TranscriptionExtractor] No JSON object in response');
            return null;
        }
        const parsed = JSON.parse(jsonMatch[0]) as Partial<ExtractedTranscription>;
        return {
            userMessage: typeof parsed.userMessage === 'string' ? parsed.userMessage : '',
            assistantMessage: typeof parsed.assistantMessage === 'string' ? parsed.assistantMessage : '',
        };
    } catch (err) {
        console.warn('[TranscriptionExtractor] Parse failed:', err instanceof Error ? err.message : err);
        return null;
    }
}
