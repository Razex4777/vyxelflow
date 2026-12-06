/**
 * Tool-call fingerprinting for stuck-loop detection.
 *
 * If the model emits the same set of tool calls (same names + same
 * args) on N consecutive iterations without making progress, we abort
 * the loop instead of letting it spin forever.
 */

/**
 * Create a fingerprint string from function calls for duplicate
 * detection. Compares tool names and serialized args, sorted so the
 * comparison is order-independent.
 */
export function fingerprintToolCalls(
  calls: Array<{ name: string; args: unknown }>,
): string {
  if (calls.length === 0) return '';
  return calls
    .map((c) => `${c.name}:${JSON.stringify(c.args ?? {})}`)
    .sort()
    .join('|');
}

/**
 * Fingerprint a single tool call (name + serialized args) for
 * intra-batch duplicate detection.
 *
 * Rationale: Kimi (and some other models) occasionally emit the same
 * function call multiple times in a single streaming response when
 * they get stuck mid-decision. Without dedup, we'd fire N identical
 * network requests in parallel — wasted CPU, wasted budget, and
 * polluted UI.
 */
export function fingerprintSingleCall(call: { name: string; args: unknown }): string {
  return `${call.name}:${JSON.stringify(call.args ?? {})}`;
}
