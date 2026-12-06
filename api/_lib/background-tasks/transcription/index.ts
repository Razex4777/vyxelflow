/**
 * Audio Transcription Service
 * Uses Gemini 2.5 Flash for fast audio-to-text transcription
 */

import { TRANSCRIPTION_INSTRUCTION } from './prompt.js';
import type { MediaAttachment } from '../../services/media.js';
import { getGeminiApiKey } from '../../gemini/key-rotator.js';

// ============================================
// CONFIG
// ============================================

const MODEL = 'gemini-3.5-flash-lite';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const GENERATION_CONFIG = {
  temperature: 0.1,  // Low temp for accurate transcription
  topP: 0.8,
  topK: 20,
  maxOutputTokens: 1024,
};

// ============================================
// MAIN FUNCTION
// ============================================

/**
 * Transcribe audio from a MediaAttachment
 * Returns the transcribed text or null if failed
 */
export async function transcribeAudio(audio: MediaAttachment): Promise<string | null> {
  if (!audio.base64Data) {
    console.warn('[Transcription] No base64 data provided');
    return null;
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    console.warn('[Transcription] No GEMINI_API_KEY(S), skipping');
    return null;
  }

  try {
    console.log(`[Transcription] 🎤 Transcribing audio (${audio.mimeType})...`);

    const requestBody = {
      system_instruction: {
        parts: [{ text: TRANSCRIPTION_INSTRUCTION }]
      },
      contents: [
        {
          parts: [
            {
              inline_data: {
                mime_type: audio.mimeType,
                data: audio.base64Data
              }
            },
            {
              text: 'Transcribe this audio message.'
            }
          ]
        }
      ],
      generationConfig: GENERATION_CONFIG
    };

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(requestBody)
    });

    console.log(`[Transcription] Response status: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.warn(`[Transcription] API error ${response.status}:`, errorText.slice(0, 200));
      return null;
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    if (!text) {
      console.warn('[Transcription] Empty response from API');
      return null;
    }

    console.log(`[Transcription] ✅ Transcribed: "${text.slice(0, 50)}${text.length > 50 ? '...' : ''}"`);
    return text;

  } catch (err) {
    console.warn('[Transcription] Failed:', err instanceof Error ? err.message : err);
    return null;
  }
}
