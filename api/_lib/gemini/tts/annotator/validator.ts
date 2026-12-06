/**
 * Expressive TTS Annotator — Validator & Sanitizer
 *
 * Guarantees the annotator NEVER changed the meaning:
 * words must be an exact sequence match (punctuation-tolerant, so
 * inserted pauses … , — are allowed; any word drift = rejection).
 *
 * Also sanitizes known Gemini TTS failure modes (adjacent tags).
 */

// ============================================
// TAG UTILITIES
// ============================================

/**
 * Strip ALL [tag] blocks from text.
 * Handles descriptive tags with commas, apostrophes, digits — any content
 * except nested brackets (e.g. "[softer, leaning in with a friendly tone]").
 */
export function stripAudioTags(text: string): string {
  return text.replace(/\[[^\][]*\]/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

/** Count [tag] blocks in annotated text */
export function countAudioTags(text: string): number {
  const matches = text.match(/\[[^\][]*\]/g);
  return matches ? matches.length : 0;
}

/**
 * Remove tags written in a non-English script (e.g. Arabic).
 * Tags MUST be English for Gemini TTS — a non-Latin tag would be
 * read aloud or garble the delivery. The surrounding words stay intact.
 */
export function removeNonEnglishTags(text: string): string {
  return text
    .replace(/\[[^\][]*[^\x00-\x7F][^\][]*\]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Merge directly-adjacent tags into one combined tag.
 * Gemini TTS misbehaves when two tags touch ("[a] [b]" or "[a][b]") —
 * per community testing tags must be separated by text or punctuation.
 * "[persona vibe] [light chuckle]" → "[persona vibe, light chuckle]"
 */
export function mergeAdjacentTags(text: string): string {
  let result = text;
  const adjacentPattern = /\[([^\][]*)\]\s*\[([^\][]*)\]/;
  // Loop: three+ adjacent tags collapse pairwise
  for (let i = 0; i < 5 && adjacentPattern.test(result); i++) {
    result = result.replace(adjacentPattern, (_m, a: string, b: string) => `[${a.trim()}, ${b.trim()}]`);
  }
  return result;
}

// ============================================
// WORD-SEQUENCE VALIDATION
// ============================================

/**
 * Extract the word sequence, ignoring all punctuation and tags.
 * Keeps letters (any script — Arabic, Latin, ...) and digits;
 * everything else is a separator. This makes inserted pauses
 * (… , —) invisible to the comparison while any word change is caught.
 */
function extractWords(text: string): string[] {
  return stripAudioTags(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(w => w.length > 0)
    .map(w => w.toLowerCase());
}

/**
 * Validate that the annotation preserved every word, in order.
 * Allowed: tags + punctuation insertions. Anything else: reject.
 */
export function isAnnotationValid(original: string, annotated: string): boolean {
  const originalWords = extractWords(original);
  const annotatedWords = extractWords(annotated);

  if (originalWords.length !== annotatedWords.length) return false;
  for (let i = 0; i < originalWords.length; i++) {
    if (originalWords[i] !== annotatedWords[i]) return false;
  }
  return true;
}

// ============================================
// FULL ACCEPTANCE PIPELINE
// ============================================

/** Hard cap — beyond this the read turns into a theater script */
const MAX_TAGS = 8;

export interface SanitizeResult {
  ok: boolean;
  text: string;
  tagCount: number;
  reason?: string;
}

/**
 * Sanitize + validate a raw annotator output against the original text.
 * Returns the accepted (possibly repaired) annotation, or ok:false with a reason.
 */
export function sanitizeAndValidate(original: string, rawAnnotated: string): SanitizeResult {
  let candidate = rawAnnotated.trim();

  // Defensive: strip accidental reasoning/markdown wrappers
  candidate = candidate
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/^```[a-z]*\n?/i, '')
    .replace(/\n?```$/, '')
    .trim();

  if (!candidate) {
    return { ok: false, text: original, tagCount: 0, reason: 'empty output' };
  }

  // Enforce English-only tags (drop any Arabic/non-Latin tag, keep the words)
  candidate = removeNonEnglishTags(candidate);

  // Repair known TTS failure mode: adjacent tags
  candidate = mergeAdjacentTags(candidate);

  // Word-sequence integrity — the non-negotiable rule
  if (!isAnnotationValid(original, candidate)) {
    return { ok: false, text: original, tagCount: 0, reason: 'word sequence modified' };
  }

  const tagCount = countAudioTags(candidate);
  if (tagCount > MAX_TAGS) {
    return { ok: false, text: original, tagCount, reason: `over-tagged (${tagCount} > ${MAX_TAGS})` };
  }

  return { ok: true, text: candidate, tagCount };
}
