/**
 * TTS Handler for Messenger
 * Handles TTS decision logic, Speech Annotation, and voice message delivery.
 * 
 * Pipeline: AI Response → Voice Decision → Speech Annotator → TTS Engine → Messenger
 */

import { generateTTS } from '../gemini/tts/index.js';
import { prepareForTTS, type AudioProfileConfig, type AnnotatorProvider } from '../gemini/tts/speech-annotator.js';
import { detectMessageType } from '../background-tasks/index.js';
import { sendAudioMessage, sendMessage, setTypingIndicator, type SendResult, type SendOptions } from '../services/facebook.js';
import type { TTSMode, PreferredLanguage, ConversationStyle, TTSVoiceName } from '../services/supabase/types/index.js';

// ============================================
// TYPES
// ============================================

export interface TTSContext {
  ttsMode: TTSMode;
  ttsProbability: number;
  ttsVoice: TTSVoiceName | null;  // User-selected voice (null = auto)
  preferredLang: PreferredLanguage;
  conversationStyle: ConversationStyle;
  userSentVoice: boolean;
  aiResponse: string;
  userMessage: string;
  conversationHistory: Array<{ role: string; content: string }>;
  customSystemInstruction?: string | null;

  // ── Audio Tags & Profile (Gemini 3.1) ──

  /** Whether the Speech Annotator should inject audio tags */
  audioTagsEnabled?: boolean;
  /** Structured audio profile for the TTS engine */
  audioProfile?: AudioProfileConfig | null;
  /** Annotated transcripts of recent voice messages (oldest → newest) for performance continuity */
  previousAnnotations?: string[];
}

export interface TTSSendParams {
  senderId: string;
  accessToken: string;
  quickReplies?: SendOptions['quickReplies'];
  platform?: 'facebook' | 'instagram';
}

/** Annotation details for chat_logs metadata (performance memory) */
export interface TTSAnnotationInfo {
  annotatedText: string;
  annotator: AnnotatorProvider;
  tagCount: number;
}

/** Extended result that includes whether voice was used */
export interface TTSSendResult extends SendResult {
  usedVoice: boolean;
  /** Set when voice was sent with an accepted annotation */
  ttsAnnotation?: TTSAnnotationInfo | null;
}

// ============================================
// TTS DECISION
// ============================================

/**
 * Determine if response should be sent as voice based on TTS mode
 */
export async function shouldUseVoice(ctx: TTSContext): Promise<boolean> {
  const { ttsMode, ttsProbability, userSentVoice, aiResponse, userMessage, conversationHistory } = ctx;

  console.log(`[TTS] 🎯 shouldUseVoice called | mode: ${ttsMode} | response length: ${aiResponse.length} | userSentVoice: ${userSentVoice}`);

  if (ttsMode === 'text_only') {
    console.log('[TTS] Mode: text_only → skipping voice');
    return false;
  }

  // 🎯 HIGH PRIORITY: Check for explicit [VOICE] tag from AI
  if (aiResponse.includes('[🔊 VOICE]') || aiResponse.includes('[VOICE]')) {
    console.log('[TTS] AI explicitly requested voice via [VOICE] tag');
    return true;
  }

  if (ttsMode === 'voice_only') {
    console.log('[TTS] Mode: voice_only → using voice');
    return true;
  }

  if (ttsMode === 'random') {
    const useVoice = Math.random() * 100 < ttsProbability;
    console.log(`[TTS] Mode: random (${ttsProbability}%) → ${useVoice ? 'voice' : 'text'}`);
    return useVoice;
  }

  if (ttsMode === 'ai_decides') {
    console.log('[TTS] Mode: ai_decides → delegating to detectMessageType...');
    const detectedType = await detectMessageType({
      aiResponse,
      userMessage,
      userSentVoice,
      conversationHistory
    });
    console.log(`[TTS] Mode: ai_decides → detectMessageType returned: "${detectedType}"`);
    return detectedType === 'voice';
  }

  console.log(`[TTS] Unknown mode "${ttsMode}", defaulting to text`);
  return false;
}

/**
 * Remove [VOICE] tags and other AI markers from the response
 */
function stripAIMarkers(text: string): string {
  return text
    .replace(/\[🔊 VOICE\]/g, '')
    .replace(/\[VOICE\]/g, '')
    .trim();
}

// ============================================
// SEND WITH TTS
// ============================================

/**
 * Send AI response as voice or text based on TTS settings
 * 
 * Strategy: Generate and send voice SYNCHRONOUSLY (blocking)
 * With 300s maxDuration in Vercel, we have plenty of time for TTS
 */
export async function sendWithTTS(
  ctx: TTSContext,
  params: TTSSendParams
): Promise<TTSSendResult> {
  const { senderId, accessToken, quickReplies, platform } = params;
  const { preferredLang, conversationStyle, aiResponse, ttsVoice } = ctx;

  const useVoice = await shouldUseVoice(ctx);
  const cleanedResponse = stripAIMarkers(aiResponse);

  // Guard: If response is empty after cleaning, don't send anything
  if (!cleanedResponse) {
    console.warn('[TTS] Cleaned response is empty, skipping send');
    return {
      success: false,
      usedVoice: false
    };
  }

  if (!useVoice) {
    // Text only - send with quick replies (no audio tags for text)
    const result = await sendMessage(senderId, cleanedResponse, accessToken, { quickReplies, platform });
    return { ...result, usedVoice: false };
  }

  // ── Voice Pipeline: Annotate → TTS → Send ──

  const voiceInfo = ttsVoice ? `voice: ${ttsVoice}` : `auto (${preferredLang}/${conversationStyle})`;
  console.log(`[TTS] 🎤 Voice pipeline started (${voiceInfo})...`);

  // Ensure typing indicator is ON during generation
  await setTypingIndicator(senderId, accessToken, true, { platform }).catch(() => { });

  // Step 1: Annotate with audio tags (if enabled) — isolated from the TTS
  // try/catch so an annotation failure can NEVER abort Step 2: worst case
  // the clean text goes to TTS untagged.
  let textForTTS = cleanedResponse;
  let annotationInfo: TTSAnnotationInfo | null = null;
  if (!ctx.audioTagsEnabled) {
    console.log('[TTS] 🎭 Audio Tags toggle OFF — skipping annotator, clean text goes to TTS');
  }
  if (ctx.audioTagsEnabled) {
    try {
      console.log('[TTS] 🎭 Running Expressive Annotator...');
      const annotation = await prepareForTTS({
        text: cleanedResponse,
        conversationHistory: ctx.conversationHistory,
        audioProfile: ctx.audioProfile,
        conversationStyle: ctx.conversationStyle,
        customSystemInstruction: ctx.customSystemInstruction,
        previousAnnotations: ctx.previousAnnotations,
      });
      textForTTS = annotation.text;
      if (annotation.provider !== 'none' && annotation.tagCount > 0) {
        annotationInfo = {
          annotatedText: annotation.text,
          annotator: annotation.provider,
          tagCount: annotation.tagCount,
        };
      }
    } catch (err) {
      console.warn('[TTS] ⚠️ Annotation error (non-fatal, using clean text):', err instanceof Error ? err.message : err);
      textForTTS = cleanedResponse;
      annotationInfo = null;
    }
  }

  try {
    // Step 2: Generate TTS audio
    const ttsResult = await generateTTS({
      text: textForTTS,
      language: preferredLang as any,
      style: conversationStyle as any,
      voiceOverride: ttsVoice as any || undefined,
      customSystemInstruction: ctx.customSystemInstruction,
      audioProfile: ctx.audioProfile,
    });

    if (ttsResult.success && ttsResult.audioBase64) {
      console.log('[TTS] 🎤 Sending voice message...');

      // Keep typing on while uploading
      await setTypingIndicator(senderId, accessToken, true, { platform }).catch(() => { });

      const voiceResult = await sendAudioMessage(senderId, ttsResult.audioBase64, accessToken, { platform });

      if (voiceResult.success) {
        console.log('[TTS] ✅ Voice message sent successfully');
        return { ...voiceResult, usedVoice: true, ttsAnnotation: annotationInfo };
      } else {
        console.warn('[TTS] Voice send failed, falling back to text');
      }
    } else {
      console.warn('[TTS] Generation failed:', ttsResult.error);
    }
  } catch (err) {
    // Annotation errors are caught above — anything here is TTS generation or audio send
    console.warn('[TTS] Generation/send error:', err instanceof Error ? err.message : err);
  }

  // Fallback to text if voice fails
  console.log('[TTS] ⚠️ Falling back to text message');
  const fallbackResult = await sendMessage(senderId, cleanedResponse, accessToken, { quickReplies, platform });
  return { ...fallbackResult, usedVoice: false };
}

