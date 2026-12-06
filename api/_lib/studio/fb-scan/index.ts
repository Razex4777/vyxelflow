/**
 * Studio · fb-scan · Orchestrator
 * ─────────────────────────────────────────────────────────────────────────
 * POST /api/utils?action=studio-scan-fb-page
 *
 * Razex Xelite — runs synchronously inside the request so analysis lands
 * before the function returns. No fire-and-forget background promises
 * (those die when Vercel kills the function). Each post is its own unit
 * of work; we run posts in parallel batches of POST_PARALLELISM.
 */

import type { VercelRequest } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { fetchPagePosts, extractMediaFromPost, type FbPost, type FbMediaRef } from './graph.js';
import { downloadAndStoreMedia, STORAGE_BUCKET } from './storage.js';
import { analyzePostMedia, type PostAnalysisResult, type MediaInput } from './post-analyzer.js';

type HandlerResult = { status: number; data: unknown };

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 50;
const POST_PARALLELISM = 3; // process up to 3 posts at a time

// ─── Auth + Supabase plumbing ─────────────────────────────────────────
function getSupabaseUrl(): string {
    return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}
function getSupabaseAnonKey(): string {
    return process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
}
function getSupabaseServiceKey(): string {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

function serviceClient(): SupabaseClient {
    return createClient(getSupabaseUrl(), getSupabaseServiceKey(), {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}

async function verifyJwt(req: VercelRequest): Promise<{ userId: string } | { error: string; status: number }> {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return { error: 'Missing Authorization header', status: 401 };
    const jwt = authHeader.slice('Bearer '.length).trim();
    if (!jwt) return { error: 'Invalid Authorization header', status: 401 };
    const supabaseAnon = createClient(getSupabaseUrl(), getSupabaseAnonKey(), { auth: { persistSession: false } });
    const { data, error } = await supabaseAnon.auth.getUser(jwt);
    if (error || !data.user) return { error: 'Unauthorized', status: 401 };
    return { userId: data.user.id };
}

// ─── Per-post import (download + analyze + insert) ───────────────────
interface PostImportOutcome {
    imagesImported: number;
    videosImported: number;
    textsImported: number;
    failedMedia: number;
    analyzed: boolean;
}

async function importPost(
    supabase: SupabaseClient,
    post: FbPost,
    pageId: string,
    userId: string,
): Promise<PostImportOutcome> {
    const result: PostImportOutcome = {
        imagesImported: 0,
        videosImported: 0,
        textsImported: 0,
        failedMedia: 0,
        analyzed: false,
    };

    const mediaRefs: FbMediaRef[] = extractMediaFromPost(post);
    const message = (post.message ?? '').trim();
    const createdDate = post.created_time?.slice(0, 10) ?? 'recent';

    // Download every media into Supabase Storage in parallel.
    const downloads = await Promise.all(
        mediaRefs.map(async (ref) => {
            const stored = await downloadAndStoreMedia(supabase, {
                sourceUrl: ref.url,
                kind: ref.kind,
                pageId,
                userId,
                refId: ref.refId,
            });
            return { ref, stored };
        }),
    );

    const succeeded = downloads.filter((d) => d.stored !== null) as Array<{
        ref: FbMediaRef;
        stored: NonNullable<(typeof downloads)[number]['stored']>;
    }>;
    result.failedMedia = downloads.length - succeeded.length;

    // Run a SINGLE Gemini call for every media in this post.
    // Razex Xelite — for albums with > 6 media, only feed the first 6
    // representative items to Gemini (still ONE call). All media in the
    // post share the same topic/tone/lifecycle anyway, so analyzing the
    // first half is fine; tags propagate to every sibling. This avoids
    // 12-image prompts that timeout or trigger response truncation.
    const MAX_MEDIA_PER_GEMINI_CALL = 6;
    let analysis: PostAnalysisResult | null = null;
    if (succeeded.length > 0) {
        const sample = succeeded.slice(0, MAX_MEDIA_PER_GEMINI_CALL);
        const mediaInputs: MediaInput[] = sample.map((d) => ({
            refId: d.ref.refId,
            kind: d.ref.kind,
            bytes: d.stored.bytes,
            mimeType: d.stored.mime,
        }));
        analysis = await analyzePostMedia(mediaInputs, message || null);
        result.analyzed = analysis !== null;
    }

    // Per-media tag lookup.
    const tagsByRef = new Map<string, { description: string; dominantColors: string[] }>();
    for (const m of analysis?.media ?? []) {
        tagsByRef.set(m.refId, { description: m.description, dominantColors: m.dominantColors });
    }

    // Insert one studio_assets row per stored media.
    for (const { ref, stored } of succeeded) {
        const tags = tagsByRef.get(ref.refId);
        const { error } = await supabase.from('studio_assets').insert({
            page_id: pageId,
            user_id: userId,
            type: ref.kind,
            storage_key: stored.storageKey,
            storage_bucket: STORAGE_BUCKET,
            mime_type: stored.mime,
            file_size_bytes: stored.sizeBytes,
            source_fb_post_id: ref.refId,
            title: `Imported from FB · ${createdDate}`,
            description: tags?.description || (message ? message.slice(0, 500) : null),
            ai_summary: message ? message.slice(0, 800) : null,
            topic: analysis?.topic ?? [],
            tone: analysis?.tone ?? [],
            lifecycle: analysis?.lifecycle ?? 'evergreen',
            dominant_colors: tags?.dominantColors ?? [],
            usage_mode: 'direct',
            // Razex Xelite — flip straight to ready, even when Gemini
            // returns null. The row is usable; the user can edit tags
            // manually. This is the bug that left rows stuck "Analyzing".
            status: 'ready',
            analysis_error: tags ? null : 'analyzer skipped',
        });
        if (error) {
            console.warn('[fb-scan] insert failed', ref.refId, error.message);
            result.failedMedia += 1;
            continue;
        }
        if (ref.kind === 'image') result.imagesImported += 1;
        else result.videosImported += 1;
    }

    // Pure text post (no media at all) → preserve caption as a text asset.
    if (mediaRefs.length === 0 && message) {
        const { error } = await supabase.from('studio_assets').insert({
            page_id: pageId,
            user_id: userId,
            type: 'text',
            content: message.slice(0, 4000),
            source_fb_post_id: post.id,
            title: `FB post · ${createdDate}`,
            usage_mode: 'direct',
            status: 'ready',
        });
        if (error) console.warn('[fb-scan] text insert failed', post.id, error.message);
        else result.textsImported += 1;
    }

    return result;
}

// ─── Run posts in capped-parallel batches ────────────────────────────
async function runInBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const out: R[] = [];
    for (let i = 0; i < items.length; i += size) {
        const slice = items.slice(i, i + size);
        const results = await Promise.all(slice.map(fn));
        out.push(...results);
    }
    return out;
}

// ─── Public entry point ──────────────────────────────────────────────
export async function handleStudioScanFbPage(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const { pageId, limit } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof pageId !== 'string' || !pageId.trim()) {
        return { status: 400, data: { error: 'pageId required' } };
    }

    const supabase = serviceClient();

    const { data: pageRow } = await supabase
        .from('facebook_pages')
        .select('user_id, access_token')
        .eq('page_id', pageId)
        .maybeSingle();
    if (!pageRow) return { status: 404, data: { error: 'page not found' } };
    if (pageRow.user_id !== auth.userId) return { status: 403, data: { error: 'Forbidden' } };
    if (!pageRow.access_token) {
        return { status: 400, data: { error: 'Page access token missing — reconnect this page' } };
    }

    const requested = typeof limit === 'number' && Number.isFinite(limit) ? Math.floor(limit) : DEFAULT_LIMIT;
    const safeLimit = Math.max(5, Math.min(MAX_LIMIT, requested));

    const posts = await fetchPagePosts(pageId, pageRow.access_token, safeLimit);
    if (posts.length === 0) {
        return {
            status: 200,
            data: {
                summary: { imported: 0, imagesImported: 0, videosImported: 0, textsImported: 0, skippedDuplicates: 0, failed: 0, postsAnalyzed: 0 },
                message: 'No posts returned by Facebook.',
            },
        };
    }

    // Build the dedupe set against every ref_id this post could produce.
    // We flatten: for albums the ref ids are postId__0, postId__1, ...
    const candidateRefIds = new Set<string>();
    for (const post of posts) {
        const refs = extractMediaFromPost(post);
        if (refs.length === 0) candidateRefIds.add(post.id);
        for (const r of refs) candidateRefIds.add(r.refId);
    }
    const { data: existingRows } = await supabase
        .from('studio_assets')
        .select('source_fb_post_id')
        .eq('page_id', pageId)
        .in('source_fb_post_id', Array.from(candidateRefIds));
    const importedRefIds = new Set<string>(
        (existingRows ?? [])
            .map((r) => r.source_fb_post_id)
            .filter((id): id is string => typeof id === 'string'),
    );

    // Filter to posts that still have at least one un-imported ref. Fully
    // imported posts are counted as duplicates and skipped.
    const summary = {
        imported: 0,
        imagesImported: 0,
        videosImported: 0,
        textsImported: 0,
        skippedDuplicates: 0,
        failed: 0,
        postsAnalyzed: 0,
    };
    const postsToProcess: FbPost[] = [];
    for (const post of posts) {
        const refs = extractMediaFromPost(post);
        const ids = refs.length === 0 ? [post.id] : refs.map((r) => r.refId);
        const allImported = ids.every((id) => importedRefIds.has(id));
        if (allImported) summary.skippedDuplicates += 1;
        else postsToProcess.push(post);
    }

    if (postsToProcess.length === 0) {
        return {
            status: 200,
            data: { summary, message: 'Everything was already in your library.' },
        };
    }

    // Process in parallel batches.
    const outcomes = await runInBatches(postsToProcess, POST_PARALLELISM, (post) =>
        importPost(supabase, post, pageId, auth.userId),
    );
    for (const o of outcomes) {
        summary.imagesImported += o.imagesImported;
        summary.videosImported += o.videosImported;
        summary.textsImported += o.textsImported;
        summary.failed += o.failedMedia;
        if (o.analyzed) summary.postsAnalyzed += 1;
    }
    summary.imported = summary.imagesImported + summary.videosImported + summary.textsImported;

    return { status: 200, data: { summary } };
}
