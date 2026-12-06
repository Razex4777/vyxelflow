/**
 * Voice Transcription Service
 * 
 * Handles audio transcription via Gemini proxy when sending voice messages
 * to non-multimodal models (e.g. DeepSeek) that cannot process audio natively.
 * 
 * Architecture:
 *   - Gemini models: Audio is sent as inlineData (native audio understanding)
 *   - DeepSeek models: Audio → Gemini transcription → text sent to DeepSeek
 * 
 * The transcription uses a lightweight Gemini call through the existing
 * /api/dashboard_agent/generate proxy (non-streaming, fast).
 */

import { supabase } from '../../../../supabase';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface VoiceMessageMetadata {
  transcription?: string;
  duration?: number;
}

// ═══════════════════════════════════════════════════════════════
// TRANSCRIPTION VIA GEMINI
// ═══════════════════════════════════════════════════════════════

/** Model used for fast transcription (lightweight, cheap) */
const TRANSCRIPTION_MODEL = 'gemini-3.5-flash-lite';

/**
 * Transcribe audio using Gemini's native audio understanding.
 * Used as a pre-flight step when sending voice messages to DeepSeek.
 * 
 * @param audioBase64 - Base64-encoded audio data
 * @param mimeType    - Audio MIME type (e.g. 'audio/webm', 'audio/ogg')
 * @returns Transcription text, or null if transcription fails
 */
export async function transcribeVoiceMessage(
  audioBase64: string,
  mimeType: string
): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      console.error('[Transcription] No auth session available');
      return null;
    }

    console.log(`[Transcription] 🎙️ Transcribing audio (${mimeType}, ${Math.round(audioBase64.length / 1024)}KB)...`);
    const t0 = performance.now();

    const response = await fetch('/api/dashboard_agent/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        mode: 'nonstream',
        model: TRANSCRIPTION_MODEL,
        systemInstruction: 'You are a transcription assistant. Transcribe the audio exactly as spoken. Output ONLY the transcription text — no explanations, no formatting, no quotes. If the audio is in a non-English language, transcribe in that language.',
        history: [],
        currentParts: [
          { inlineData: { mimeType, data: audioBase64 } },
          { text: 'Transcribe this audio message exactly as spoken.' },
        ],
        config: {
          temperature: 0,
          maxOutputTokens: 1024,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error(`[Transcription] Proxy error ${response.status}: ${errText.slice(0, 200)}`);
      return null;
    }

    const result = await response.json();
    const transcription = (result.text || '').trim();
    const elapsed = (performance.now() - t0).toFixed(0);

    if (transcription) {
      console.log(`[Transcription] ✅ Transcribed in ${elapsed}ms: "${transcription.slice(0, 80)}${transcription.length > 80 ? '…' : ''}"`);
      return transcription;
    }

    console.warn('[Transcription] ⚠️ Empty transcription result');
    return null;
  } catch (err) {
    console.error('[Transcription] Failed:', err);
    return null;
  }
}

/**
 * Check if a model supports native audio input.
 * Currently only Gemini models can process audio directly.
 */
export function supportsNativeAudio(modelId: string): boolean {
  return modelId.toLowerCase().startsWith('gemini');
}
