/**
 * Studio · Asset Suggester
 * ─────────────────────────────────────────────────────────────────────────
 * Picks the best asset(s) from the Library for a slot the user is editing
 * but hasn't attached anything to yet. Considers:
 *   - the slot's content type (Reel needs video, Photo post needs image, …)
 *   - the asset's tags vs the niche profile
 *   - last-used timestamp (avoid recent repeats)
 *   - lifecycle (avoid 'one-time' assets if already used)
 *
 * Razex Xelite — Phase 4 implementation. Stub for Phase 0.
 */

export interface AssetSuggesterInput {
    pageId: string;
    slotId: string;
    contentType: string;
    excludeAssetIds?: string[];
    /** How many assets to return (carousel needs 2-10). */
    limit?: number;
}

export interface SuggestedAsset {
    assetId: string;
    score: number;
    reason: string;
}

export async function runAssetSuggester(input: AssetSuggesterInput): Promise<SuggestedAsset[]> {
    console.log('[Studio · AssetSuggester] stub called for slot', input.slotId);
    return [];
}
