/**
 * Studio · Post Composer · shared types
 * ─────────────────────────────────────────────────────────────────────────
 * Tiny module so director.ts, storage.ts and index.ts can import the same
 * shape without circular deps. No logic here.
 *
 * Razex Xelite — keep this file under 100 lines.
 */

import type { WaveSpeedAspectRatio } from '../../../services/wavespeed.js';

export type ContentType = 'post' | 'story' | 'ad' | 'carousel-frame';

export interface PostComposerInput {
    pageId: string;
    userId: string;
    contentType: ContentType;
    /** Free-form hint from the user / scheduler (e.g. "weekend promo"). */
    userIntent?: string;
    /** If provided, only these asset ids are eligible as references. */
    referenceAssetIds?: string[];
    /** Cap on how many references the AI may pick (max 3). Default 3. */
    maxReferences?: number;
    /** Override the AI's chosen aspect ratio. Useful for the Preview UI. */
    forceAspectRatio?: WaveSpeedAspectRatio;
    /**
     * Override the AI's choice of "image" vs "text_only".
     *   'auto'      → director decides (default)
     *   'image'     → force image generation
     *   'text_only' → skip image generation entirely
     */
    forceImageMode?: 'auto' | 'image' | 'text_only';
}

export interface PostComposerResult {
    assetId: string | null;
    /** Empty string when imageMode = 'text_only'. */
    imageUrl: string;
    imageMode: 'image' | 'text_only';
    prompt: string;
    aspectRatio: WaveSpeedAspectRatio;
    caption: string;
    hashtags: string[];
    references: Array<{ assetId: string; thumbnailUrl: string; reason: string }>;
    debug: {
        taskId: string;
        durationMs: number;
        pollCount: number;
        inferenceMs: number | null;
        director: { rawPlan: string; modelUsed: string };
        providerRaw?: unknown;
    };
}

export interface PageContext {
    pageName: string;
    brandKit: {
        primary_color?: string | null;
        secondary_color?: string | null;
        accent_color?: string | null;
        brand_voice?: string | null;
        do_phrases?: string[] | null;
        dont_phrases?: string[] | null;
    };
    niche: {
        niche?: string | null;
        primary_topics?: string[] | null;
        preferred_tone?: string | null;
        language?: string | null;
        notes?: string | null;
    };
    assets: Array<{
        id: string;
        type: string;
        title: string | null;
        description: string | null;
        topic: string[] | null;
        tone: string[] | null;
        lifecycle: string | null;
        used_count: number | null;
        thumbnail_url: string | null;
        storage_key: string | null;
        storage_bucket: string | null;
        mime_type: string | null;
    }>;
}
