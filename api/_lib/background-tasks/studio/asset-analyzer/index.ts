/**
 * Studio · Asset Analyzer
 * ─────────────────────────────────────────────────────────────────────────
 * Triggered after a user uploads a video / image / document to Asset Library.
 * Uses Gemini Vision to:
 *   - generate a 1-2 sentence description (`description`)
 *   - extract dominant colors (for brand-fit scoring) (`dominant_colors`)
 *   - suggest topic + tone + lifecycle tags
 *
 * Writes results back to `studio_assets` and flips status: analyzing → ready.
 *
 * Razex Xelite — Phase 1. Best-effort; if Gemini blows up we still flip the
 * row to `ready` (without AI tags) so the user can use the asset manually.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getGeminiApiKey, markKeyRateLimited } from '../../../gemini/key-rotator.js';
import { GEMINI_VISION_MODEL } from '../../../gemini/config.js';

// ─── Types ────────────────────────────────────────────────────────────
export interface AssetAnalyzerInput {
    assetId: string;
    pageId: string;
    /** Object key inside the bucket. e.g. "<userId>/<pageId>/<filename>" */
    storageKey: string;
    /** Bucket name. Defaults to 'studio-assets'. */
    storageBucket: string;
    /** MIME type from the placeholder row. Used to skip non-visual assets. */
    mimeType: string;
    /** 'video' | 'image' | 'audio' | 'document' — text/link/hashtag are not analyzed here. */
    assetType: string;
}

export interface AssetAnalyzerResult {
    description: string;
    suggestedTags: {
        topic: string[];
        tone: string[];
        lifecycle: 'one-time' | 'evergreen' | 'seasonal';
    };
    dominantColors: string[];
}

// ─── Constants ────────────────────────────────────────────────────────
const ANALYZER_TIMEOUT_MS = 45_000;
const SIGNED_URL_TTL_S = 300; // 5 minutes is plenty for Gemini to fetch
const MAX_INLINE_BYTES = 6 * 1024 * 1024; // 6 MB — anything bigger gets the URL path

// ─── Helpers ──────────────────────────────────────────────────────────
function serviceClient(): SupabaseClient {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
        // Razex Xelite — fail fast. createClient with empty creds returns
        // a "valid" client that 401s on every call, which is impossible
        // to debug in serverless logs. Throwing here makes the
        // configuration error obvious at the first call site.
        const missing = [
            !url ? 'SUPABASE_URL' : null,
            !key ? 'SUPABASE_SERVICE_ROLE_KEY' : null,
        ].filter(Boolean).join(', ');
        throw new Error(
            `[AssetAnalyzer] missing required env vars: ${missing}. ` +
            'Backend code must NOT fall back to VITE_SUPABASE_URL.',
        );
    }
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function isAnalyzableType(assetType: string, mimeType: string): boolean {
    if (assetType === 'image') return true;
    if (assetType === 'video') return true;
    if (assetType === 'document' && (mimeType === 'application/pdf' || mimeType.startsWith('text/'))) return true;
    return false;
}

function getAnalyzerPrompt(): string {
    return `You are a content-library curator analyzing a media asset that a Facebook page owner just uploaded so the AI scheduler can plan posts with it.

Return ONLY a single JSON object (no prose, no markdown fences) with this exact shape:
{
  "description": "1-2 sentence factual description of the visual content",
  "topic": ["short", "lowercase", "tags"],          // 2-5 items, e.g. ["product", "kitchen", "promo"]
  "tone": ["short", "lowercase", "moods"],          // 2-4 items, e.g. ["professional", "warm"]
  "lifecycle": "evergreen" | "seasonal" | "one-time",
  "dominant_colors": ["#RRGGBB", "#RRGGBB"]         // 2-4 hex colors, lowercase
}

Rules:
- "lifecycle" → "evergreen" if reusable any month, "seasonal" if tied to a season/holiday, "one-time" if a specific event/product launch.
- Hex colors must be the actual dominant colors of the image (eyeballed) — use lowercase like "#1a1a1a".
- If you cannot infer a field with reasonable confidence, omit it (do not invent).
- No commentary outside the JSON.`;
}

// ─── Supabase storage fetch ───────────────────────────────────────────
async function fetchAssetBytes(supabase: SupabaseClient, bucket: string, key: string): Promise<Uint8Array | null> {
    try {
        const { data, error } = await supabase.storage.from(bucket).download(key);
        if (error || !data) {
            console.error('[AssetAnalyzer] download failed', error);
            return null;
        }
        const buf = await data.arrayBuffer();
        return new Uint8Array(buf);
    } catch (err) {
        console.error('[AssetAnalyzer] download exception', err);
        return null;
    }
}

async function createSignedUrl(supabase: SupabaseClient, bucket: string, key: string): Promise<string | null> {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(key, SIGNED_URL_TTL_S);
    if (error || !data?.signedUrl) {
        console.error('[AssetAnalyzer] sign url failed', error);
        return null;
    }
    return data.signedUrl;
}

// ─── Gemini Files API upload ──────────────────────────────────────────
//
// Razex Xelite — for assets that exceed the inline-base64 ceiling we
// upload bytes through Gemini's Files API and feed the returned `name`
// (e.g. `files/abc-123`) to the model via `file_data.file_uri`. Supabase
// signed URLs are NOT accepted there.
//
// Endpoint: POST /upload/v1beta/files (resumable upload protocol)
// Returns: { file: { uri: "https://generativelanguage.googleapis.com/v1beta/files/<id>", ... } }
async function uploadToGeminiFiles(
    apiKey: string,
    bytes: Uint8Array,
    mimeType: string,
): Promise<string | null> {
    const startUrl = 'https://generativelanguage.googleapis.com/upload/v1beta/files';
    const numBytes = bytes.byteLength;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ANALYZER_TIMEOUT_MS);

    try {
        // Step 1 — start the resumable upload, get the upload URL.
        const startRes = await fetch(startUrl, {
            method: 'POST',
            headers: {
                'x-goog-api-key': apiKey,
                'X-Goog-Upload-Protocol': 'resumable',
                'X-Goog-Upload-Command': 'start',
                'X-Goog-Upload-Header-Content-Length': String(numBytes),
                'X-Goog-Upload-Header-Content-Type': mimeType,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ file: { display_name: `studio-asset-${Date.now()}` } }),
            signal: controller.signal,
        });
        // Razex Xelite — mark the key as throttled on quota responses so
        // the caller's vision call (which reuses the same key right
        // after) doesn't hammer a key that's already in penalty.
        if (startRes.status === 429 || startRes.status === 503) {
            markKeyRateLimited(apiKey);
            console.warn('[AssetAnalyzer] Files API rate-limited', startRes.status);
            return null;
        }
        if (!startRes.ok) {
            console.warn('[AssetAnalyzer] Files API start failed', startRes.status);
            return null;
        }
        const uploadUrl = startRes.headers.get('X-Goog-Upload-URL');
        if (!uploadUrl) {
            console.warn('[AssetAnalyzer] Files API: no upload URL returned');
            return null;
        }

        // Step 2 — upload the bytes and finalize.
        const uploadRes = await fetch(uploadUrl, {
            method: 'POST',
            headers: {
                'Content-Length': String(numBytes),
                'X-Goog-Upload-Offset': '0',
                'X-Goog-Upload-Command': 'upload, finalize',
            },
            body: bytes,
            signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (uploadRes.status === 429 || uploadRes.status === 503) {
            markKeyRateLimited(apiKey);
            console.warn('[AssetAnalyzer] Files API upload rate-limited', uploadRes.status);
            return null;
        }
        if (!uploadRes.ok) {
            console.warn('[AssetAnalyzer] Files API upload failed', uploadRes.status);
            return null;
        }
        const json = (await uploadRes.json()) as { file?: { uri?: string } };
        return json.file?.uri ?? null;
    } catch (err) {
        clearTimeout(timeoutId);
        console.warn('[AssetAnalyzer] Files API exception', err instanceof Error ? err.message : err);
        return null;
    }
}

// ─── Gemini call ──────────────────────────────────────────────────────
interface GeminiResponse {
    candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
    }>;
    error?: { message?: string };
}

async function callGeminiVision(
    apiKey: string,
    parts: unknown[],
): Promise<{ raw: string | null; rateLimited: boolean }> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_VISION_MODEL}:generateContent`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ANALYZER_TIMEOUT_MS);

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
                contents: [{ role: 'user', parts }],
                generationConfig: {
                    temperature: 0.4,
                    topP: 0.8,
                    topK: 30,
                    maxOutputTokens: 512,
                    responseMimeType: 'application/json',
                },
            }),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (res.status === 429 || res.status === 503) {
            markKeyRateLimited(apiKey);
            return { raw: null, rateLimited: true };
        }

        if (!res.ok) {
            console.error('[AssetAnalyzer] gemini error', res.status, await res.text().catch(() => ''));
            return { raw: null, rateLimited: false };
        }

        const json = (await res.json()) as GeminiResponse;
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text || null;
        return { raw: text, rateLimited: false };
    } catch (err) {
        clearTimeout(timeoutId);
        console.error('[AssetAnalyzer] gemini exception', err instanceof Error ? err.message : err);
        return { raw: null, rateLimited: false };
    }
}

function parseAnalyzerResponse(raw: string | null): AssetAnalyzerResult | null {
    if (!raw) return null;

    // Strip markdown fences if Gemini ignored responseMimeType
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();

    try {
        const parsed = JSON.parse(cleaned) as Record<string, unknown>;
        const desc = typeof parsed.description === 'string' ? parsed.description.slice(0, 500) : '';
        const topic = Array.isArray(parsed.topic) ? parsed.topic.filter((t) => typeof t === 'string').slice(0, 8) : [];
        const tone = Array.isArray(parsed.tone) ? parsed.tone.filter((t) => typeof t === 'string').slice(0, 6) : [];
        const lifecycleRaw = typeof parsed.lifecycle === 'string' ? parsed.lifecycle.toLowerCase() : 'evergreen';
        const lifecycle: 'one-time' | 'evergreen' | 'seasonal' =
            lifecycleRaw === 'one-time' || lifecycleRaw === 'seasonal' ? lifecycleRaw : 'evergreen';
        const dominantColors = Array.isArray(parsed.dominant_colors)
            ? parsed.dominant_colors
                .filter((c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c))
                .map((c) => (c as string).toLowerCase())
                .slice(0, 6)
            : [];

        return {
            description: desc,
            suggestedTags: { topic: topic as string[], tone: tone as string[], lifecycle },
            dominantColors,
        };
    } catch (err) {
        console.warn('[AssetAnalyzer] failed to parse response', err instanceof Error ? err.message : err);
        return null;
    }
}

// ─── Public entry ─────────────────────────────────────────────────────
export async function runAssetAnalyzer(input: AssetAnalyzerInput): Promise<AssetAnalyzerResult | null> {
    const supabase = serviceClient();
    console.log('[Studio · AssetAnalyzer] start', input.assetId, input.assetType, input.mimeType);

    // Skip non-visual types — they get flipped to 'ready' immediately so they're usable.
    if (!isAnalyzableType(input.assetType, input.mimeType)) {
        await supabase.from('studio_assets').update({ status: 'ready' }).eq('id', input.assetId);
        console.log('[Studio · AssetAnalyzer] non-analyzable type, marked ready without AI tags');
        return null;
    }

    let result: AssetAnalyzerResult | null = null;

    // ── Build Gemini parts: prompt + media. For small assets use inline base64,
    // for larger ones use a signed URL via fileData.
    const promptPart = { text: getAnalyzerPrompt() };

    let mediaPart: unknown = null;
    const bytes = await fetchAssetBytes(supabase, input.storageBucket, input.storageKey);
    if (bytes && bytes.byteLength <= MAX_INLINE_BYTES) {
        const b64 = Buffer.from(bytes).toString('base64');
        mediaPart = { inline_data: { mime_type: input.mimeType, data: b64 } };
    } else if (bytes) {
        // Razex Xelite — Gemini's `file_data.file_uri` requires a Files-API
        // URI of the form `https://generativelanguage.googleapis.com/v1beta/
        // files/<file-id>`. Passing a Supabase signed URL gets rejected with
        // "Unsupported file uri". Upload the bytes via the Files API first
        // and use the returned uri.
        const uploadKey = getGeminiApiKey();
        if (uploadKey) {
            const fileUri = await uploadToGeminiFiles(uploadKey, bytes, input.mimeType);
            if (fileUri) {
                mediaPart = { file_data: { mime_type: input.mimeType, file_uri: fileUri } };
            } else {
                console.warn('[Studio · AssetAnalyzer] Files API upload failed; skipping AI tags');
            }
        }
    }

    if (!mediaPart) {
        console.warn('[Studio · AssetAnalyzer] could not read media; marking ready without AI');
        await supabase
            .from('studio_assets')
            .update({ status: 'ready', analysis_error: 'storage fetch failed' })
            .eq('id', input.assetId);
        return null;
    }

    // ── Try Gemini with up to 3 key rotations
    for (let attempt = 0; attempt < 3; attempt++) {
        const apiKey = getGeminiApiKey();
        if (!apiKey) break;

        const { raw, rateLimited } = await callGeminiVision(apiKey, [promptPart, mediaPart]);
        if (rateLimited) continue;

        result = parseAnalyzerResponse(raw);
        if (result) break;

        // parse failure on this key — break, no point retrying same prompt
        break;
    }

    // ── Persist results (or mark ready without AI)
    const updatePayload: Record<string, unknown> = { status: 'ready', analysis_error: null };
    if (result) {
        updatePayload.description = result.description;
        updatePayload.topic = result.suggestedTags.topic;
        updatePayload.tone = result.suggestedTags.tone;
        updatePayload.lifecycle = result.suggestedTags.lifecycle;
        updatePayload.dominant_colors = result.dominantColors;
    } else {
        updatePayload.analysis_error = 'analyzer failed — using defaults';
    }

    const { error: updateErr } = await supabase
        .from('studio_assets')
        .update(updatePayload)
        .eq('id', input.assetId);

    if (updateErr) {
        console.error('[Studio · AssetAnalyzer] update failed', updateErr);
    } else {
        console.log('[Studio · AssetAnalyzer] done', input.assetId, result ? 'with-tags' : 'no-tags');
    }

    return result;
}
