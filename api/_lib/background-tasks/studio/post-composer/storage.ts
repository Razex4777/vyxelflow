/**
 * Studio · Post Composer · storage helpers
 * ─────────────────────────────────────────────────────────────────────────
 * Two responsibilities:
 *   1. Sign existing library asset URLs so WaveSpeed can fetch them.
 *   2. Download a freshly-rendered image from WaveSpeed's CDN, upload it
 *      into the page's `studio-assets` bucket, and insert a new
 *      `studio_assets` row marking it as `usage_mode='generated'`.
 *
 * Razex Xelite — keep this file under 250 lines. Pure I/O.
 */

import { type SupabaseClient } from '@supabase/supabase-js';
import type { ContentType, PageContext, PostComposerResult } from './types.js';
import type { WaveSpeedAspectRatio } from '../../../services/wavespeed.js';

const STORAGE_BUCKET = 'studio-assets';
const SIGNED_REF_TTL_S = 600;
const PUBLIC_URL_TTL_S = 60 * 60 * 24;
const DOWNLOAD_TIMEOUT_MS = 30_000;

// ─── Sign reference URLs for WaveSpeed ────────────────────────────────
export async function buildReferenceUrls(
    supabase: SupabaseClient,
    selected: Array<{ asset_id: string; reason: string }>,
    pool: PageContext['assets'],
): Promise<{
    refs: string[];
    resolved: Array<{ assetId: string; thumbnailUrl: string; reason: string }>;
}> {
    const refs: string[] = [];
    const resolved: Array<{ assetId: string; thumbnailUrl: string; reason: string }> = [];

    for (const sel of selected.slice(0, 3)) {
        const asset = pool.find((a) => a.id === sel.asset_id);
        if (!asset || asset.type !== 'image' || !asset.storage_key) continue;
        const bucket = asset.storage_bucket || STORAGE_BUCKET;
        const { data, error } = await supabase.storage.from(bucket).createSignedUrl(asset.storage_key, SIGNED_REF_TTL_S);
        if (error || !data?.signedUrl) {
            console.warn('[PostComposer] could not sign reference', sel.asset_id, error?.message);
            continue;
        }
        refs.push(data.signedUrl);
        resolved.push({ assetId: asset.id, thumbnailUrl: asset.thumbnail_url || data.signedUrl, reason: sel.reason });
    }
    return { refs, resolved };
}

// ─── Download generation result + upload to Supabase Storage ──────────
export async function persistGeneratedImage(
    supabase: SupabaseClient,
    input: {
        pageId: string;
        userId: string;
        sourceUrl: string;
        contentType: ContentType;
        prompt: string;
        aspectRatio: WaveSpeedAspectRatio;
        caption: string;
        hashtags: string[];
        parentAssetIds: string[];
        debug: PostComposerResult['debug'];
    },
): Promise<{ assetId: string; publicUrl: string; storageKey: string; mimeType: string; sizeBytes: number }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
    let bytes: Uint8Array;
    let mime = 'image/png';
    try {
        const res = await fetch(input.sourceUrl, { signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) throw new Error(`download failed (${res.status})`);
        const blobMime = res.headers.get('content-type');
        if (blobMime?.startsWith('image/')) mime = blobMime.split(';')[0].trim();
        const buf = await res.arrayBuffer();
        bytes = new Uint8Array(buf);
    } catch (err) {
        clearTimeout(timeout);
        throw new Error(`generated image download failed: ${err instanceof Error ? err.message : err}`);
    }

    const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
    const storageKey = `${input.userId}/${input.pageId}/generated/${Date.now()}_${input.contentType}.${ext}`;

    const { error: uploadErr } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(storageKey, bytes, { contentType: mime, upsert: false });
    if (uploadErr) throw new Error(`storage upload failed: ${uploadErr.message}`);

    // Razex Xelite — the bucket is private, so a signed URL was used here
    // before. That URL expires (TTL ≈ 24h) and would be baked into the
    // `thumbnail_url` column forever. Switch to storing the storage key
    // only and let the read path mint a fresh signed URL on demand. Frontend
    // helpers that read `thumbnail_url` already fall back to a getter.
    const thumbnailUrl: string | null = null;

    const { data: row, error: insertErr } = await supabase
        .from('studio_assets')
        .insert({
            page_id: input.pageId,
            user_id: input.userId,
            type: 'image',
            mime_type: mime,
            file_size_bytes: bytes.byteLength,
            storage_key: storageKey,
            storage_bucket: STORAGE_BUCKET,
            thumbnail_url: thumbnailUrl,
            // Razex Xelite — ISO 8601 keeps titles stable across server
            // locales / deployments. Was `toLocaleString()` which produced
            // wildly different formats per region.
            title: `AI ${input.contentType} · ${new Date().toISOString()}`,
            description: input.caption,
            ai_summary: input.prompt,
            hashtags: input.hashtags,
            usage_mode: 'generated',
            parent_asset_id: input.parentAssetIds[0] ?? null,
            generation_meta: {
                content_type: input.contentType,
                prompt: input.prompt,
                aspect_ratio: input.aspectRatio,
                caption: input.caption,
                hashtags: input.hashtags,
                parent_asset_ids: input.parentAssetIds,
                provider: 'wavespeed',
                model: 'google/nano-banana-2',
                resolution: '1k',
                debug: input.debug,
            },
            status: 'ready',
        })
        .select('id')
        .single();
    if (insertErr || !row) {
        throw new Error(`asset row insert failed: ${insertErr?.message || 'unknown'}`);
    }

    // Mint a one-shot signed URL for the immediate caller (the post-composer
    // uses it to feed the publish endpoint). It's NOT stored in the DB.
    // Razex Xelite — if signing fails the row exists but the caller has no
    // usable URL, so throw with full context. The bucket cleanup is left
    // to a future "orphan sweeper" — failing here matters more than
    // creating an orphan row that the user can re-link.
    const { data: signed, error: signErr } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(storageKey, PUBLIC_URL_TTL_S);
    if (signErr || !signed?.signedUrl) {
        throw new Error(
            `signed URL generation failed for asset ${row.id} ` +
            `(storageKey=${storageKey}): ${signErr?.message || 'no signedUrl returned'}`,
        );
    }
    const publicUrl = signed.signedUrl;

    return { assetId: row.id, publicUrl, storageKey, mimeType: mime, sizeBytes: bytes.byteLength };
}

/** Pull all the page-level context the director needs in one round trip. */
export async function loadPageContext(
    supabase: SupabaseClient,
    pageId: string,
    referenceAssetIds: string[] | undefined,
): Promise<PageContext> {
    const [pageRes, brandRes, nicheRes, assetsRes] = await Promise.all([
        supabase.from('facebook_pages').select('page_name').eq('page_id', pageId).maybeSingle(),
        supabase.from('studio_brand_kit').select('*').eq('page_id', pageId).maybeSingle(),
        supabase.from('studio_niche_profile').select('*').eq('page_id', pageId).maybeSingle(),
        (() => {
            let q = supabase
                .from('studio_assets')
                .select('id, type, title, description, topic, tone, lifecycle, used_count, thumbnail_url, storage_key, storage_bucket, mime_type, status')
                .eq('page_id', pageId)
                .eq('status', 'ready')
                .in('type', ['image', 'video']);
            if (referenceAssetIds?.length) q = q.in('id', referenceAssetIds);
            return q.limit(50);
        })(),
    ]);

    return {
        pageName: pageRes.data?.page_name ?? 'this page',
        brandKit: brandRes.data ?? {},
        niche: nicheRes.data ?? {},
        assets: (assetsRes.data ?? []) as PageContext['assets'],
    };
}
