/**
 * Text-to-Speech (TTS) Service
 * Uses Gemini 3.1 Flash TTS for voice message generation
 * Supports Audio Profiles, Scene descriptions, and Audio Tags.
 * 
 * Generates audio from AI responses for Facebook Messenger voice notes
 * 
 * API Reference: https://ai.google.dev/gemini-api/docs/speech-generation
 * 
 * IMPORTANT: Gemini 3.1 Flash TTS uses the Interactions API (/v1beta/interactions),
 * NOT the generateContent endpoint. The Interactions API has a prompt classifier
 * that properly parses the structured # AUDIO PROFILE / ## THE SCENE / 
 * ### DIRECTOR'S NOTES format. The generateContent endpoint is the legacy 2.5 API
 * and does NOT properly apply Scene/Director/Context instructions.
 */

import { getVoiceForLanguage, type VoiceName } from './voices.js';
import type { PreferredLanguage, ConversationStyle } from '../../services/supabase/types/index.js';
import type { AudioProfileConfig } from './speech-annotator.js';

import { GEMINI_TTS_MODEL } from '../config.js';
import { getGeminiApiKey } from '../key-rotator.js';

// ============================================
// CONFIG
// ============================================

const MODEL = GEMINI_TTS_MODEL;

// Gemini 3.1 TTS uses the Interactions API (recommended by Google docs)
const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

// Fallback: legacy generateContent endpoint (Gemini 2.5 style)
const GC_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

// Audio output format: 24kHz, 16-bit PCM, mono
const AUDIO_SAMPLE_RATE = 24000;
const AUDIO_CHANNELS = 1;
const AUDIO_SAMPLE_WIDTH = 2; // 16-bit = 2 bytes

// Timeout for external TTS API calls (prevents hanging until platform limit)
const TTS_TIMEOUT_MS = 30_000;

// ============================================
// TYPES
// ============================================

export interface TTSInput {
  /** Text to speak — may contain [audio_tags] from the Speech Annotator */
  text: string;
  language: PreferredLanguage;
  style: ConversationStyle;
  voiceOverride?: VoiceName;  // Optional: override auto-selected voice
  customSystemInstruction?: string | null;
  /** Structured audio profile for Gemini 3.1 TTS prompt */
  audioProfile?: AudioProfileConfig | null;
}

export interface TTSResult {
  success: boolean;
  audioBase64?: string;       // Base64-encoded audio data
  mimeType?: string;          // Audio MIME type
  error?: string;
}

/**
 * Response shape from the Interactions API.
 * Audio can appear in either `output_audio.data` (docs format) or
 * `steps[0].content[0].data` (actual observed response format).
 */
interface InteractionsResponse {
  output_audio?: {
    data?: string;
    mime_type?: string;
  };
  steps?: Array<{
    content?: Array<{
      data?: string;
      mime_type?: string;
    }>;
  }>;
  error?: { message?: string };
}

/** Legacy generateContent response shape (fallback). */
interface GeminiTTSResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        inlineData?: {
          mimeType?: string;
          data?: string;  // Base64 audio
        };
      }>;
    };
    finishReason?: string;
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  error?: { message?: string };
}

// ============================================
// STYLE PROMPTS
// ============================================

/**
 * Style-specific TTS prompts for natural delivery
 * These guide the TTS model on HOW to speak
 */
const STYLE_PROMPTS: Record<ConversationStyle, string> = {
  friendly: 'Speak warmly and cheerfully, with a smile in your voice. Be welcoming and approachable.',
  professional: 'Speak clearly and confidently. Maintain a professional but not cold tone.',
  casual: 'Speak naturally and relaxed, like talking to a friend. Keep it light and easy.',
  formal: 'Speak with respect and dignity. Use a measured, polished delivery.',
};

/**
 * Language-specific delivery guidance
 */
const LANGUAGE_PROMPTS: Record<PreferredLanguage, string> = {
  ar_DZ: 'Speak in Algerian Arabic (Darija). Use natural Algerian intonation and rhythm.',
  ar_SA: 'Speak in Modern Standard Arabic with Gulf accent. Be respectful and clear.',
  fr_FR: 'Speak in French with natural French intonation. Be elegant and clear.',
  en_US: 'Speak in American English with natural intonation.',
  auto: 'Speak in the detected language of the text. Use natural intonation.'
};

// ============================================
// MAIN FUNCTION
// ============================================

/**
 * Generate TTS audio from text
 * Returns base64-encoded audio data for sending as voice message
 */
export async function generateTTS(input: TTSInput): Promise<TTSResult> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    console.warn('[TTS] No GEMINI_API_KEY, cannot generate audio');
    return { success: false, error: 'No API key' };
  }

  // Validate input
  if (!input.text || input.text.trim().length === 0) {
    console.warn('[TTS] Empty text provided');
    return { success: false, error: 'Empty text' };
  }

  // Text length limit (TTS works best with reasonable lengths, but 1000 was too short)
  const maxLength = 5000;
  const text = input.text.slice(0, maxLength);

  if (input.text.length > maxLength) {
    console.warn(`[TTS] Text truncated from ${input.text.length} to ${maxLength} chars`);
  }

  try {
    // Select voice based on language and style
    const voiceName = input.voiceOverride || getVoiceForLanguage(input.language, input.style);

    // Build TTS prompt with style guidance
    const stylePrompt = STYLE_PROMPTS[input.style] || STYLE_PROMPTS.friendly;
    const langPrompt = LANGUAGE_PROMPTS[input.language] || '';

    // Construct the full prompt (with optional Audio Profile for Gemini 3.1)
    const fullPrompt = buildTTSPrompt(text, stylePrompt, langPrompt, input.customSystemInstruction, input.audioProfile);

    const hasProfile = !!(input.audioProfile?.profileName || input.audioProfile?.scene || input.audioProfile?.directorNotes || input.audioProfile?.sampleContext);
    const tagsInText = (text.match(/\[[^\][]*\]/g) || []).length;
    console.log(`[TTS] 🎤 Generating audio (voice: ${voiceName}, lang: ${input.language}, style: ${input.style}, profile: ${hasProfile ? 'YES (structured prompt)' : 'NO (legacy flat prompt)'})`);
    console.log(`[TTS] Text length: ${text.length} chars | audio tags in transcript: ${tagsInText}`);

    // ── Primary: Interactions API (Gemini 3.1 recommended endpoint) ──
    // The Interactions API has a prompt classifier that properly parses
    // the # AUDIO PROFILE / ## THE SCENE / ### DIRECTOR'S NOTES format.
    const interactionsBody = {
      model: MODEL,
      input: fullPrompt,
      response_format: { type: 'audio' as const },
      generation_config: {
        speech_config: [{ voice: voiceName }],
      },
    };

    console.log('[TTS] Calling Interactions API...');

    const response = await fetchWithTimeout(INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(interactionsBody),
    });

    console.log(`[TTS] Interactions API status: ${response.status}`);

    if (response.ok) {
      const data = await response.json() as InteractionsResponse;

      if (data.error) {
        console.error('[TTS] Interactions API error:', data.error.message);
      } else {
        // Extract audio — try output_audio first, then scan ALL steps for audio chunks
        let audioBase64: string | undefined;
        let audioMime: string | undefined;

        if (data.output_audio?.data) {
          audioBase64 = data.output_audio.data;
          audioMime = data.output_audio.mime_type || 'audio/L16';
        } else if (data.steps) {
          for (const step of data.steps) {
            const audioChunk = step.content?.find(c => c.data && c.mime_type?.startsWith('audio/'));
            if (audioChunk) {
              audioBase64 = audioChunk.data;
              audioMime = audioChunk.mime_type;
              break;
            }
          }
        }

        if (audioBase64) {
          // Format-aware: pass through if already WAV/MP3, convert only if raw PCM.
          // Normalize the MIME: trim parameters (e.g. ";rate=24000") and compare case-insensitively
          // so audio/L16, audio/pcm, audio/L16;rate=24000, audio/PCM etc. are all treated as PCM.
          const normalizedMime = (audioMime || '').split(';')[0].trim().toLowerCase();
          const isPcm = !normalizedMime || normalizedMime === 'audio/l16' || normalizedMime === 'audio/pcm';
          const resultBase64 = isPcm ? pcmToWav(audioBase64) : audioBase64;
          const resultMime = isPcm ? 'audio/wav' : audioMime!;
          console.log(`[TTS] ✅ Audio generated via Interactions API (${audioMime || 'PCM'} → ${resultMime})`);
          return {
            success: true,
            audioBase64: resultBase64,
            mimeType: resultMime,
          };
        }
        console.warn('[TTS] Interactions API returned 200 but no audio data found');
      }
    } else {
      const errorText = await response.text();
      console.warn(`[TTS] Interactions API failed (${response.status}):`, errorText.slice(0, 200));
    }

    // ── Fallback: generateContent endpoint (legacy 2.5 style) ──
    // Used when the Interactions API is unavailable or returns an error.
    // Note: This endpoint may NOT properly apply Scene/Director/Context.
    console.log('[TTS] Falling back to generateContent endpoint...');

    const gcBody = {
      contents: [{ parts: [{ text: fullPrompt }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    };

    const gcResponse = await fetchWithTimeout(GC_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(gcBody),
    });

    console.log(`[TTS] generateContent status: ${gcResponse.status}`);

    if (!gcResponse.ok) {
      const errorText = await gcResponse.text();
      console.error(`[TTS] generateContent error ${gcResponse.status}:`, errorText.slice(0, 300));
      return { success: false, error: `API error: ${gcResponse.status}` };
    }

    const gcData = await gcResponse.json() as GeminiTTSResponse;

    if (gcData.error) {
      console.error('[TTS] generateContent returned error:', gcData.error.message);
      return { success: false, error: gcData.error.message };
    }

    // Check for content blocking
    if (gcData.promptFeedback?.blockReason) {
      console.error('[TTS] Content blocked:', gcData.promptFeedback.blockReason);
      return { success: false, error: `Content blocked: ${gcData.promptFeedback.blockReason}` };
    }

    // Extract audio data
    const audioData = gcData.candidates?.[0]?.content?.parts?.[0]?.inlineData;

    if (!audioData?.data) {
      console.error('[TTS] No audio data in generateContent response');
      return { success: false, error: 'No audio data' };
    }

    // Convert PCM to WAV format for Facebook compatibility
    const wavBase64 = pcmToWav(audioData.data);

    console.log(`[TTS] ✅ Audio generated via generateContent (fallback)`);

    return {
      success: true,
      audioBase64: wavBase64,
      mimeType: 'audio/wav'
    };

  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[TTS] Generation failed:', errorMsg);
    return { success: false, error: errorMsg };
  }
}

// ============================================
// HELPERS
// ============================================

/**
 * Build TTS prompt using Gemini 3.1 structured format.
 * Structure: TTS PREAMBLE → AUDIO PROFILE → THE SCENE → DIRECTOR'S NOTES → SAMPLE CONTEXT → TRANSCRIPT
 * 
 * The TTS preamble is CRITICAL — per Google docs:
 * "Validate your prompts by adding a clear preamble instructing the model
 * to synthesize speech, and explicitly label where the actual spoken
 * transcript begins." Without it, the prompt classifier may reject the
 * request as PROHIBITED_CONTENT or read the director's notes aloud.
 * 
 * @see https://ai.google.dev/gemini-api/docs/speech-generation#advanced-prompting
 */
function buildTTSPrompt(
  text: string,
  stylePrompt: string,
  langPrompt: string,
  customInstruction?: string | null,
  audioProfile?: AudioProfileConfig | null
): string {
  // If we have ANY audio profile field set, use the Gemini 3.1 structured format.
  // NOTE: sampleContext is included — the old check omitted it, so pages that
  // only had voice_style_prompt (Context) configured never got the structured prompt.
  if (audioProfile && (audioProfile.profileName || audioProfile.scene || audioProfile.directorNotes || audioProfile.sampleContext)) {
    return buildStructuredTTSPrompt(text, stylePrompt, langPrompt, customInstruction, audioProfile);
  }

  // Fallback: legacy flat prompt (for pages without audio profiles configured)
  const humanizerPrompt = `
DELIVERY INSTRUCTIONS:
- Act like a REAL human (employee at the business), not a generic robot.
- Use natural pauses (commas = short pause, periods = full stop).
- Vary pitch and speed to express emotion suitable for the text context.
- Breathe naturally between long sentences.
`.trim();

  const personaPrompt = customInstruction
    ? `\nYOUR PERSONA:\n"${customInstruction}"\n(Adopt this specific persona's tone in your speech)`
    : '';

  return `TTS: Read aloud ONLY the text under "TEXT TO SPEAK" below. The instructions above are performance directions for HOW to speak — do NOT read them aloud.\n\n${langPrompt}\n${stylePrompt}\n${humanizerPrompt}${personaPrompt}\n\n==== TEXT TO SPEAK (begin) ====\n${text}\n==== TEXT TO SPEAK (end) ====`.trim();
}

/**
 * Build Gemini 3.1 structured TTS prompt.
 * Follows the recommended section hierarchy for maximum speech control.
 * 
 * CRITICAL: Only includes sections that have content — does NOT fill in
 * default values. This prevents generic defaults from overriding the
 * user's actual configuration.
 */
function buildStructuredTTSPrompt(
  text: string,
  stylePrompt: string,
  langPrompt: string,
  customInstruction?: string | null,
  audioProfile?: AudioProfileConfig | null
): string {
  const sections: string[] = [];

  // ── TTS Preamble (CRITICAL) ──
  // Per Google docs: "adding a clear preamble instructing the model to
  // synthesize speech" prevents PROHIBITED_CONTENT rejections and stops
  // the model from reading director's notes aloud.
  sections.push('TTS: Read aloud ONLY the text under #### TRANSCRIPT below. The sections above are performance directions for HOW to speak — do NOT read them aloud.');

  // ── Section 1: Audio Profile (only if set) ──
  if (audioProfile?.profileName) {
    sections.push(`# AUDIO PROFILE\n${audioProfile.profileName}`);
  }

  // ── Section 2: The Scene (only if set) ──
  if (audioProfile?.scene) {
    sections.push(`## THE SCENE\n${audioProfile.scene}`);
  }

  // ── Section 3: Director's Notes (Style, Pacing, Accent) ──
  const directorsParts: string[] = [];
  // Language guidance (always included — needed for correct pronunciation)
  if (langPrompt) directorsParts.push(langPrompt);
  // Style guidance (from conversation style setting)
  if (stylePrompt) directorsParts.push(stylePrompt);
  // Custom director's notes from user settings (the actual persona instructions)
  if (audioProfile?.directorNotes) directorsParts.push(audioProfile.directorNotes);
  // Humanizer defaults (only if no custom director notes were provided)
  if (!audioProfile?.directorNotes) {
    directorsParts.push(
      'Speak like a real human — natural pauses, varied pitch, emotional expression.',
      'Breathe naturally between long sentences.'
    );
  }

  // Header renamed from "DIRECTOR'S NOTES" → "PERFORMANCE": community testing
  // (LiveKit prompting guide) found the literal word "DIRECTOR'S" sometimes
  // gets spoken aloud by Gemini 3.1 TTS.
  if (directorsParts.length > 0) {
    sections.push(`### PERFORMANCE\n${directorsParts.join('\n')}`);
  }

  // ── Section 4: Sample Context (character persona / background) ──
  // Per Gemini docs: "Gives the model a contextual starting point"
  const sampleContextParts: string[] = [];
  if (audioProfile?.sampleContext) sampleContextParts.push(audioProfile.sampleContext);
  if (customInstruction) sampleContextParts.push(customInstruction);

  if (sampleContextParts.length > 0) {
    sections.push(`### SAMPLE CONTEXT\n${sampleContextParts.join('\n')}`);
  }

  // ── Section 5: Transcript (the actual text to speak) ──
  sections.push(`#### TRANSCRIPT\n${text}`);

  return sections.join('\n\n');
}

/**
 * Fetch wrapper with AbortController timeout.
 * Prevents external TTS API calls from hanging until the platform limit.
 */
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = TTS_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Convert raw PCM audio to WAV format
 * Gemini TTS outputs 24kHz, 16-bit, mono PCM
 */
function pcmToWav(pcmBase64: string): string {
  const pcmData = Buffer.from(pcmBase64, 'base64');

  // WAV header (44 bytes)
  const wavHeader = Buffer.alloc(44);
  const dataSize = pcmData.length;
  const fileSize = dataSize + 36;

  // RIFF header
  wavHeader.write('RIFF', 0);
  wavHeader.writeUInt32LE(fileSize, 4);
  wavHeader.write('WAVE', 8);

  // fmt chunk
  wavHeader.write('fmt ', 12);
  wavHeader.writeUInt32LE(16, 16);           // Chunk size
  wavHeader.writeUInt16LE(1, 20);            // Audio format (PCM)
  wavHeader.writeUInt16LE(AUDIO_CHANNELS, 22);
  wavHeader.writeUInt32LE(AUDIO_SAMPLE_RATE, 24);
  wavHeader.writeUInt32LE(AUDIO_SAMPLE_RATE * AUDIO_CHANNELS * AUDIO_SAMPLE_WIDTH, 28); // Byte rate
  wavHeader.writeUInt16LE(AUDIO_CHANNELS * AUDIO_SAMPLE_WIDTH, 32); // Block align
  wavHeader.writeUInt16LE(AUDIO_SAMPLE_WIDTH * 8, 34); // Bits per sample

  // data chunk
  wavHeader.write('data', 36);
  wavHeader.writeUInt32LE(dataSize, 40);

  // Combine header and PCM data
  const wavBuffer = Buffer.concat([wavHeader, pcmData]);

  return wavBuffer.toString('base64');
}

// Re-export voice utilities
export { getVoiceForLanguage, getAvailableVoices, getVoiceConfig } from './voices.js';
export type { VoiceName, VoiceConfig } from './voices.js';
