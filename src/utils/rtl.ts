/**
 * RTL Text Detection Utility
 *
 * Auto-detects whether a text string is predominantly RTL (Arabic, Hebrew, Persian, Urdu).
 * Uses Unicode script ranges to count RTL vs LTR characters and returns true
 * if the RTL character ratio exceeds the threshold.
 *
 * Designed for per-message detection in the agent chat — each bubble independently
 * decides its text direction based on content, not global settings.
 */

// Unicode ranges for RTL scripts
const RTL_CHAR_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF\uFB1D-\uFB4F]/;

// Unicode ranges for LTR Latin/Cyrillic/Greek (ignore digits, punctuation, emoji)
const LTR_CHAR_REGEX = /[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0370-\u03FF]/;

/** Minimum character count to make a confident direction decision */
const MIN_SAMPLE_SIZE = 3;

/** RTL ratio threshold — if >= 40% of script chars are RTL, treat as RTL */
const RTL_THRESHOLD = 0.4;

/**
 * Detects if a text string is predominantly RTL.
 *
 * Algorithm:
 * 1. Strip markdown syntax, URLs, code blocks, and HTML tags
 * 2. Count RTL script characters vs LTR script characters
 * 3. If RTL ratio >= threshold (40%), return true
 * 4. If too few script characters, fall back to first-strong-char heuristic
 *
 * @param text - Raw message text (may contain markdown)
 * @returns true if the text should be rendered RTL
 */
export function isRTLText(text: string | undefined | null): boolean {
  if (!text) return false;

  // Runtime safety: coerce non-string values (objects, numbers) that slip past TS
  const str = typeof text === 'string' ? text : String(text);

  // Strip noise: code blocks, inline code, URLs, HTML tags, markdown links
  const cleaned = str
    .replace(/```[\s\S]*?```/g, '')       // fenced code blocks
    .replace(/`[^`]+`/g, '')              // inline code
    .replace(/https?:\/\/\S+/g, '')       // URLs
    .replace(/<[^>]+>/g, '')              // HTML tags
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // markdown links → keep label
    .replace(/[#*_~>|`\-=+]/g, '')        // markdown syntax chars
    .trim();

  if (cleaned.length === 0) return false;

  let rtlCount = 0;
  let ltrCount = 0;

  for (const char of cleaned) {
    if (RTL_CHAR_REGEX.test(char)) rtlCount++;
    else if (LTR_CHAR_REGEX.test(char)) ltrCount++;
  }

  const total = rtlCount + ltrCount;

  // Not enough script characters — use first-strong-char heuristic
  if (total < MIN_SAMPLE_SIZE) {
    for (const char of cleaned) {
      if (RTL_CHAR_REGEX.test(char)) return true;
      if (LTR_CHAR_REGEX.test(char)) return false;
    }
    return false;
  }

  return rtlCount / total >= RTL_THRESHOLD;
}

/**
 * Returns the text direction for a given string.
 * Useful for setting `dir` attribute on HTML elements.
 */
export function getTextDirection(text: string | undefined | null): 'rtl' | 'ltr' {
  return isRTLText(text) ? 'rtl' : 'ltr';
}

/**
 * Returns the appropriate font-family CSS class for RTL vs LTR text.
 * Cairo for Arabic, system default for LTR.
 */
export function getRTLFontClass(text: string | undefined | null): string {
  return isRTLText(text) ? 'font-arabic' : '';
}
