/**
 * Studio · fb-scan · Post-level Gemini analyzer
 * ─────────────────────────────────────────────────────────────────────────
 * One Gemini call per FB post, regardless of how many images / videos it
 * carries. Returns a single set of tags + a per-media description.
 *
 * Why post-level instead of asset-level: posts that share an album also
 * share the brand/topic/lifecycle. Sending all the media to Gemini at
 * once gives better tags AND saves N-1 model calls per post.
 *
 * Razex Xelite — keep this file under 250 lines.
 */

import { getGeminiApiKey, markKeyRateLimited } from '../../gemini/key-rotator.js';
import { GEMINI_VISION_MODEL } from '../../gemini/config.js';

const GEMINI_TIMEOUT_MS = 60_000;
const MAX_INLINE_BYTES = 6 * 1024 * 1024; // 6 MB — bigger media goes through Files API
const FILES_API_START = 'https://generativelanguage.googleapis.com/upload/v1beta/files';

export interface MediaInput {
    refId: string;
    kind: 'image' | 'video';
    bytes: Uint8Array;
    mimeType: string;
}

export interface PerMediaTags {
    refId: string;
    description: string;
    dominantColors: string[];
}

export interface PostAnalysisResult {
    /** Shared post-level tags. */
    topic: string[];
    tone: string[];
    lifecycle: 'one-time' | 'evergreen' | 'seasonal';
    /** One entry per media ref we sent. */
    media: PerMediaTags[];
}

// ─── Files API upload (resumable) ────────────────────────────────────
async function uploadToGeminiFiles(apiKey: string, bytes: Uint8Array, mimeType: string): Promise<string | null> {
    const numBytes = bytes.byteLength;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    try {
        const startRes = await fetch(FILES_API_START, {
            method: 'POST',
            headers: {
                'x-goog-api-key': apiKey,
                'X-Goog-Upload-Protocol': 'resumable',
                'X-Goog-Upload-Command': 'start',
                'X-Goog-Upload-Header-Content-Length': String(numBytes),
                'X-Goog-Upload-Header-Content-Type': mimeType,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ file: { display_name: `fb-scan-${Date.now()}` } }),
            signal: controller.signal,
        });
        if (startRes.status === 429 || startRes.status === 503) {
            markKeyRateLimited(apiKey);
            return null;
        }
        if (!startRes.ok) return null;
        const uploadUrl = startRes.headers.get('X-Goog-Upload-URL');
        if (!uploadUrl) return null;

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
        if (uploadRes.status === 429 || uploadRes.status === 503) {
            markKeyRateLimited(apiKey);
            return null;
        }
        if (!uploadRes.ok) return null;
        const json = (await uploadRes.json()) as { file?: { uri?: string } };
        return json.file?.uri ?? null;
    } catch {
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
}

// ─── Build prompt + parts ────────────────────────────────────────────
function buildPromptText(caption: string | null, mediaCount: number, refIds: string[]): string {
    const refList = refIds.map((r, i) => `  ${i + 1}. "${r}"`).join('\n');
    const captionBlock = caption ? `\n\nThe caption that ran with this post:\n"""${caption.slice(0, 1500)}"""` : '';
    return `You are a content-library curator analyzing a single Facebook post that bundles ${mediaCount} media item${mediaCount === 1 ? '' : 's'}. The page owner wants reusable tags + per-media descriptions.${captionBlock}

The media references (in order) are:
${refList}

Return ONLY a single JSON object (no prose, no fences) with this exact shape:
{
  "topic":     ["short", "lowercase", "tags"],   // 2-5 shared topic tags for the whole post
  "tone":      ["short", "lowercase", "moods"],  // 2-4 shared mood/tone tags
  "lifecycle": "evergreen" | "seasonal" | "one-time",
  "media": [
    { "refId": "<one of the refs above>", "description": "1-2 sentence factual description of THIS media", "dominant_colors": ["#rrggbb"] }
  ]
}

Rules:
- "lifecycle" → "evergreen" if reusable any month, "seasonal" if tied to a season/holiday, "one-time" if a specific event/launch.
- "media[].refId" MUST exactly match one of the ref strings above. Return ONE entry per ref.
- "dominant_colors" must be 2-4 lowercase hex colors actually present in that specific media.
- If a video, describe its visible content (no need to transcribe audio).
- No commentary outside the JSON.`;
}

async function buildMediaParts(media: MediaInput[], apiKey: string): Promise<unknown[]> {
    const parts: unknown[] = [];
    for (const m of media) {
        if (m.bytes.byteLength <= MAX_INLINE_BYTES) {
            const b64 = Buffer.from(m.bytes).toString('base64');
            parts.push({ inline_data: { mime_type: m.mimeType, data: b64 } });
        } else {
            const fileUri = await uploadToGeminiFiles(apiKey, m.bytes, m.mimeType);
            if (fileUri) parts.push({ file_data: { mime_type: m.mimeType, file_uri: fileUri } });
            else console.warn('[fb-scan/analyzer] Files API upload failed for', m.refId);
        }
    }
    return parts;
}

// ─── Gemini call ─────────────────────────────────────────────────────
interface GeminiResponse {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

async function callGemini(apiKey: string, parts: unknown[]): Promise<{ raw: string | null; rateLimited: boolean }> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_VISION_MODEL}:generateContent`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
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
                    maxOutputTokens: 1024,
                    responseMimeType: 'application/json',
                },
            }),
            signal: controller.signal,
        });
        if (res.status === 429 || res.status === 503) {
            markKeyRateLimited(apiKey);
            return { raw: null, rateLimited: true };
        }
        if (!res.ok) {
            console.warn('[fb-scan/analyzer] gemini error', res.status);
            return { raw: null, rateLimited: false };
        }
        const json = (await res.json()) as GeminiResponse;
        return { raw: json.candidates?.[0]?.content?.parts?.[0]?.text ?? null, rateLimited: false };
    } catch (err) {
        console.warn('[fb-scan/analyzer] gemini exception', err instanceof Error ? err.message : err);
        return { raw: null, rateLimited: false };
    } finally {
        clearTimeout(timeoutId);
    }
}

// ─── Parse the JSON response ─────────────────────────────────────────
function parseResponse(raw: string | null, refIds: string[]): PostAnalysisResult | null {
    if (!raw) return null;
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
    try {
        const parsed = JSON.parse(cleaned) as Record<string, unknown>;
        const topic = Array.isArray(parsed.topic) ? parsed.topic.filter((t) => typeof t === 'string').slice(0, 8) : [];
        const tone = Array.isArray(parsed.tone) ? parsed.tone.filter((t) => typeof t === 'string').slice(0, 6) : [];
        const lifecycleRaw = typeof parsed.lifecycle === 'string' ? parsed.lifecycle.toLowerCase() : 'evergreen';
        const lifecycle: PostAnalysisResult['lifecycle'] =
            lifecycleRaw === 'one-time' || lifecycleRaw === 'seasonal' ? lifecycleRaw : 'evergreen';

        const mediaArr = Array.isArray(parsed.media) ? parsed.media : [];
        const known = new Set(refIds);
        const media: PerMediaTags[] = [];
        for (const m of mediaArr) {
            if (!m || typeof m !== 'object') continue;
            const obj = m as Record<string, unknown>;
            const refId = typeof obj.refId === 'string' && known.has(obj.refId) ? obj.refId : null;
            if (!refId) continue;
            const description = typeof obj.description === 'string' ? obj.description.slice(0, 500) : '';
            const colors = Array.isArray(obj.dominant_colors)
                ? obj.dominant_colors
                    .filter((c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c))
                    .map((c) => (c as string).toLowerCase())
                    .slice(0, 6)
                : [];
            media.push({ refId, description, dominantColors: colors });
        }

        return { topic: topic as string[], tone: tone as string[], lifecycle, media };
    } catch (err) {
        console.warn('[fb-scan/analyzer] parse failed', err instanceof Error ? err.message : err);
        return null;
    }
}

// ─── Public entry ────────────────────────────────────────────────────
/**
 * Analyze every media in a single FB post in ONE Gemini call.
 * Returns null when no key is available or every retry rate-limits.
 */
export async function analyzePostMedia(
    media: MediaInput[],
    caption: string | null,
): Promise<PostAnalysisResult | null> {
    if (media.length === 0) return null;

    for (let attempt = 0; attempt < 3; attempt++) {
        const apiKey = getGeminiApiKey();
        if (!apiKey) break;

        const refIds = media.map((m) => m.refId);
        const promptText = buildPromptText(caption, media.length, refIds);
        const mediaParts = await buildMediaParts(media, apiKey);
        if (mediaParts.length === 0) return null;

        const { raw, rateLimited } = await callGemini(apiKey, [{ text: promptText }, ...mediaParts]);
        if (rateLimited) continue;
        return parseResponse(raw, refIds);
    }

    return null;
}
