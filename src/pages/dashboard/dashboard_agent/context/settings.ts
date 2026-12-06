/**
 * Settings Context — REMOVED
 *
 * AI settings are now served on-demand by the vyxel_manage_chatbot tool.
 * This context layer was redundant since the tool handles both read and write.
 */

import type { EnrichedContext } from '../types';

export function buildSettingsContext(_enriched: EnrichedContext | null): string {
    return '';
}
