/**
 * Protocols Context — REMOVED
 *
 * Protocol config is now served on-demand by the upgraded
 * vyxel_toggle_protocol tool (action: "list").
 * Protocol trigger counts remain in Layer 6 (analytics).
 */

import type { EnrichedContext } from '../types';

export function buildProtocolsContext(_enriched: EnrichedContext | null): string {
    return '';
}
