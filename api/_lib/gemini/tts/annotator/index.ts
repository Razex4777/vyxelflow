/**
 * Expressive TTS Annotator — Orchestrator
 *
 * The preprocessing layer between the LLM response and Gemini TTS:
 * rewrites the transcript with expressive inline [audio tags] so the
 * voice note sounds like a real human, never changing a single word.
 *
 * Pipeline:  Kimi K2.6 via VyxelFlow/NIM (primary)
 *              ↳ Gemini flash-lite direct (fallback)
 *                ↳ raw text unchanged (annotation never blocks voice)
 *
 * Provider-agnostic by design: swapping the TTS engine later only means
 * swapping the prompt vocabulary, not this flow.
 */

import { ANNOTATOR_SYSTEM_INSTRUCTION, buildAnnotationPrompt } from './prompt.js';
import { sanitizeAndValidate } from './validator.js';
import { annotateWithKimi, isKimiAnnotatorAvailable } from './providers/kimi.js';
import { annotateWithGemini } from './providers/gemini.js';
import type { AnnotationInput, AnnotationResult } from './types.js';

export type { AnnotationInput, AnnotationResult, AnnotatorProvider, AudioProfileConfig } from './types.js';
export { stripAudioTags } from './validator.js';

/**
 * Annotate an AI reply with expressive audio tags for TTS delivery.
 * Never throws, never blocks the voice pipeline — on total failure the
 * original text passes through untouched (provider: 'none').
 */
export async function prepareForTTS(input: AnnotationInput): Promise<AnnotationResult> {
  const { text } = input;

  // Guard: empty or very short text — nothing to perform
  if (!text || text.trim().length < 10) {
    console.log('[Annotator] ⏭️ Text too short (<10 chars), skipping annotation');
    return { text, provider: 'none', tagCount: 0 };
  }

  console.log(`[Annotator] 🎬 Input: ${text.length} chars | style: ${input.conversationStyle || 'n/a'} | profile: ${input.audioProfile?.profileName || 'none'} | prevPerformances: ${input.previousAnnotations?.length || 0} | ownerInstruction: ${input.customSystemInstruction ? 'YES' : 'no'}`);

  const userPrompt = buildAnnotationPrompt(input);

  // ── Primary: Kimi K2.6 via VyxelFlow gateway (NVIDIA NIM) ──
  if (isKimiAnnotatorAvailable()) {
    console.log(`[Annotator] 🎭 Kimi K2.6 annotating (${text.length} chars)...`);
    const kimiRaw = await annotateWithKimi(ANNOTATOR_SYSTEM_INSTRUCTION, userPrompt);
    if (kimiRaw) {
      const result = sanitizeAndValidate(text, kimiRaw);
      if (result.ok) {
        console.log(`[Annotator] ✅ Kimi annotation accepted (${result.tagCount} tags)`);
        console.log(`[Annotator] 📜 Tags: ${extractTagsPreview(result.text)}`);
        return { text: result.text, provider: 'kimi', tagCount: result.tagCount };
      }
      console.warn(`[Annotator] ⚠️ Kimi annotation rejected: ${result.reason}`);
    }
  }

  // ── Fallback: Gemini flash-lite direct ──
  console.log('[Annotator] 🎭 Falling back to Gemini flash-lite...');
  const geminiRaw = await annotateWithGemini(ANNOTATOR_SYSTEM_INSTRUCTION, userPrompt);
  if (geminiRaw) {
    const result = sanitizeAndValidate(text, geminiRaw);
    if (result.ok) {
      console.log(`[Annotator] ✅ Gemini annotation accepted (${result.tagCount} tags)`);
      console.log(`[Annotator] 📜 Tags: ${extractTagsPreview(result.text)}`);
      return { text: result.text, provider: 'gemini', tagCount: result.tagCount };
    }
    console.warn(`[Annotator] ⚠️ Gemini annotation rejected: ${result.reason}`);
  }

  // ── Last resort: raw text unchanged ──
  console.warn('[Annotator] All providers failed — sending raw text to TTS');
  return { text, provider: 'none', tagCount: 0 };
}

/** Compact list of the inserted tags for log tracing */
function extractTagsPreview(annotated: string): string {
  const tags = annotated.match(/\[[^\][]*\]/g) || [];
  return tags.map(t => t.length > 60 ? t.slice(0, 57) + '...]' : t).join(' ') || '(none)';
}
