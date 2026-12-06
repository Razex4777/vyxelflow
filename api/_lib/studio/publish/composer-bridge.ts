/**
 * Studio · Publish · Composer bridge
 * ─────────────────────────────────────────────────────────────────────────
 * Sits between asset resolution and Graph dispatch. When the scheduled
 * slot's `content_type` is photo/carousel/story but `asset_ids` is empty
 * (the AI planner left it blank, OR the user picked "let AI mint a fresh
 * image"), this helper:
 *
 *   1. Calls `runPostComposer` to mint a new image. Composer reuses
 *      Library assets as references (deliberate selection by the Gemini
 *      director, NOT random) and persists the generated image as a new
 *      `studio_assets` row tagged usage_mode='generated'.
 *   2. Patches the slot row to point at the freshly-generated asset id +
 *      merges any caption / hashtags the director suggested when the
 *      slot didn't already carry them.
 *
 * If the composer says `image_mode='text_only'`, the bridge degrades the
 * slot to a `text` post (no image) but preserves the caption.
 *
 * Razex Xelite — keep this file under 250 lines. Pure orchestration.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { runPostComposer, type ContentType as ComposerContentType } from '../../background-tasks/studio/post-composer/index.js';

// Mirror of the SlotRow shape used by the orchestrator. Kept loose so the
// bridge doesn't import that entire module.
export interface SlotForComposer {
    id: string;
    page_id: string;
    user_id: string;
    content_type: 'text' | 'photo' | 'carousel' | 'story';
    caption: string | null;
    hashtags: string[] | null;
    asset_ids: string[] | null;
}

export type ComposerOutcome =
    | { kind: 'image_minted'; assetIds: string[]; captionMerged: string | null; hashtagsMerged: string[] | null; debug: Record<string, unknown> }
    | { kind: 'text_fallback'; captionMerged: string | null; hashtagsMerged: string[] | null }
    | { kind: 'skipped'; reason: string }
    | { kind: 'failed'; reason: string };

const SLOT_TO_COMPOSER_CT: Record<SlotForComposer['content_type'], ComposerContentType | null> = {
    text: null,            // composer not invoked for text slots
    photo: 'post',
    carousel: 'carousel-frame',
    story: 'story',
};

/**
 * Decide whether the publish path needs to invoke the composer for this
 * slot. Centralized here so the rule is easy to find + future-proof.
 */
export function shouldInvokeComposer(slot: SlotForComposer): boolean {
    if (slot.content_type === 'text') return false;
    // Empty/null asset_ids means "let the AI mint one".
    return !Array.isArray(slot.asset_ids) || slot.asset_ids.length === 0;
}

/**
 * Run the composer and patch the slot row. Returns the outcome so the
 * caller can adjust its dispatch (image -> photo path, text_fallback ->
 * text path, failed -> let the existing fallback in dispatchByType cover
 * us with a text-only post + caption).
 */
export async function maybeMintWithComposer(
    supabase: SupabaseClient,
    slot: SlotForComposer,
): Promise<ComposerOutcome> {
    if (!shouldInvokeComposer(slot)) {
        return { kind: 'skipped', reason: 'slot already has assets or is text' };
    }

    const composerType = SLOT_TO_COMPOSER_CT[slot.content_type];
    if (!composerType) {
        return { kind: 'skipped', reason: `unsupported content_type: ${slot.content_type}` };
    }

    // Hand the slot's caption (or a derived intent) to the composer as
    // its `userIntent` so the director's reference selection is anchored
    // to the user's brief, not random.
    const userIntent =
        slot.caption?.trim() ||
        `Scheduled ${slot.content_type} post for the page's content calendar.`;

    let result;
    try {
        result = await runPostComposer({
            pageId: slot.page_id,
            userId: slot.user_id,
            contentType: composerType,
            userIntent,
            // Razex Xelite — let the director DECIDE between image / text.
            // We honor "text_only" by degrading the slot, not by forcing
            // an image. forceImageMode='auto' keeps that decision-making
            // intact.
            forceImageMode: 'auto',
            maxReferences: 3,
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : 'composer failed';
        console.warn('[publish/composer-bridge] composer threw', message);
        return { kind: 'failed', reason: message };
    }

    // Director chose to ship without an image — degrade the slot to text.
    if (result.imageMode === 'text_only' || !result.assetId) {
        // Still propagate caption + hashtags if the slot didn't have them.
        const captionMerged = slot.caption?.trim() ? null : (result.caption || null);
        const hashtagsMerged = slot.hashtags?.length ? null : (result.hashtags ?? null);
        if (captionMerged || hashtagsMerged) {
            const patch: Record<string, unknown> = {};
            if (captionMerged) patch.caption = captionMerged;
            if (hashtagsMerged) patch.hashtags = hashtagsMerged;
            patch.content_type = 'text';
            patch.updated_at = new Date().toISOString();
            const { error } = await supabase.from('studio_calendar_slots').update(patch).eq('id', slot.id);
            if (error) console.warn('[publish/composer-bridge] text-fallback patch failed', error.message);
        } else {
            // Even when we have nothing new to merge, downgrade the
            // content_type so dispatchByType takes the text path.
            await supabase
                .from('studio_calendar_slots')
                .update({ content_type: 'text', updated_at: new Date().toISOString() })
                .eq('id', slot.id);
        }
        return { kind: 'text_fallback', captionMerged, hashtagsMerged };
    }

    // Image was minted → patch the slot to point at it.
    const newAssetIds = [result.assetId];
    const captionMerged = slot.caption?.trim() ? null : (result.caption || null);
    const hashtagsMerged = slot.hashtags?.length ? null : (result.hashtags ?? null);

    const patch: Record<string, unknown> = {
        asset_ids: newAssetIds,
        updated_at: new Date().toISOString(),
    };
    if (captionMerged) patch.caption = captionMerged;
    if (hashtagsMerged) patch.hashtags = hashtagsMerged;

    const { error } = await supabase.from('studio_calendar_slots').update(patch).eq('id', slot.id);
    if (error) {
        // Patch failed but the asset was minted and persisted — surface
        // the error so the caller can mark the slot failed without
        // stranding the orphan asset.
        console.error('[publish/composer-bridge] slot patch failed', error.message);
        return { kind: 'failed', reason: `slot patch failed: ${error.message}` };
    }

    return {
        kind: 'image_minted',
        assetIds: newAssetIds,
        captionMerged,
        hashtagsMerged,
        debug: {
            taskId: result.debug.taskId,
            durationMs: result.debug.durationMs,
            references: result.references.map((r) => ({ assetId: r.assetId, reason: r.reason })),
            director: result.debug.director,
        },
    };
}
