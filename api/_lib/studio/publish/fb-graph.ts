/**
 * Studio · Publish · Facebook Graph publishers
 * ─────────────────────────────────────────────────────────────────────────
 * Surface-specific functions for the four content types Phase 3 v1
 * supports. Each returns `{ ok, fbPostId, error, response }`. None throw —
 * the orchestrator decides what to do with failures (retry vs. fail vs.
 * fall back to text).
 *
 * Endpoints (Graph v25, page access token):
 *   - text     →  POST /{page-id}/feed                  body: { message }
 *   - photo    →  POST /{page-id}/photos                body: { url, caption }
 *   - carousel →  1. POST /{page-id}/photos with published=false → child IDs
 *                 2. POST /{page-id}/feed with attached_media=[{media_fbid:…}]
 *   - story    →  POST /{page-id}/photo_stories         body: { url } (image-only v1)
 *
 * Razex Xelite — keep this file pure. No Supabase, no asset minting, just
 * Graph calls. Caller is responsible for resolving asset URLs first.
 */

import { FB_BASE_URL } from '../../services/facebook/constants.js';

const FETCH_TIMEOUT_MS = 30_000;

export interface PublishOk {
    ok: true;
    fbPostId: string;
    response: unknown;
}

export interface PublishFail {
    ok: false;
    error: string;
    errorCode?: string;
    response: unknown;
}

export type PublishResult = PublishOk | PublishFail;

// ─── Internal helpers ────────────────────────────────────────────────
async function postForm(
    url: string,
    params: Record<string, string>,
): Promise<{ ok: boolean; status: number; body: unknown }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(params).toString(),
            signal: controller.signal,
        });
        const body = await res.json().catch(async () => ({ raw: await res.text().catch(() => '') }));
        return { ok: res.ok, status: res.status, body };
    } catch (err) {
        return {
            ok: false,
            status: 0,
            body: { error: err instanceof Error ? err.message : 'fetch failed' },
        };
    } finally {
        clearTimeout(timer);
    }
}

function extractGraphError(body: unknown): { message: string; code?: string } {
    const b = body as { error?: { message?: string; code?: number; type?: string } } | undefined;
    if (b?.error?.message) {
        return {
            message: b.error.message,
            code: b.error.code != null ? String(b.error.code) : b.error.type,
        };
    }
    return { message: 'Graph publish failed (no error message)' };
}

function buildMessage(caption: string | null, hashtags: string[] | null): string {
    const lines: string[] = [];
    if (caption && caption.trim()) lines.push(caption.trim());
    const tags = (hashtags ?? [])
        .map((t) => t.replace(/^#+/, '').trim())
        .filter(Boolean)
        .map((t) => `#${t}`);
    if (tags.length) lines.push(tags.join(' '));
    return lines.join('\n\n');
}

// ─── publishText ─────────────────────────────────────────────────────
export async function publishText(input: {
    pageId: string;
    pageAccessToken: string;
    caption: string | null;
    hashtags: string[] | null;
}): Promise<PublishResult> {
    const message = buildMessage(input.caption, input.hashtags);
    if (!message) {
        return { ok: false, error: 'text post requires a caption', response: null };
    }

    const url = `${FB_BASE_URL}/${input.pageId}/feed`;
    const { ok, body } = await postForm(url, {
        access_token: input.pageAccessToken,
        message,
    });

    if (!ok) {
        const e = extractGraphError(body);
        return { ok: false, error: e.message, errorCode: e.code, response: body };
    }
    const id = (body as { id?: string }).id;
    if (!id) return { ok: false, error: 'Graph returned no post id', response: body };
    return { ok: true, fbPostId: id, response: body };
}

// ─── publishPhoto ────────────────────────────────────────────────────
export async function publishPhoto(input: {
    pageId: string;
    pageAccessToken: string;
    imageUrl: string;
    caption: string | null;
    hashtags: string[] | null;
}): Promise<PublishResult> {
    if (!input.imageUrl) {
        return { ok: false, error: 'photo post requires an image URL', response: null };
    }

    const url = `${FB_BASE_URL}/${input.pageId}/photos`;
    const message = buildMessage(input.caption, input.hashtags);
    const { ok, body } = await postForm(url, {
        access_token: input.pageAccessToken,
        url: input.imageUrl,
        ...(message ? { caption: message } : {}),
    });

    if (!ok) {
        const e = extractGraphError(body);
        return { ok: false, error: e.message, errorCode: e.code, response: body };
    }
    const out = body as { id?: string; post_id?: string };
    // /photos returns { id, post_id } — post_id is the user-visible feed
    // post id, id is the photo node. Prefer post_id when available.
    const fbPostId = out.post_id || out.id;
    if (!fbPostId) return { ok: false, error: 'Graph returned no post id', response: body };
    return { ok: true, fbPostId, response: body };
}

// ─── publishCarousel ─────────────────────────────────────────────────
// Two-step: upload each image as `published=false` to grab a media id,
// then create a feed post with attached_media[]. Graph permits 2-10
// children; we cap to 10.
export async function publishCarousel(input: {
    pageId: string;
    pageAccessToken: string;
    imageUrls: string[];
    caption: string | null;
    hashtags: string[] | null;
}): Promise<PublishResult> {
    const urls = input.imageUrls.slice(0, 10);
    if (urls.length < 2) {
        return { ok: false, error: 'carousel requires at least 2 images', response: null };
    }

    // Step 1: upload each as unpublished
    const photosUrl = `${FB_BASE_URL}/${input.pageId}/photos`;
    const childIds: string[] = [];
    for (const url of urls) {
        const { ok, body } = await postForm(photosUrl, {
            access_token: input.pageAccessToken,
            url,
            published: 'false',
        });
        if (!ok) {
            const e = extractGraphError(body);
            return {
                ok: false,
                error: `carousel child upload failed: ${e.message}`,
                errorCode: e.code,
                response: body,
            };
        }
        const id = (body as { id?: string }).id;
        if (!id) {
            return { ok: false, error: 'carousel child upload returned no id', response: body };
        }
        childIds.push(id);
    }

    // Step 2: feed post referencing the children
    const feedUrl = `${FB_BASE_URL}/${input.pageId}/feed`;
    const message = buildMessage(input.caption, input.hashtags);
    const params: Record<string, string> = {
        access_token: input.pageAccessToken,
    };
    if (message) params.message = message;
    childIds.forEach((id, idx) => {
        params[`attached_media[${idx}]`] = JSON.stringify({ media_fbid: id });
    });

    const { ok: feedOk, body: feedBody } = await postForm(feedUrl, params);
    if (!feedOk) {
        const e = extractGraphError(feedBody);
        return { ok: false, error: e.message, errorCode: e.code, response: feedBody };
    }
    const feedId = (feedBody as { id?: string }).id;
    if (!feedId) return { ok: false, error: 'carousel feed post returned no id', response: feedBody };
    return { ok: true, fbPostId: feedId, response: { children: childIds, post: feedBody } };
}

// ─── publishStory (photo only — v1) ──────────────────────────────────
//
// The Graph "Page Stories" API supports text + photo + video stories.
// Phase 3 v1 only ships photo stories — videos require a render pipeline
// we don't have yet. If the slot has no image asset we fall back to a
// regular feed post (caller's responsibility to detect and re-route).
//
// Graph requires a 2-step flow for stories — the same pattern carousels
// use:
//   1. POST /{page-id}/photos with `published=false` → returns photo id
//   2. POST /{page-id}/photo_stories with `photo_id={id}`
//
// Passing a `url` directly to /photo_stories returns Graph error code 1
// ("An unknown error has occurred") — that's why this endpoint differs
// from /photos which DOES accept `url` directly.
export async function publishPhotoStory(input: {
    pageId: string;
    pageAccessToken: string;
    imageUrl: string;
}): Promise<PublishResult> {
    if (!input.imageUrl) {
        return { ok: false, error: 'photo story requires an image URL', response: null };
    }

    // Step 1: upload photo as unpublished to get a photo node id
    const photosUrl = `${FB_BASE_URL}/${input.pageId}/photos`;
    const { ok: uploadOk, body: uploadBody } = await postForm(photosUrl, {
        access_token: input.pageAccessToken,
        url: input.imageUrl,
        published: 'false',
    });
    if (!uploadOk) {
        const e = extractGraphError(uploadBody);
        return {
            ok: false,
            error: `story photo upload failed: ${e.message}`,
            errorCode: e.code,
            response: uploadBody,
        };
    }
    const photoId = (uploadBody as { id?: string }).id;
    if (!photoId) {
        return { ok: false, error: 'story photo upload returned no id', response: uploadBody };
    }

    // Step 2: create the story referencing the unpublished photo
    const storiesUrl = `${FB_BASE_URL}/${input.pageId}/photo_stories`;
    const { ok, body } = await postForm(storiesUrl, {
        access_token: input.pageAccessToken,
        photo_id: photoId,
    });

    if (!ok) {
        const e = extractGraphError(body);
        return { ok: false, error: e.message, errorCode: e.code, response: body };
    }
    const out = body as { id?: string; post_id?: string; success?: boolean };
    const fbPostId = out.post_id || out.id;
    if (!fbPostId) return { ok: false, error: 'Graph returned no story id', response: body };
    return { ok: true, fbPostId, response: { upload: uploadBody, story: body } };
}
