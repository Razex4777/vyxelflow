/**
 * TTS Context Builder
 * Builds context for Text-to-Speech processing from the dedicated Voice protocol.
 */

import type { TTSMode } from '../../services/supabase/types/index.js';
import type { TTSContext } from '../../messenger/tts-handler.js';
import type { ChatMessage, ChatbotSettings } from '../../services/supabase/types/index.js';
import type { VoiceConfig } from '../../services/supabase/protocols.js';
import type { VoicePersonaOverlay } from './voice-persona.js';

interface AudioAttachment {
  type: string;
}

/**
 * Build TTS context from the Voice protocol config and chatbot settings.
 *
 * @param voiceConfig  - Dedicated Voice protocol config (enabled / mode / voice / etc.)
 * @param chatbotSettings - Chatbot settings (language / style / persona)
 * @param audioAttachment - Whether the user sent an audio message
 * @param aiResponseText - AI-generated response text
 * @param messageText - Original user message
 * @param history - Conversation history
 * @param adaptiveOverlay - Optional per-customer adaptive delivery layer
 *                          (Adaptive Voice Persona) merged into the
 *                          DIRECTOR'S NOTES — delivery only, never identity.
 */
export function buildTTSContext(
  voiceConfig: VoiceConfig | null,
  chatbotSettings: ChatbotSettings | null,
  audioAttachment: AudioAttachment | undefined,
  aiResponseText: string,
  messageText: string,
  history: ChatMessage[],
  adaptiveOverlay?: VoicePersonaOverlay | null
): TTSContext {
  // Voice is controlled exclusively by the Voice protocol now
  const isVoiceEnabled = voiceConfig?.enabled ?? false;

  const ttsMode: TTSMode = isVoiceEnabled
    ? (voiceConfig?.tts_mode || 'text_only')
    : 'text_only';

  const ttsProbability = voiceConfig?.tts_probability ?? 50;
  const ttsVoice = voiceConfig?.tts_voice ?? null;
  // Language/style still come from chatbot_settings
  const preferredLang = chatbotSettings?.preferred_language || 'ar_DZ';
  const conversationStyle = chatbotSettings?.conversation_style || 'friendly';
  const customSystemInstruction = chatbotSettings?.is_custom_prompt_enabled
    ? chatbotSettings?.system_prompt_custom
    : null;
  const activeVoiceProfile: Partial<VoiceConfig> = (ttsVoice && voiceConfig?.voice_profiles?.[ttsVoice]) || voiceConfig || {};
  const voiceStylePrompt = activeVoiceProfile?.voice_style_prompt ?? null;

  // Build audio profile from voice config (Gemini 3.1 TTS features)
  // voice_style_prompt → sampleContext (separate section per Gemini docs)
  // NOT merged into customSystemInstruction — those are separate concerns
  const audioTagsEnabled = voiceConfig?.audio_tags_enabled ?? false;

  // ── Adaptive Voice Persona: merge per-customer delivery notes with the
  //    owner's base profile per the configured mode:
  //    'append'  (default) — learned notes layered AFTER the owner's §3 notes.
  //                          §2 Scene and §4 Context stay as configured.
  //    'replace' — learned notes fully REPLACE the owner's §3 notes for this
  //               customer. Also overrides §2 Scene and §4 Context when the
  //               adaptive overlay provides them (empty = keep base).
  //               §1 Profile Name is NEVER touched in either mode.
  const adaptiveNotes = adaptiveOverlay?.director_notes?.trim() || null;
  const adaptiveScene = adaptiveOverlay?.scene?.trim() || null;
  const adaptiveContext = adaptiveOverlay?.sample_context?.trim() || null;
  const baseDirectorNotes = activeVoiceProfile?.director_notes ?? null;
  const baseScene = activeVoiceProfile?.audio_profile_scene ?? null;
  const baseContext = voiceStylePrompt;
  const adaptiveMode = voiceConfig?.adaptive_persona_mode ?? 'append';

  let mergedDirectorNotes: string | null;
  let mergedScene = baseScene;
  let mergedContext = baseContext;

  if (adaptiveNotes) {
    if (adaptiveMode === 'replace') {
      mergedDirectorNotes = `ADAPTIVE DELIVERY — tuned to this specific customer:\n${adaptiveNotes}`;
      // Replace mode: override §2 Scene and §4 Context if the adaptive layer provides them
      if (adaptiveScene) mergedScene = adaptiveScene;
      if (adaptiveContext) mergedContext = adaptiveContext;
    } else {
      mergedDirectorNotes = [baseDirectorNotes, `ADAPTIVE DELIVERY — tuned to this specific customer:\n${adaptiveNotes}`]
        .filter(Boolean)
        .join('\n');
      // Append mode: §2 Scene and §4 Context stay as configured — only §3 is layered
    }
  } else {
    mergedDirectorNotes = baseDirectorNotes;
  }

  const hasAudioProfile = !!(activeVoiceProfile?.audio_profile_name || mergedScene || mergedDirectorNotes || mergedContext);
  const audioProfile = hasAudioProfile
    ? {
      profileName: activeVoiceProfile?.audio_profile_name ?? null,
      scene: mergedScene,
      directorNotes: mergedDirectorNotes,
      sampleContext: mergedContext,
    }
    : null;

  // ── Performance memory: annotated transcripts of recent voice replies ──
  // Fed back to the annotator so the voice keeps the SAME character across
  // the conversation, varies its effects, and continues the emotional arc.
  const previousAnnotations = history
    .filter(h => h.role === 'assistant' && h.tts_annotation)
    .map(h => h.tts_annotation as string)
    .slice(-3);

  return {
    ttsMode,
    ttsProbability,
    ttsVoice,
    preferredLang,
    conversationStyle,
    userSentVoice: !!audioAttachment,
    aiResponse: aiResponseText,
    userMessage: messageText,
    conversationHistory: history.map(h => ({ role: h.role, content: h.content })),
    customSystemInstruction,
    audioTagsEnabled,
    audioProfile,
    previousAnnotations,
  };
}
