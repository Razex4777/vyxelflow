/**
 * Heuristic: did the assistant announce a tool call in prose but
 * forget to emit the actual function call?
 *
 * Kimi K2 (and similar) sometimes "exhales" — it narrates intent
 * verbosely ("…going to use GOOGLESHEETS_FORMAT_CELL…") and then
 * ends the turn with NO function call. The user sees the
 * announcement; nothing actually happens.
 *
 * The detection signal we use is intentionally simple and language-
 * agnostic:
 *
 *   The prose mentions the literal name of a real sub-tool (a tool
 *   whose name contains a separator like _ or -, i.e. NOT a bare
 *   provider name like "googlesheets") AND no function call was
 *   emitted on this turn.
 *
 * Tool sub-names like `GOOGLESHEETS_BATCH_GET` or
 * `vyxel_manage_providers` are model-internal identifiers — they
 * almost never appear in customer-facing prose unless the model is
 * "thinking out loud" about which tool to invoke. So mentioning one
 * is a strong signal of a stalled announcement, regardless of
 * surrounding language.
 *
 * Provider-only names (e.g. plain `googlesheets`) are excluded
 * because a customer reply like "I added it to your google sheets"
 * would otherwise false-positive.
 */

interface ToolDecl {
  name: string;
}

/** Strip every non-alphanumeric so `GOOGLESHEETS_FORMAT_CELL`,
 *  `googlesheets format cell`, and `google_sheets-format-cell`
 *  all collapse to the same canonical token. */
function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * A tool name "qualifies" as a sub-tool identifier when:
 *   - It contains a separator in its original form (`_` or `-`),
 *     meaning it's NOT a bare provider/category name.
 *   - Its normalized length is ≥ 14 chars, which filters out
 *     common short identifiers that could collide with prose.
 *
 * This naturally restricts the detector to fire only on the kind
 * of identifier a model would only mention when stalling on a
 * tool call decision (e.g. `GOOGLESHEETS_BATCH_GET`,
 * `STRIPE_CREATE_PAYMENT_LINK`, `vyxel_manage_providers`).
 */
function isQualifyingToolName(name: string): boolean {
  if (!name) return false;
  if (!/[_-]/.test(name)) return false;
  return normalize(name).length >= 14;
}

/**
 * Returns true when the prose strongly looks like a tool-call
 * announcement that was NOT followed by an actual function call.
 *
 * Single signal: a qualifying sub-tool name appears in the
 * normalized prose. We deliberately do NOT scan for a list of
 * intent phrases — those are language-specific, brittle, and
 * produced false positives on legitimate conversational replies
 * (e.g. "parfait", "voici", "wakha"). Mentioning the literal
 * sub-tool identifier is itself the high-specificity signal.
 */
export function looksLikeAnnouncedToolCall(
  text: string,
  tools: ToolDecl[],
): boolean {
  if (!text || text.length < 8 || tools.length === 0) return false;

  const normalizedProse = normalize(text);
  if (normalizedProse.length === 0) return false;

  return tools.some((t) => {
    if (!isQualifyingToolName(t.name)) return false;
    return normalizedProse.includes(normalize(t.name));
  });
}
