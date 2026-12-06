/**
 * Speech Annotator — Compatibility Shim
 *
 * The annotation layer moved to ./annotator/ (Expressive TTS Annotator v2:
 * Kimi K2.6 primary via VyxelFlow/NIM, Gemini flash-lite fallback,
 * word-strict validator). This file re-exports the public API so
 * existing imports keep working.
 */

export {
  prepareForTTS,
  stripAudioTags,
  type AnnotationInput,
  type AnnotationResult,
  type AnnotatorProvider,
  type AudioProfileConfig,
} from './annotator/index.js';
