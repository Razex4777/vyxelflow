/**
 * Tools Context — REMOVED
 *
 * MCP provider listing is now served on-demand by the
 * vyxel_list_providers built-in tool instead of being
 * baked into the system prompt.
 */

import type { EnrichedContext } from '../types';

export function buildToolsContext(_enriched: EnrichedContext | null): string | null {
  return null;
}
