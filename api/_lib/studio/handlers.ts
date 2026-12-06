/**
 * Studio · API Handlers (consolidated under /api/utils)
 * ─────────────────────────────────────────────────────────────────────────
 * Each exported function is a self-contained handler that the main
 * `/api/utils.ts` router dispatches to via `?action=studio-*`. They share
 * the verifyAuth + Supabase helpers from utils.ts but live here so the
 * router stays compact.
 *
 * Razex Xelite — keep this file under 500 lines. If it grows, split per
 * resource (assets/, calendar/, etc.) and re-export from a barrel.
 */

import type { VercelRequest } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import { runAssetAnalyzer } from '../background-tasks/studio/asset-analyzer/index.js';
import { runLinkAnalyzer } from '../background-tasks/studio/link-analyzer/index.js';
import { runPublishForSlot, publishWithIdempotency } from './publish/index.js';
import { loadStudioSettings } from './settings-loader.js';

// ─── Helpers ──────────────────────────────────────────────────────────
type HandlerResult = { status: number; data: unknown };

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

async function verifyJwtAuth(req: VercelRequest): Promise<{ userId: string } | { error: string; status: number }> {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return { error: 'Missing Authorization header', status: 401 };
    const jwt = authHeader.slice('Bearer '.length).trim();
    if (!jwt) return { error: 'Invalid Authorization header', status: 401 };
    const supabaseAnon = createClient(getSupabaseUrl(), getSupabaseAnonKey(), { auth: { persistSession: false } });
    const { data, error } = await supabaseAnon.auth.getUser(jwt);
    if (error || !data.user) return { error: 'Unauthorized', status: 401 };
    return { userId: data.user.id };
}

async function verifyPageOwnership(userId: string, pageId: string): Promise<boolean> {
    const { data, error } = await serviceClient()
        .from('facebook_pages')
        .select('user_id')
        .eq('page_id', pageId)
        .maybeSingle();
    return !error && !!data && data.user_id === userId;
}

function parseQuery(value: unknown): string | null {
    if (typeof value === 'string' && value.trim()) return value.trim();
    return null;
}

// ─── studio-list-assets ───────────────────────────────────────────────
// GET /api/utils?action=studio-list-assets&pageId=...
export async function handleStudioListAssets(req: VercelRequest): Promise<HandlerResult> {
    const pageId = parseQuery(req.query.pageId);
    if (!pageId) return { status: 400, data: { error: 'Missing pageId' } };

    const auth = await verifyJwtAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    if (!(await verifyPageOwnership(auth.userId, pageId))) {
        return { status: 403, data: { error: 'Forbidden' } };
    }

    const supabase = serviceClient();
    const { data, error } = await supabase
        .from('studio_assets')
        .select('id, type, title, description, ai_summary, thumbnail_url, content, link_url, link_preview, hashtags, lifecycle, topic, tone, used_count, last_used_at, status, mime_type, file_size_bytes, created_at, storage_key, storage_bucket')
        .eq('page_id', pageId)
        .order('created_at', { ascending: false })
        .limit(200);

    if (error) return { status: 500, data: { error: error.message } };

    // Razex Xelite — `thumbnail_url` is null for FB-imported assets and
    // for any media row whose stored signed URL has expired. Mint a
    // fresh ~1h signed URL on read for every image / video that has a
    // storage_key. Sign requests run in parallel; failures are non-fatal.
    const SIGN_TTL_S = 60 * 60; // 1 hour
    const rows = data ?? [];
    const mediaRows = rows.filter(
        (r) => (r.type === 'image' || r.type === 'video') && r.storage_key,
    );
    const signedMap = new Map<string, string>();
    if (mediaRows.length > 0) {
        const signs = await Promise.all(
            mediaRows.map(async (r) => {
                const bucket = r.storage_bucket || 'studio-assets';
                const { data: sig } = await supabase.storage
                    .from(bucket)
                    .createSignedUrl(r.storage_key as string, SIGN_TTL_S);
                return [r.id as string, sig?.signedUrl ?? null] as const;
            }),
        );
        for (const [id, url] of signs) if (url) signedMap.set(id, url);
    }

    // Strip storage_key / storage_bucket from the response (internal-only)
    // and inject the fresh signed url onto thumbnail_url so the existing
    // <img> path keeps working.
    const assets = rows.map((r) => {
        const { storage_key: _sk, storage_bucket: _sb, ...rest } = r as Record<string, unknown>;
        const fresh = signedMap.get(r.id as string);
        return fresh ? { ...rest, thumbnail_url: fresh } : rest;
    });

    return { status: 200, data: { assets } };
}

// ─── studio-create-upload-url ─────────────────────────────────────────
// POST /api/utils?action=studio-create-upload-url
// body: { pageId, type, mimeType, sizeBytes, fileName }
//
// Returns a signed Supabase Storage URL the browser can PUT directly to,
// PLUS a placeholder studio_assets row in `analyzing` status. After upload
// finishes, the client calls studio-finalize-asset which kicks off the
// analyzer.
export async function handleStudioCreateUploadUrl(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwtAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const { pageId, type, mimeType, sizeBytes, fileName } = (req.body ?? {}) as Record<string, unknown>;
    if (!pageId || typeof pageId !== 'string') return { status: 400, data: { error: 'pageId required' } };
    if (!type || typeof type !== 'string') return { status: 400, data: { error: 'type required' } };
    if (!mimeType || typeof mimeType !== 'string') return { status: 400, data: { error: 'mimeType required' } };
    if (typeof sizeBytes !== 'number') return { status: 400, data: { error: 'sizeBytes required' } };

    if (!(await verifyPageOwnership(auth.userId, pageId))) {
        return { status: 403, data: { error: 'Forbidden' } };
    }

    const ALLOWED = new Set(['video', 'image', 'audio', 'document']);
    if (!ALLOWED.has(type)) return { status: 400, data: { error: 'unsupported asset type' } };

    const safeName = (typeof fileName === 'string' ? fileName : 'asset')
        .replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const objectKey = `${auth.userId}/${pageId}/${Date.now()}_${safeName}`;

    const supabase = serviceClient();

    // Insert placeholder row first so we get an id
    const { data: row, error: insertErr } = await supabase
        .from('studio_assets')
        .insert({
            page_id: pageId,
            user_id: auth.userId,
            type,
            mime_type: mimeType,
            file_size_bytes: sizeBytes,
            storage_key: objectKey,
            storage_bucket: 'studio-assets',
            status: 'analyzing',
        })
        .select('id')
        .single();

    if (insertErr || !row) {
        return { status: 500, data: { error: insertErr?.message || 'failed to create asset row' } };
    }

    // Create a signed UPLOAD URL. The signed URL contract Supabase returns
    // is a one-shot PUT URL valid for the configured TTL.
    const { data: signed, error: signErr } = await supabase
        .storage
        .from('studio-assets')
        .createSignedUploadUrl(objectKey);

    if (signErr || !signed) {
        // rollback the row so the asset list stays clean
        await supabase.from('studio_assets').delete().eq('id', row.id);
        return { status: 500, data: { error: signErr?.message || 'failed to sign upload url' } };
    }

    return {
        status: 200,
        data: {
            assetId: row.id,
            uploadUrl: signed.signedUrl,
            uploadToken: signed.token,
            storageKey: objectKey,
        },
    };
}

// ─── studio-finalize-asset ────────────────────────────────────────────
// POST /api/utils?action=studio-finalize-asset
// body: { assetId }
// Triggers the asset-analyzer task and updates the row.
export async function handleStudioFinalizeAsset(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwtAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const { assetId } = (req.body ?? {}) as Record<string, unknown>;
    if (!assetId || typeof assetId !== 'string') return { status: 400, data: { error: 'assetId required' } };

    const supabase = serviceClient();
    const { data: asset, error: fetchErr } = await supabase
        .from('studio_assets')
        .select('id, page_id, user_id, storage_key, mime_type, type, status')
        .eq('id', assetId)
        .maybeSingle();

    if (fetchErr || !asset) return { status: 404, data: { error: 'asset not found' } };
    if (asset.user_id !== auth.userId) return { status: 403, data: { error: 'Forbidden' } };

    // Honor the page's `auto_analyze_on_upload` setting. When false the
    // user wants to manage tags themselves — flip the row straight to
    // `ready` and skip the Gemini call.
    // Razex Xelite — `auto_extract_text_from_pdfs` rides the same flag for
    // documents because the PDF extractor lives inside runAssetAnalyzer.
    const settings = await loadStudioSettings(asset.page_id);
    const isPdfDoc = asset.type === 'document' && asset.mime_type === 'application/pdf';
    const skipAnalyzer =
        !settings.auto_analyze_on_upload ||
        (isPdfDoc && !settings.auto_extract_text_from_pdfs);

    if (skipAnalyzer) {
        await serviceClient()
            .from('studio_assets')
            .update({ status: 'ready', analysis_error: null })
            .eq('id', asset.id);
        return { status: 200, data: { success: true, assetId: asset.id, analyzerSkipped: true } };
    }

    // Fire-and-forget analyzer (it updates the row itself)
    runAssetAnalyzer({
        assetId: asset.id,
        pageId: asset.page_id,
        storageKey: asset.storage_key,
        storageBucket: 'studio-assets',
        mimeType: asset.mime_type,
        assetType: asset.type,
    }).catch((err) => console.error('[studio-finalize-asset] analyzer failed', err));

    return { status: 200, data: { success: true, assetId: asset.id } };
}

// ─── studio-create-text-asset ─────────────────────────────────────────
// POST /api/utils?action=studio-create-text-asset
// body: { pageId, kind: 'text'|'link'|'hashtag_set', content, linkUrl, hashtags, title }
export async function handleStudioCreateTextAsset(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwtAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const { pageId, kind, content, linkUrl, hashtags, title } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof pageId !== 'string') return { status: 400, data: { error: 'pageId required' } };
    if (!(await verifyPageOwnership(auth.userId, pageId))) return { status: 403, data: { error: 'Forbidden' } };

    const validKinds = new Set(['text', 'link', 'hashtag_set']);
    if (typeof kind !== 'string' || !validKinds.has(kind)) {
        return { status: 400, data: { error: 'invalid kind' } };
    }

    const insertPayload: Record<string, unknown> = {
        page_id: pageId,
        user_id: auth.userId,
        type: kind,
        title: typeof title === 'string' ? title.slice(0, 200) : null,
        // Link assets get analyzed; text/hashtag assets are immediately ready.
        status: kind === 'link' ? 'analyzing' : 'ready',
    };
    if (kind === 'text' && typeof content === 'string') insertPayload.content = content.slice(0, 4000);
    if (kind === 'link' && typeof linkUrl === 'string') insertPayload.link_url = linkUrl.slice(0, 2000);
    if (kind === 'hashtag_set' && Array.isArray(hashtags)) {
        insertPayload.hashtags = hashtags.filter((h) => typeof h === 'string').slice(0, 50);
    }

    const { data, error } = await serviceClient()
        .from('studio_assets')
        .insert(insertPayload)
        .select('id, type, title, content, link_url, hashtags, status, created_at')
        .single();

    if (error || !data) return { status: 500, data: { error: error?.message || 'create failed' } };

    // Fire-and-forget: when the user adds a link, immediately analyze the
    // target page via vyxel_read_page → Gemini so the row gets enriched
    // with description / tags / thumbnail without blocking the response.
    if (kind === 'link' && typeof linkUrl === 'string') {
        runLinkAnalyzer({
            assetId: data.id,
            userId: auth.userId,
            pageId,
            linkUrl: linkUrl.slice(0, 2000),
            userTitle: typeof title === 'string' ? title : null,
        }).catch((err) => console.error('[studio-create-text-asset] link analyzer failed', err));
    }

    return { status: 200, data: { asset: data } };
}

// ─── studio-delete-asset ──────────────────────────────────────────────
// DELETE /api/utils?action=studio-delete-asset
// body: { assetId }
export async function handleStudioDeleteAsset(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwtAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const { assetId } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof assetId !== 'string') return { status: 400, data: { error: 'assetId required' } };

    const supabase = serviceClient();
    const { data: asset, error: fetchErr } = await supabase
        .from('studio_assets')
        .select('id, user_id, storage_key, storage_bucket')
        .eq('id', assetId)
        .maybeSingle();
    if (fetchErr || !asset) return { status: 404, data: { error: 'asset not found' } };
    if (asset.user_id !== auth.userId) return { status: 403, data: { error: 'Forbidden' } };

    if (asset.storage_key) {
        const { error: removeErr } = await supabase.storage
            .from(asset.storage_bucket || 'studio-assets')
            .remove([asset.storage_key]);
        if (removeErr) {
            // Razex Xelite — was a fire-and-forget. If storage delete
            // fails we'd orphan the file in the bucket AND drop the row,
            // permanently losing the link. Abort so the user can retry.
            console.error('[studio-delete-asset] storage remove failed', {
                assetId,
                storage_key: asset.storage_key,
                bucket: asset.storage_bucket,
                message: removeErr.message,
            });
            return {
                status: 500,
                data: { error: `Failed to remove file from storage: ${removeErr.message}` },
            };
        }
    }
    const { error: dbErr } = await supabase.from('studio_assets').delete().eq('id', assetId);
    if (dbErr) return { status: 500, data: { error: dbErr.message } };

    return { status: 200, data: { success: true } };
}

// ─── studio-list-slots ────────────────────────────────────────────────
// GET /api/utils?action=studio-list-slots&pageId=...&monthStart=YYYY-MM-DD
export async function handleStudioListSlots(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwtAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const pageId = parseQuery(req.query.pageId);
    const monthStart = parseQuery(req.query.monthStart);
    if (!pageId) return { status: 400, data: { error: 'Missing pageId' } };
    if (!(await verifyPageOwnership(auth.userId, pageId))) return { status: 403, data: { error: 'Forbidden' } };

    let q = serviceClient()
        .from('studio_calendar_slots')
        .select('id, scheduled_at, scheduled_date, content_type, status, caption, hashtags, asset_ids, source, auto_publish, publish_mode, fb_post_id, published_at, failure_reason')
        .eq('page_id', pageId)
        .order('scheduled_at', { ascending: true });

    if (monthStart) {
        const start = new Date(monthStart);
        if (!Number.isNaN(start.getTime())) {
            const end = new Date(start);
            end.setMonth(end.getMonth() + 1);
            q = q.gte('scheduled_at', start.toISOString()).lt('scheduled_at', end.toISOString());
        }
    }

    const { data, error } = await q;
    if (error) return { status: 500, data: { error: error.message } };
    return { status: 200, data: { slots: data ?? [] } };
}

// ─── studio-publish ───────────────────────────────────────────────────
// POST /api/utils?action=studio-publish
// Auth: Bearer <STUDIO_PUBLISH_SHARED_SECRET> from the edge-content-scheduler
// Worker. NO Supabase JWT — this endpoint is internal-only.
//
// Body: { slot_id }
//
// Phase 3 v1: real Graph publish for text / photo / carousel / story. The
// scheduler has already flipped status → 'publishing' before calling us,
// so we just dispatch to the orchestrator. auto_publish=false slots get
// gracefully shifted to awaiting_user inside the orchestrator.
export async function handleStudioPublish(req: VercelRequest): Promise<HandlerResult> {
    const sharedSecret = process.env.STUDIO_PUBLISH_SHARED_SECRET;
    if (!sharedSecret) return { status: 503, data: { error: 'publish endpoint not configured' } };

    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return { status: 401, data: { error: 'Unauthorized' } };

    // Razex Xelite — constant-time comparison so we don't leak prefix
    // length / common-byte timing to brute-forcers. If the lengths don't
    // match we still call timingSafeEqual against a same-length zero buffer
    // so the failure path takes the same number of cycles.
    const token = authHeader.slice('Bearer '.length).trim();
    const secretBuf = Buffer.from(sharedSecret, 'utf8');
    const tokenBuf = Buffer.from(token, 'utf8');
    let match: boolean;
    if (tokenBuf.length !== secretBuf.length) {
        timingSafeEqual(secretBuf, Buffer.alloc(secretBuf.length));
        match = false;
    } else {
        match = timingSafeEqual(secretBuf, tokenBuf);
    }
    if (!match) return { status: 401, data: { error: 'Unauthorized' } };

    const { slot_id } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof slot_id !== 'string') return { status: 400, data: { error: 'slot_id required' } };

    // Sanity check: slot must be 'publishing' (claimed by the scheduler).
    // The orchestrator handles the rest.
    const supabase = serviceClient();
    const { data: slot } = await supabase
        .from('studio_calendar_slots')
        .select('status')
        .eq('id', slot_id)
        .maybeSingle();
    if (!slot) return { status: 404, data: { error: 'slot not found' } };
    if (slot.status !== 'publishing') {
        return { status: 200, data: { skipped: true, reason: `unexpected slot status ${slot.status}` } };
    }

    try {
        const result = await runPublishForSlot({ slotId: slot_id, mode: 'auto' });
        return {
            status: result.ok ? 200 : 500,
            data: result,
        };
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'publish crashed';
        console.error('[studio-publish] crashed', err);
        return { status: 500, data: { error: msg } };
    }
}

// ─── studio-publish-now ───────────────────────────────────────────────
// POST /api/utils?action=studio-publish-now
// Auth: Supabase JWT (user-initiated "Publish now" button)
// Body: { slotId }
//
// Lets the user push a slot live immediately, regardless of auto_publish.
// Useful for `awaiting_user`, `failed` (retry), and `scheduled` rows the
// user wants to fire early. Atomically claims the row to avoid colliding
// with a concurrent scheduler tick.
export async function handleStudioPublishNow(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwtAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const { slotId } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof slotId !== 'string') return { status: 400, data: { error: 'slotId required' } };

    // Ownership check + content-type sanity. The orchestrator will load
    // the row again, but failing fast here gives the user a 403 instead of
    // a 500 when they hit a slot that isn't theirs.
    const supabase = serviceClient();
    const { data: slot, error: fetchErr } = await supabase
        .from('studio_calendar_slots')
        .select('id, user_id, status')
        .eq('id', slotId)
        .maybeSingle();
    if (fetchErr || !slot) return { status: 404, data: { error: 'slot not found' } };
    if (slot.user_id !== auth.userId) return { status: 403, data: { error: 'Forbidden' } };

    try {
        const result = await publishWithIdempotency(slotId);
        if (!result.ok && result.status === 'skipped') {
            return { status: 409, data: result };
        }
        return { status: result.ok ? 200 : 500, data: result };
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'publish crashed';
        console.error('[studio-publish-now] crashed', err);
        return { status: 500, data: { error: msg } };
    }
}
