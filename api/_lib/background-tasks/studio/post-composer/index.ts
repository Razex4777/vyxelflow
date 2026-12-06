/**
 * Studio · Post Composer
 * ─────────────────────────────────────────────────────────────────────────
 * "AI Photoshop" — turns a brand brief + library assets into a polished
 * post / story / ad image (or text-only post) via Gemini director +
 * WaveSpeed Nano Banana 2.
 *
 * Flow:
 *   1. Read brand_kit + niche_profile + asset library (storage.loadPageContext)
 *   2. Ask Gemini director for a structured plan including:
 *        - imageMode  : "image" | "text_only"  (sometimes naked beats imagery)
 *        - prompt     : vivid 1-3 sentence brief for the image model
 *        - aspect_ratio
 *        - 0-3 references from the library
 *        - caption + 0-8 hashtags
 *   3. If imageMode="text_only" or user forced text-only → skip image gen
 *      and return caption + hashtags only.
 *   4. Otherwise call WaveSpeed (1k, async polling, switches to /edit
 *      automatically when references are picked).
 *   5. Persist image as a new studio_assets row tagged usage_mode='generated'.
 *   6. Return the full payload (image URL, prompt, references, debug info).
 *
 * Razex Xelite — orchestration only. Splitting kept director + storage in
 * sibling files so this stays well under 500 lines.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { GEMINI_VISION_MODEL } from '../../../gemini/config.js';
import {
    generateAndWait,
    type WaveSpeedAspectRatio,
} from '../../../services/wavespeed.js';
import {
    runDirector,
    buildContextBlob,
    makeFallbackPlan,
    type DirectorPlan,
    type ImageMode,
} from './director.js';
import {
    buildReferenceUrls,
    loadPageContext,
    persistGeneratedImage,
} from './storage.js';
import type {
    ContentType,
    PostComposerInput,
    PostComposerResult,
} from './types.js';

// Re-export public types so callers don't need to know about the split.
export type { ContentType, PostComposerInput, PostComposerResult } from './types.js';

// ─── Helpers ──────────────────────────────────────────────────────────
function serviceClient(): SupabaseClient {
    return createClient(
        process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
        process.env.SUPABASE_SERVICE_ROLE_KEY || '',
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

const DEFAULT_ASPECT: Record<ContentType, WaveSpeedAspectRatio> = {
    post: '1:1',
    story: '9:16',
    ad: '4:5',
    'carousel-frame': '1:1',
};

function resolveImageMode(plan: DirectorPlan, override: PostComposerInput['forceImageMode']): ImageMode {
    if (override === 'image') return 'image';
    if (override === 'text_only') return 'text_only';
    return plan.imageMode;
}

// ─── Public entry ─────────────────────────────────────────────────────
export async function runPostComposer(input: PostComposerInput): Promise<PostComposerResult> {
    const supabase = serviceClient();
    const t0 = Date.now();
    const maxRefs = Math.min(input.maxReferences ?? 3, 3);

    console.log(
        `[PostComposer] ▶ ${input.contentType} for page ${input.pageId} ` +
        `(intent=${input.userIntent ?? '(none)'}, mode=${input.forceImageMode ?? 'auto'})`,
    );

    // ── 1. Load context
    const ctx = await loadPageContext(supabase, input.pageId, input.referenceAssetIds);

    // ── 2. Director: synthesize prompt + pick references + aspect + caption + hashtags
    const blob = buildContextBlob(ctx, input.contentType, maxRefs);
    let plan = await runDirector(blob, input.userIntent ?? '', input.contentType);
    if (!plan) {
        plan = makeFallbackPlan({
            contentType: input.contentType,
            userIntent: input.userIntent,
            pageName: ctx.pageName,
            preferredTone: ctx.niche.preferred_tone || undefined,
        });
    }

    const imageMode = resolveImageMode(plan, input.forceImageMode);
    const aspectRatio: WaveSpeedAspectRatio = input.forceAspectRatio ?? plan.aspectRatio;

    console.log(
        `[PostComposer] director plan: image_mode=${imageMode} aspect=${aspectRatio} refs=${plan.selectedReferences.length} hashtags=${plan.hashtags.length}`,
    );

    // ── Text-only short-circuit — no Magnific/WaveSpeed call, no asset row.
    if (imageMode === 'text_only') {
        return {
            assetId: null,
            imageUrl: '',
            imageMode: 'text_only',
            prompt: '',
            aspectRatio: DEFAULT_ASPECT[input.contentType],
            caption: plan.caption || input.userIntent || `${ctx.pageName} update`,
            hashtags: plan.hashtags,
            references: [],
            debug: {
                taskId: '',
                durationMs: Date.now() - t0,
                pollCount: 0,
                inferenceMs: null,
                director: { rawPlan: plan.rawPlan, modelUsed: GEMINI_VISION_MODEL },
                providerRaw: { skipped: 'text_only' },
            },
        };
    }

    // ── 3. Sign reference URLs (only when we'll actually call WaveSpeed)
    const { refs, resolved } = await buildReferenceUrls(supabase, plan.selectedReferences, ctx.assets);

    // ── 4. WaveSpeed Nano Banana 2: submit + poll
    const generation = await generateAndWait(
        {
            prompt: plan.prompt,
            aspectRatio,
            resolution: '1k',
            outputFormat: 'png',
            referenceImages: refs.length ? refs : undefined,
        },
        {
            timeoutMs: 120_000,
            pollIntervalMs: 1_500,
            onUpdate: (status, n) => console.log(`[PostComposer] poll #${n} → ${status}`),
        },
    );

    if (!generation.images.length) {
        throw new Error('WaveSpeed completed but returned no images');
    }
    const sourceUrl = generation.images[0];

    // ── 5. Persist image as a new studio asset
    const debug: PostComposerResult['debug'] = {
        taskId: generation.taskId,
        durationMs: generation.durationMs,
        pollCount: generation.pollCount,
        inferenceMs: generation.inferenceMs,
        director: { rawPlan: plan.rawPlan, modelUsed: GEMINI_VISION_MODEL },
        providerRaw: generation.rawFinal ?? null,
    };

    const persisted = await persistGeneratedImage(supabase, {
        pageId: input.pageId,
        userId: input.userId,
        sourceUrl,
        contentType: input.contentType,
        prompt: plan.prompt,
        aspectRatio,
        caption: plan.caption,
        hashtags: plan.hashtags,
        parentAssetIds: resolved.map((r) => r.assetId),
        debug,
    });

    console.log(
        `[PostComposer] ✓ asset ${persisted.assetId} ready in ${Date.now() - t0}ms ` +
        `(inference=${generation.inferenceMs}ms)`,
    );

    return {
        assetId: persisted.assetId,
        imageUrl: persisted.publicUrl,
        imageMode: 'image',
        prompt: plan.prompt,
        aspectRatio,
        caption: plan.caption,
        hashtags: plan.hashtags,
        references: resolved,
        debug,
    };
}
