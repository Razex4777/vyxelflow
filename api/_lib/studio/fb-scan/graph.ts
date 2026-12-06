/**
 * Studio · fb-scan · Graph v25 fetch + media extraction
 * ─────────────────────────────────────────────────────────────────────────
 * Pulls recent posts and walks every attachment subtree to enumerate
 * EVERY image / video the post owns. A single FB post can carry:
 *   - a single photo (full_picture only)
 *   - a video (attachments[0].media.source + image preview)
 *   - an album / carousel (attachments[0].subattachments)
 *   - a mixed-media album (images + videos in subattachments)
 *
 * Razex Xelite — keep the dedupe semantics simple: post id is the
 * canonical key, but each individual media gets a stable sub-id so the
 * library row carries a per-media `source_fb_post_id`.
 */

const FB_API = 'https://graph.facebook.com/v25.0';
const FB_FETCH_TIMEOUT_MS = 20_000;

export interface FbAttachmentMedia {
    image?: { src?: string };
    source?: string; // direct video URL when present
}

export interface FbAttachmentNode {
    type?: string;
    media?: FbAttachmentMedia;
    subattachments?: { data?: FbAttachmentNode[] };
}

export interface FbPost {
    id: string;
    message?: string;
    created_time?: string;
    full_picture?: string;
    attachments?: { data?: FbAttachmentNode[] };
}

export type FbMediaKind = 'image' | 'video';

export interface FbMediaRef {
    /** Stable id used for `source_fb_post_id` (post id + index for albums). */
    refId: string;
    kind: FbMediaKind;
    /** URL we can fetch to grab the bytes. */
    url: string;
}

// ─── Walk an attachment node tree and collect every media leaf ────────
function walkAttachments(node: FbAttachmentNode | undefined, out: { kind: FbMediaKind; url: string }[]): void {
    if (!node) return;
    const type = (node.type ?? '').toLowerCase();
    const isVideo = type.includes('video');
    const videoSrc = node.media?.source;
    const imageSrc = node.media?.image?.src;
    if (isVideo && videoSrc) {
        out.push({ kind: 'video', url: videoSrc });
    } else if (imageSrc) {
        // For mixed albums where a node lacks a video source but has an
        // image, treat it as an image — the imageSrc is still useful as a
        // preview frame.
        out.push({ kind: 'image', url: imageSrc });
    }
    for (const sub of node.subattachments?.data ?? []) {
        walkAttachments(sub, out);
    }
}

/**
 * Razex Xelite — given one FB post, return every distinct media we can
 * reuse. Falls back to `full_picture` for single-photo posts that don't
 * attach an attachments[].
 */
export function extractMediaFromPost(post: FbPost): FbMediaRef[] {
    const collected: { kind: FbMediaKind; url: string }[] = [];
    for (const a of post.attachments?.data ?? []) {
        walkAttachments(a, collected);
    }

    // Single-photo posts often expose the image only via `full_picture`.
    if (collected.length === 0 && post.full_picture) {
        collected.push({ kind: 'image', url: post.full_picture });
    }

    // Dedupe by URL (some albums repeat the cover frame).
    const seen = new Set<string>();
    const unique = collected.filter((m) => {
        if (seen.has(m.url)) return false;
        seen.add(m.url);
        return true;
    });

    return unique.map((m, i) => ({
        refId: unique.length > 1 ? `${post.id}__${i}` : post.id,
        kind: m.kind,
        url: m.url,
    }));
}

// ─── Public: fetch posts ─────────────────────────────────────────────
export async function fetchPagePosts(pageId: string, accessToken: string, limit: number): Promise<FbPost[]> {
    const u = new URL(`${FB_API}/${pageId}/posts`);
    u.searchParams.set('access_token', accessToken);
    u.searchParams.set('limit', String(limit));
    u.searchParams.set('fields', [
        'id',
        'message',
        'created_time',
        'full_picture',
        'attachments{type,media,subattachments{type,media}}',
    ].join(','));

    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), FB_FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(u.toString(), { signal: controller.signal });
        if (!res.ok) {
            const txt = await res.text().catch(() => '');
            console.warn('[StudioScan] Graph posts fetch failed', res.status, txt.slice(0, 200));
            return [];
        }
        const json = (await res.json()) as { data?: FbPost[] };
        return Array.isArray(json.data) ? json.data : [];
    } catch (err) {
        console.warn('[StudioScan] Graph fetch exception', err instanceof Error ? err.message : err);
        return [];
    } finally {
        clearTimeout(t);
    }
}
