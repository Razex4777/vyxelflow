/**
 * Sanitize AI response text to remove any leaked tool names or process descriptions.
 * Gemini sometimes outputs text like [Checking information using tools: GOOGLESHEETS_BATCH_UPDATE...]
 * alongside function calls. This strips those before sending to the customer.
 *
 * Shared by the Messenger processor and the Comment Bridge processor.
 */
export function sanitizeToolLeakage(text: string): string {
  // Strip echoed CONTEXT tags the model copied out of its own history. These
  // `[📌]/[↩️]/[🛠️]/[👤]/[🎤]` markers (built in buildProvenanceTag /
  // buildReplyContextTag / buildToolUsageTag) are system context injected at
  // read-time — they must NEVER appear in a reply. The model sometimes parrots
  // one back verbatim; posted publicly it exposes internal plumbing to the
  // customer (see the "[📌 سياق: هذا رد عام كتبتو...]" public leak).
  let cleaned = text.replace(/\[\s*(?:📌|↩️|🛠️|👤|🎤)[^\]]*\]/gu, '');
  // Also strip a bare bracket that opens with the Darija context word "سياق:"
  // even if the leading emoji was dropped by the model.
  cleaned = cleaned.replace(/\[\s*سياق\s*:[^\]]*\]/gu, '');
  // Remove bracketed process descriptions: [Checking...], [Using tools...], [Searching...]
  cleaned = cleaned.replace(/\[([^\]]*(?:checking|using tools|searching|calling|executing|GOOGLESHEETS|GMAIL|vyxel_|search_|scrapling_)[^\]]*)\]/gi, '');
  // Remove standalone lines that are just tool name references
  cleaned = cleaned.replace(/^\s*\[?\s*(GOOGLESHEETS_[A-Z_0-9]+|GMAIL_[A-Z_0-9]+|vyxel_[a-z_]+)\s*\]?\s*$/gim, '');
  // Remove lines starting with [Checking... or [Using...
  cleaned = cleaned.replace(/^\s*\[(Checking|Using|Searching|Calling|Executing)[^\]]*\]\s*$/gim, '');
  // Clean up extra blank lines left behind
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();
  return cleaned || '';
}
