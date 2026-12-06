/**
 * Comment Bridge — Post Media Analysis
 * ─────────────────────────────────────────────────────────────────────────
 * Turns a post's images/videos into Gemini-ready `MediaAttachment[]` so the
 * AI Reply is grounded in the ACTUAL post content (the product photo, the
 * reel) — not just its caption — plus a short engagement note (likes /
 * comments / shares) for extra context.
 *
 * Limit-aware by design (per Gemini API docs, verified 2026):
 *   • A `generateContent` request must stay **≤ 20 MB** when media is sent
 *     inline as base64. Base64 inflates raw bytes by ~1.33×, so we budget the
 *     RAW download to ~14 MB (≈ 18.6 MB encoded) and stop once it's spent.
 *   • Images: jpeg/png/webp/heic/heif only (GIF is NOT supported → skipped).
 *   • Video: inline only works under ~20 MB; bigger needs the File API (not
 *     wired here) → any oversized video is skipped, never half-sent.
 *   • Gemini accepts ≤ 3,600 images and ≤ 10 videos/request — far more than a
 *     post ever has, so the byte budget is the only real wall.
 *
 * Anything skipped is reported back in `skippedNotes` so the caller can tell
 * the model "1 video was too large to analyze" instead of silently dropping it.
 *
 * Razex Xelite — single responsibility: post → grounded media. <150 lines.
 */

import { downloadMediaAsBase64, isGeminiSupported, type MediaAttachment } from '../../../../services/media.js';
import type { PostDetails } from '../../../../services/facebook.js';

/** Raw-byte budget for the WHOLE request's media (≈18.6 MB once base64-encoded). */
const TOTAL_RAW_BUDGET = 14 * 1024 * 1024;
/** Per-image raw cap — keeps one giant photo from eating the whole budget. */
const PER_IMAGE_RAW_MAX = 5 * 1024 * 1024;
/** Per-video raw cap — the inline ceiling; larger would need the File API. */
const PER_VIDEO_RAW_MAX = 14 * 1024 * 1024;
/** Hard count caps — posts never approach Gemini's 3,600 img / 10 video limits. */
const MAX_IMAGES = 6;
const MAX_VIDEOS = 2;

export interface PostMediaResult {
    /** Gemini-ready inline attachments, already within the request budget. */
    media: MediaAttachment[];
    /** Human-readable notes about media we deliberately skipped (limits). */
    skippedNotes: string[];
}

/** Estimate the raw byte size a base64 string decodes to (~3/4 of its length). */
function rawBytesOf(base64: string): number {
    return Math.floor((base64.length * 3) / 4);
}

/**
 * Download a post's media into Gemini-ready attachments, respecting the
 * inline request budget. Best-effort — any single failure is skipped, never
 * fatal. Returns empty media (not an error) when there's nothing usable.
 */
export async function buildPostMedia(post: Pick<PostDetails, 'image_urls' | 'video_urls'>): Promise<PostMediaResult> {
    const media: MediaAttachment[] = [];
    const skippedNotes: string[] = [];
    let spent = 0;

    // ── Images first — cheapest, most informative (the product shot) ──
    for (const url of (post.image_urls || []).slice(0, MAX_IMAGES)) {
        if (spent >= TOTAL_RAW_BUDGET) {
            skippedNotes.push('بعض صور المنشور تخطّاو حجم التحليل (تسكيباو).');
            break;
        }
        const cap = Math.min(PER_IMAGE_RAW_MAX, TOTAL_RAW_BUDGET - spent);
        const dl = await downloadMediaAsBase64(url, { maxBytes: cap }).catch(() => null);
        if (!dl) {
            skippedNotes.push('صورة من المنشور كبيرة بزاف ولا ما تحمّلاتش.');
            continue;
        }
        if (!isGeminiSupported(dl.mimeType)) {
            // GIF and exotic formats land here — Gemini can't read them.
            skippedNotes.push(`صورة بنوع ${dl.mimeType} ماهيش مدعومة (تسكيبات).`);
            continue;
        }
        media.push({ type: 'image', url, mimeType: dl.mimeType, base64Data: dl.base64 });
        spent += rawBytesOf(dl.base64);
    }

    // ── Videos — only if they fit inline; oversized ones need the File API ──
    for (const url of (post.video_urls || []).slice(0, MAX_VIDEOS)) {
        if (spent >= TOTAL_RAW_BUDGET) {
            skippedNotes.push('فيديو المنشور تخطّى حجم التحليل (تسكيب).');
            break;
        }
        const cap = Math.min(PER_VIDEO_RAW_MAX, TOTAL_RAW_BUDGET - spent);
        const dl = await downloadMediaAsBase64(url, { maxBytes: cap }).catch(() => null);
        if (!dl) {
            // downloadMediaAsBase64 returns null when the file exceeds maxBytes.
            skippedNotes.push('فيديو المنشور طويل/كبير على حدود Gemini — تحلّل بالنص فقط.');
            continue;
        }
        if (!isGeminiSupported(dl.mimeType)) {
            skippedNotes.push(`فيديو بنوع ${dl.mimeType} ماهيش مدعوم (تسكيب).`);
            continue;
        }
        media.push({ type: 'video', url, mimeType: dl.mimeType, base64Data: dl.base64 });
        spent += rawBytesOf(dl.base64);
    }

    return { media, skippedNotes };
}

/**
 * Build a one-line engagement note from a post's counts so the AI knows how
 * hot the post is (helps it match energy: a viral post → more upsell-ready).
 * Returns '' when no counts are available.
 */
export function buildInsightsNote(post: Partial<PostDetails>): string {
    const bits: string[] = [];
    if (typeof post.reach === 'number') bits.push(`${post.reach} وصول (reach)`);
    if (typeof post.impressions === 'number') bits.push(`${post.impressions} مشاهدة`);
    if (typeof post.reactions_count === 'number') bits.push(`${post.reactions_count} تفاعل`);
    if (typeof post.comments_count === 'number') bits.push(`${post.comments_count} تعليق`);
    if (typeof post.shares_count === 'number') bits.push(`${post.shares_count} مشاركة`);
    if (bits.length === 0) return '';
    return `إحصائيات المنشور: ${bits.join('، ')}.`;
}
