/**
 * Studio · fb-scan · Media download + Supabase Storage upload
 * ─────────────────────────────────────────────────────────────────────────
 * Pulls bytes from a Facebook CDN URL and pushes them into the page's
 * `studio-assets` bucket. Returns null on any failure so the caller can
 * mark the post as `failed` without crashing the whole scan.
 *
 * Razex Xelite — keep dumb. No DB writes here.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export const STORAGE_BUCKET = 'studio-assets';
const DOWNLOAD_TIMEOUT_MS = 30_000;

export interface DownloadedMedia {
    storageKey: string;
    mime: string;
    sizeBytes: number;
    bytes: Uint8Array;
}

function extForMime(mime: string, kind: 'image' | 'video'): string {
    if (kind === 'video') {
        if (mime.includes('webm')) return 'webm';
        if (mime.includes('quicktime')) return 'mov';
        return 'mp4';
    }
    if (mime === 'image/png') return 'png';
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/gif') return 'gif';
    return 'jpg';
}

function defaultMime(kind: 'image' | 'video'): string {
    return kind === 'video' ? 'video/mp4' : 'image/jpeg';
}

export async function downloadAndStoreMedia(
    supabase: SupabaseClient,
    args: {
        sourceUrl: string;
        kind: 'image' | 'video';
        pageId: string;
        userId: string;
        refId: string;
    },
): Promise<DownloadedMedia | null> {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
    try {
        const res = await fetch(args.sourceUrl, { signal: controller.signal });
        if (!res.ok) {
            console.warn('[fb-scan/storage] download failed', res.status, args.refId);
            return null;
        }
        const blobMime = res.headers.get('content-type') || defaultMime(args.kind);
        const expectedPrefix = args.kind === 'video' ? 'video/' : 'image/';
        const mime = blobMime.startsWith(expectedPrefix) ? blobMime.split(';')[0].trim() : defaultMime(args.kind);
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);

        const ext = extForMime(mime, args.kind);
        const safeId = args.refId.replace(/[^a-zA-Z0-9_-]/g, '_');
        const storageKey = `${args.userId}/${args.pageId}/fb-import/${safeId}.${ext}`;

        const { error } = await supabase.storage
            .from(STORAGE_BUCKET)
            .upload(storageKey, bytes, { contentType: mime, upsert: true });

        if (error) {
            console.warn('[fb-scan/storage] upload failed', args.refId, error.message);
            return null;
        }
        return { storageKey, mime, sizeBytes: bytes.byteLength, bytes };
    } catch (err) {
        console.warn('[fb-scan/storage] exception', err instanceof Error ? err.message : err);
        return null;
    } finally {
        clearTimeout(t);
    }
}
