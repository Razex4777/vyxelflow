/**
 * Comment Moderation — Pure Detection Functions
 * ─────────────────────────────────────────────────────────────────────────
 * Stateless, side-effect-free regex/keyword heuristics. Every detector is
 * cheap enough to run on every comment before we decide to spend a Gemini
 * call on AI classification.
 *
 * Razex Xelite — keep them deterministic so unit tests can pin behaviour.
 */

import type { CommentModerationConfig, ModerationReason } from './types.js';

// ───────────────────────────────────────────────────────────────────────────
// Compiled regexes (module-scope so V8 doesn't recompile per call)
// ───────────────────────────────────────────────────────────────────────────

export const PHONE_REGEX = /(?:\+?\d[\d\s\-().]{7,}\d)/;
export const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
export const URL_REGEX = /\bhttps?:\/\/([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/[^\s]*)?/i;
const REPETITION_REGEX = /(.)\1{4,}/u; // any char repeated 5+ times
const EMOJI_REGEX = /\p{Extended_Pictographic}/gu;
const ARABIC_LETTERS = /[\u0600-\u06FF]/;
const LATIN_LETTERS = /[A-Za-z]/;

// ───────────────────────────────────────────────────────────────────────────
// Detectors
// ───────────────────────────────────────────────────────────────────────────

/** Returns the matched banned word, or null. Case-insensitive substring match. */
export function checkKeywords(text: string, banned: string[]): string | null {
  const lower = text.toLowerCase();
  for (const word of banned) {
    if (!word) continue;
    if (lower.includes(word.toLowerCase())) return word;
  }
  return null;
}

/** Returns the first PII reason hit, or null. */
export function checkPII(
  text: string,
  cfg: CommentModerationConfig['pii_protection'],
  allowedDomains: string[]
): ModerationReason | null {
  if (cfg.block_phone && PHONE_REGEX.test(text)) return 'pii_phone';
  if (cfg.block_email && EMAIL_REGEX.test(text)) return 'pii_email';
  if (cfg.block_external_links) {
    const match = text.match(URL_REGEX);
    if (match) {
      const host = match[0].replace(/^https?:\/\//, '').split('/')[0].toLowerCase();
      const isAllowed = allowedDomains.some(
        (d) => host === d.toLowerCase() || host.endsWith(`.${d.toLowerCase()}`),
      );
      if (!isAllowed) return 'pii_external_link';
    }
  }
  return null;
}

/** Returns the first spam-pattern reason hit, or null. */
export function checkSpamPatterns(
  text: string,
  cfg: CommentModerationConfig['spam_patterns'],
): ModerationReason | null {
  if (cfg.block_caps_lock) {
    const latin = text.match(/[A-Za-z]/g) || [];
    if (latin.length >= 6) {
      const upper = text.match(/[A-Z]/g) || [];
      if (upper.length / latin.length > 0.85) return 'caps_lock';
    }
  }

  if (cfg.block_emoji_flood) {
    const emojis = text.match(EMOJI_REGEX) || [];
    if (emojis.length >= 5) return 'emoji_flood';
  }

  if (cfg.block_repetition && REPETITION_REGEX.test(text)) return 'repetition';

  if (cfg.block_short_gibberish) {
    const trimmed = text.trim();
    if (
      trimmed.length > 0 &&
      trimmed.length <= 6 &&
      !ARABIC_LETTERS.test(trimmed) &&
      !LATIN_LETTERS.test(trimmed) &&
      !/^[\d\s]+$/.test(trimmed) // numbers alone are fine (price questions)
    ) {
      return 'short_gibberish';
    }
  }

  return null;
}

/** Mask PII before persisting / emitting to the operator's notification. */
export function safePreview(text: string): string {
  const out = text.replace(EMAIL_REGEX, '[EMAIL]').replace(PHONE_REGEX, '[PHONE]');
  return out.length > 120 ? out.slice(0, 120) + '...' : out;
}
