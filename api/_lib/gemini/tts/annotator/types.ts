/**
 * Expressive TTS Annotator — Shared Types
 * Contracts for the provider-agnostic annotation layer.
 */

import type { ConversationStyle } from '../../../services/supabase/types/index.js';

export interface AudioProfileConfig {
  /** Character name for the voice persona (e.g. "Sara — Customer Care") */
  profileName?: string | null;
  /** Scene description (e.g. "Friendly chat with a returning customer") */
  scene?: string | null;
  /** Director's notes — style, pace, accent guidance */
  directorNotes?: string | null;
  /** Sample context — character background, personality, contextual starting point */
  sampleContext?: string | null;
}

export interface AnnotationInput {
  /** The AI-generated response text (clean, no tags) */
  text: string;
  /** Conversation history — already capped by CHAT_CONFIG.historyLimit */
  conversationHistory: Array<{ role: string; content: string }>;
  /** Optional audio profile guidance from user settings */
  audioProfile?: AudioProfileConfig | null;
  /** Page conversation style — governs how expressive the performance may go */
  conversationStyle?: ConversationStyle | null;
  /** Owner's custom system instruction — defines WHO the agent character is */
  customSystemInstruction?: string | null;
  /** Annotated transcripts of recent voice messages (oldest → newest) for performance continuity */
  previousAnnotations?: string[];
}

export type AnnotatorProvider = 'kimi' | 'gemini' | 'none';

export interface AnnotationResult {
  /** Annotated text (falls back to original text when provider = 'none') */
  text: string;
  /** Which provider produced the accepted annotation */
  provider: AnnotatorProvider;
  /** Number of [tags] in the accepted annotation */
  tagCount: number;
}
