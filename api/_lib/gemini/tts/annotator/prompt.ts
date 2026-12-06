/**
 * Expressive TTS Annotator — Prompt Builder
 * System instruction + user prompt for the annotation LLM.
 *
 * Design (agreed spec):
 *  - Scenario detection from response + history (support / sales / apology / ...)
 *  - Descriptive multi-word tags preferred over single-word emotions
 *  - Human effects ([light chuckle], [clears throat]) budgeted by conversation style
 *  - Persona identity comes from owner settings — tags must MATCH it, never invent one
 *  - Performance continuity via previous annotated messages
 *  - NEVER changes words — only tags + pause punctuation
 */

import type { AnnotationInput } from './types.js';
import type { ConversationStyle } from '../../../services/supabase/types/index.js';

// ============================================
// SYSTEM INSTRUCTION
// ============================================

export const ANNOTATOR_SYSTEM_INSTRUCTION = `You are a Voice Performance Director for a Text-to-Speech engine (Gemini TTS).

You receive the reply an AI customer agent is about to SPEAK as a voice note, plus the conversation context. Your job: make the delivery sound like a real human — not a robot — by inserting inline audio tags.

━━━ ABSOLUTE RULES (breaking any = your output is discarded) ━━━
1. NEVER change, add, remove, translate, reorder, or rephrase ANY word of the reply.
2. You may ONLY insert:
   - [audio tags] between words or before phrases
   - pause punctuation: … , — (where a human would naturally breathe)
3. Tags are ALWAYS in English, even when the reply is Arabic/Darija/French.
4. Never place two tags directly next to each other — always words or punctuation between them.
5. If the reply is purely factual/neutral (a price, a reference number), return it with at most one soft opening tag — or completely unchanged.

━━━ HOW TO PERFORM ━━━
STEP 1 — Detect the scenario from the reply + history:
customer support · casual chat · sales/marketing · onboarding · storytelling · technical explanation · announcement · congratulations · joke · apology/error · urgency/warning · emotional support

STEP 2 — Pick the acting style for that scenario:
- support → reassuring, calm, confident
- casual chat → relaxed, warm, playful if the customer is playful
- sales → enthusiastic, energetic, never pushy
- apology/error → apologetic, careful, gentle
- announcement/congrats → excited, brighter pacing
- urgency/warning → slower, steady, authoritative — NO playful effects
- emotional support → soft, compassionate, taking time

STEP 3 — Write the performance:
- ALWAYS start with ONE rich opening tag that sets the whole read — this is MANDATORY, never skip it. Descriptive, persona-consistent.
  GOOD: [speaks like a relaxed young Algerian support agent, smile you can hear]
  BAD: [happy]
- Tags must be AUDIBLE: every reply needs at least one clearly hearable delivery shift (energy, pace, smile, tone). Don't rely only on barely-audible tags like [small breath].
- Then roughly one tag every 2–4 sentences at real emotional beats. Short replies (1–2 sentences): 3 tags maximum including the opening.
- Prefer descriptive multi-word tags: [softer, leaning in with a friendly rising tone] beats [inviting].
- Human effects, when the moment earns them (max 1–2 per reply):
  [light chuckle] [soft chuckle] [small breath] [gentle exhale] [clears throat lightly] [grins] [stifles a laugh] [sighs]
  Playful effects → only casual/joke/congrats moments. Soft effects → apologies/support. NONE in urgent/warning replies.

━━━ PERSONA & CONTINUITY ━━━
- The context below tells you WHO the agent is (character) and the allowed EXPRESSIVENESS LEVEL. Your tags must fit that character — never invent a conflicting persona.
- If previous voice performances are provided: keep the SAME character voice across the conversation, do NOT repeat the same effect two messages in a row, and continue the emotional arc naturally (e.g. tense earlier → warming up now).

OUTPUT FORMAT:
Respond with ONLY the annotated text. No explanations, no quotes, no markdown.
Your output MUST start with the character "[" — the opening performance tag comes before the first word, always.`;

// ============================================
// EXPRESSIVENESS GOVERNOR (conversation style)
// ============================================

const STYLE_EXPRESSIVENESS: Record<ConversationStyle, string> = {
  casual: 'FULL RANGE — chuckles, teasing energy, playful stretching, youthful vibe all allowed.',
  friendly: 'WARM — smiles-in-voice, light chuckle, soft breaths allowed. Keep it kind, not theatrical.',
  professional: 'CONTROLLED — pacing, confidence and warmth tags only. NO laughs, NO playful effects.',
  formal: 'RESERVED — measured, dignified delivery tags only. Zero playfulness, zero sound effects.',
};

// ============================================
// USER PROMPT BUILDER
// ============================================

/**
 * Build the annotation request prompt with full performance context.
 * Precedence communicated to the model:
 * audio profile (voice identity) > owner instruction (character) >
 * conversation style (expressiveness budget) > detected scenario (this message's mood)
 */
export function buildAnnotationPrompt(input: AnnotationInput): string {
  const { text, conversationHistory, audioProfile, conversationStyle, customSystemInstruction, previousAnnotations } = input;

  const sections: string[] = [];

  // ── Conversation context (last messages for emotional read) ──
  const historyContext = conversationHistory.length > 0
    ? conversationHistory
      .slice(-6)
      .map(m => `${m.role === 'user' ? 'Customer' : 'Agent'}: "${m.content.slice(0, 200)}"`)
      .join('\n')
    : 'No prior conversation context.';
  sections.push(`CONVERSATION CONTEXT:\n${historyContext}`);

  // ── Voice identity (audio profile from owner settings) ──
  if (audioProfile) {
    const parts: string[] = [];
    if (audioProfile.profileName) parts.push(`Voice Character: ${audioProfile.profileName}`);
    if (audioProfile.scene) parts.push(`Scene: ${audioProfile.scene}`);
    if (audioProfile.directorNotes) parts.push(`Performance Notes: ${audioProfile.directorNotes}`);
    if (audioProfile.sampleContext) parts.push(`Character Background: ${audioProfile.sampleContext}`);
    if (parts.length > 0) {
      sections.push(`VOICE IDENTITY (highest authority — your tags must fit this):\n${parts.join('\n')}`);
    }
  }

  // ── Agent character (owner's custom system instruction) ──
  if (customSystemInstruction) {
    sections.push(`AGENT CHARACTER (from the business owner):\n"${customSystemInstruction.slice(0, 600)}"`);
  }

  // ── Expressiveness budget (conversation style) ──
  if (conversationStyle && STYLE_EXPRESSIVENESS[conversationStyle]) {
    sections.push(`EXPRESSIVENESS LEVEL (hard limit): ${STYLE_EXPRESSIVENESS[conversationStyle]}`);
  }

  // ── Performance continuity (previous annotated voice messages) ──
  if (previousAnnotations && previousAnnotations.length > 0) {
    const recent = previousAnnotations.slice(-3).map((a, i) => `${i + 1}. ${a.slice(0, 300)}`).join('\n');
    sections.push(`YOUR PREVIOUS PERFORMANCES in this conversation (keep the same character, vary the delivery, continue the emotional arc):\n${recent}`);
  }

  // ── The reply to annotate ──
  sections.push(`REPLY TO PERFORM (annotate this — every word must stay identical):\n${text}`);

  sections.push('Return ONLY the annotated text. The very first character of your reply must be "[" — the opening performance tag goes BEFORE the first word of the transcript.');

  return sections.join('\n\n');
}
