/**
 * Studio · Publish · Asset resolver
 * ─────────────────────────────────────────────────────────────────────────
 * Turns a slot's `asset_ids[]` into URLs Facebook Graph can fetch over the
 * public internet. Library assets live in the `studio-assets` bucket with
 * RLS, so we mint short-lived signed URLs (1h TTL) — long enough for the
 * Graph upload to complete, short enough that the URLs aren't a leak.
 *
 * Razex Xelite — pure I/O. No Graph calls here.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

const STORAGE_BUCKET = 'studio-assets';
const SIGNED_URL_TTL_S = 60 * 60; // 1 hour — Graph fetches finish within seconds

export interface ResolvedAsset {
    id: string;
    type: 'image' | 'video' | 'audio' | 'document' | 'text' | 'link' | 'hashtag_set' | string;
    /** Public-fetchable URL (signed) — only set for storage-backed types. */
    publicUrl: string | null;
    /** Stable storage key for usage tracking. */
    storageKey: string | null;
    /** Inline content for text/link/hashtag_set assets. */
    content: string | null;
    linkUrl: string | null;
    title: string | null;
    aiSummary: string | null;
}

/**
 * Resolve a slot's asset_ids to fetchable URLs + inline content. Missing
 * or unauthorized assets are silently dropped — the caller should check
 * `resolved.length` against the input length to detect partial failures.
 */
export async function resolveSlotAssets(
    supabase: SupabaseClient,
    pageId: string,
    assetIds: string[],
): Promise<ResolvedAsset[]> {
    if (!assetIds.length) return [];

    const { data, error } = await supabase
        .from('studio_assets')
        .select('id, type, storage_key, storage_bucket, content, link_url, title, ai_summary, status')
        .in('id', assetIds)
        .eq('page_id', pageId)
        .eq('status', 'ready');

    if (error || !data) {
        console.error('[publish/asset-resolver] fetch failed', error?.message);
        return [];
    }

    // Preserve the original order from the slot — Graph carousels are
    // order-sensitive and the user's intent should be honored.
    const byId = new Map<string, typeof data[number]>();
    for (const row of data) byId.set(row.id, row);

    const out: ResolvedAsset[] = [];
    for (const id of assetIds) {
        const row = byId.get(id);
        if (!row) continue;

        let publicUrl: string | null = null;
        if (row.storage_key) {
            const bucket = row.storage_bucket || STORAGE_BUCKET;
            const { data: signed, error: signErr } = await supabase
                .storage
                .from(bucket)
                .createSignedUrl(row.storage_key, SIGNED_URL_TTL_S);
            if (signErr) {
                console.warn(`[publish/asset-resolver] sign failed for ${id}`, signErr.message);
            } else {
                publicUrl = signed?.signedUrl ?? null;
            }
        }

        out.push({
            id: row.id,
            type: row.type,
            publicUrl,
            storageKey: row.storage_key,
            content: row.content ?? null,
            linkUrl: row.link_url ?? null,
            title: row.title ?? null,
            aiSummary: row.ai_summary ?? null,
        });
    }

    return out;
}

/**
 * Bump used_count + last_used_at on every asset that just got published.
 * Fire-and-forget from the publish path — if it fails the post is still
 * live, we just lose freshness signal for the next plan.
 */
export async function markAssetsUsed(
    supabase: SupabaseClient,
    assetIds: string[],
): Promise<void> {
    if (!assetIds.length) return;
    try {
        const now = new Date().toISOString();
        // Postgres has no atomic increment via the JS client without RPC;
        // do a select-then-update batch. Tiny lists, fine.
        const { data } = await supabase
            .from('studio_assets')
            .select('id, used_count')
            .in('id', assetIds);
        if (!data) return;
        await Promise.all(
            data.map((row) => supabase
                .from('studio_assets')
                .update({ used_count: (row.used_count ?? 0) + 1, last_used_at: now })
                .eq('id', row.id),
            ),
        );
    } catch (err) {
        console.warn('[publish/asset-resolver] markAssetsUsed failed', err instanceof Error ? err.message : err);
    }
}
