/**
 * Studio · Post Composer · Director
 * ─────────────────────────────────────────────────────────────────────────
 * Gemini-powered "creative director" — given the page brand kit + niche +
 * asset library, returns a structured plan:
 *   - image_mode      : 'image' | 'text_only'  (some posts read better naked)
 *   - prompt          : vivid 1-3 sentence brief for the image model (when image_mode='image')
 *   - aspect_ratio    : best frame for the chosen format
 *   - selected_references: 0-3 library assets to pass to Nano Banana
 *   - caption         : 1-2 sentence FB caption matched to brand voice
 *   - hashtags        : 0-8 lowercase hashtags (no `#` prefix)
 *
 * Razex Xelite — pure planner, zero side effects. Returned plan is fed
 * into the WaveSpeed call (or used directly when text-only).
 */

import { getGeminiApiKey, markKeyRateLimited } from '../../../gemini/key-rotator.js';
import { GEMINI_VISION_MODEL } from '../../../gemini/config.js';
import {
    WAVESPEED_ASPECT_RATIOS,
    type WaveSpeedAspectRatio,
} from '../../../services/wavespeed.js';
import type { ContentType, PageContext } from './types.js';

// ─── Constants ────────────────────────────────────────────────────────
const DIRECTOR_TIMEOUT_MS = 25_000;

const DEFAULT_ASPECT: Record<ContentType, WaveSpeedAspectRatio> = {
    post: '1:1',
    story: '9:16',
    ad: '4:5',
    'carousel-frame': '1:1',
};

// ─── Types ────────────────────────────────────────────────────────────
export type ImageMode = 'image' | 'text_only';

export interface DirectorPlan {
    imageMode: ImageMode;
    prompt: string;
    aspectRatio: WaveSpeedAspectRatio;
    selectedReferences: Array<{ asset_id: string; reason: string }>;
    caption: string;
    hashtags: string[];
    rawPlan: string;
}

// ─── Prompt ───────────────────────────────────────────────────────────
function getDirectorPrompt(): string {
    return `You are the creative director for a Facebook page's content engine. The page wants a polished post / story / ad. Your job:
1. Decide whether this piece reads better WITH an image or as text-only (some announcements, polls, quick wins, milestone messages, or text-with-vibe posts perform better naked).
2. If with image: write a vivid prompt for the image model + pick at most 3 references from the library + pick the best aspect ratio for the format.
3. Write a 1-2 sentence Facebook caption tone-matched to the brand.
4. Suggest 0-8 hashtags (lowercase, no '#' prefix). Mix 1-2 niche/branded tags with 2-4 broader topical tags. Skip generic spam tags.

Return ONLY one JSON object — no prose, no markdown — with this exact shape:
{
  "image_mode":      "image" | "text_only",
  "prompt":          "vivid 1-3 sentence brief for the image model. Describe subject, composition, lighting, mood, colors. Reference the brand colors if relevant. (empty string if image_mode = text_only)",
  "aspect_ratio":    one of: "1:1" | "2:3" | "3:2" | "4:3" | "3:4" | "5:4" | "4:5" | "16:9" | "9:16" | "21:9",
  "selected_references": [
    { "asset_id": "<uuid>", "reason": "1 short sentence on why THIS specific image is the best fit (cite tags / title)" }
  ],
  "caption":  "1-2 sentence Facebook caption to pair with the post, tone-matched to the brand. No hashtags inside.",
  "hashtags": ["lowercase", "no", "hash", "prefix"]
}

Rules for image_mode:
- "text_only" is a real choice for: quick announcements, milestone updates, behind-the-scenes thoughts, polls, questions to the audience, time-sensitive alerts.
- "image" otherwise — products, services, lifestyle, tutorials, promos, branded content.

Rules for aspect_ratio (only matters when image_mode = "image"):
- post           → square 1:1 (or 4:5 if vertical content)
- story          → vertical 9:16
- ad             → square or 4:5
- carousel-frame → 1:1

REFERENCE SELECTION — this is the hardest part. Be deliberate, never random:
- Score every candidate against the user brief + caption you are about to write. Pick the references whose tags/title/description SEMANTICALLY match the brief. If the brief is about "weekend promo for skincare", prefer assets tagged with skincare/promo/lifestyle over a random product shot.
- 0 references is correct when the brief introduces NEW content the library cannot anchor (e.g. a brand-new product, an abstract concept) — in that case the prompt must stand on its own.
- 1 reference is the strong default when there's a clear hero asset that nails the brief.
- 2-3 references only when they jointly anchor style + subject + setting (e.g. one product shot + one lifestyle setting + one mood/color reference). Never pad just to fill slots.
- Inside each reason: cite the title or 1-2 tags from THAT specific asset to prove the match (e.g. "anchors product subject (tags: skincare, packaging)"). Generic reasons like "good photo" are forbidden.
- Prefer evergreen lifecycle over seasonal/one-time when both fit.
- If two assets score equally, pick the one with the lower used_count (rotate inventory) — but never pick a worse-fitting asset just to spread usage.
- Use only ids that appear in the asset list — NEVER invent ids.
- Skip videos. Photos and image attachments only.

Caption rules:
- Match brand voice (do_phrases / dont_phrases).
- Use the page's preferred language. Default to English if unclear.
- No hashtags inside the caption text.

Hashtag rules:
- Lowercase, no '#' prefix, no spaces (compact like "weekendpromo" or split with underscores), no duplicates.
- Mix branded + niche + topical. 0-8 items. Empty array is fine.`;
}

// ─── Build context blob for the director ──────────────────────────────
export function buildContextBlob(ctx: PageContext, contentType: ContentType, maxRefs: number): string {
    const lines: string[] = [];
    lines.push(`Page name: ${ctx.pageName}`);
    if (ctx.niche.niche) lines.push(`Niche: ${ctx.niche.niche}`);
    if (ctx.niche.primary_topics?.length) lines.push(`Primary topics: ${ctx.niche.primary_topics.join(', ')}`);
    if (ctx.niche.preferred_tone) lines.push(`Preferred tone: ${ctx.niche.preferred_tone}`);
    if (ctx.niche.language) lines.push(`Caption language: ${ctx.niche.language}`);
    if (ctx.niche.notes) lines.push(`Notes: ${ctx.niche.notes}`);

    const colors = [ctx.brandKit.primary_color, ctx.brandKit.secondary_color, ctx.brandKit.accent_color].filter(Boolean);
    if (colors.length) lines.push(`Brand colors: ${colors.join(', ')}`);
    if (ctx.brandKit.brand_voice) lines.push(`Brand voice: ${ctx.brandKit.brand_voice}`);
    if (ctx.brandKit.do_phrases?.length) lines.push(`Do say: ${ctx.brandKit.do_phrases.join(', ')}`);
    if (ctx.brandKit.dont_phrases?.length) lines.push(`Do NOT say: ${ctx.brandKit.dont_phrases.join(', ')}`);

    lines.push('');
    lines.push(`Format: ${contentType}. Default aspect ratio if unsure: ${DEFAULT_ASPECT[contentType]}.`);
    lines.push(`Reference budget: pick at most ${Math.min(maxRefs, 3)} from the asset library below.`);
    lines.push('');
    lines.push('Asset library (only images/videos that finished analysis):');

    if (ctx.assets.length === 0) {
        lines.push('  (empty — no library references available; rely on the prompt alone)');
    } else {
        for (const a of ctx.assets) {
            const tags = [...(a.topic ?? []), ...(a.tone ?? [])].slice(0, 6);
            const lifecycle = (a as { lifecycle?: string | null }).lifecycle ?? 'evergreen';
            const used = (a as { used_count?: number | null }).used_count ?? 0;
            const desc = a.description?.slice(0, 100);
            lines.push(
                `- id=${a.id} type=${a.type} title="${a.title ?? a.description ?? 'untitled'}" ` +
                `lifecycle=${lifecycle} used_count=${used} tags=[${tags.join(', ')}]` +
                (desc ? ` desc="${desc}"` : ''),
            );
        }
    }
    return lines.join('\n');
}

// ─── Parse director response ──────────────────────────────────────────
export function parseDirectorPlan(raw: string | null): DirectorPlan | null {
    if (!raw) return null;
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
    try {
        const parsed = JSON.parse(cleaned) as Record<string, unknown>;

        const imageModeRaw = typeof parsed.image_mode === 'string' ? parsed.image_mode.toLowerCase() : 'image';
        const imageMode: ImageMode = imageModeRaw === 'text_only' ? 'text_only' : 'image';

        const prompt = typeof parsed.prompt === 'string' ? parsed.prompt.slice(0, 2800) : '';
        const aspectRaw = typeof parsed.aspect_ratio === 'string' ? parsed.aspect_ratio : '';
        const aspectRatio = (WAVESPEED_ASPECT_RATIOS as readonly string[]).includes(aspectRaw)
            ? (aspectRaw as WaveSpeedAspectRatio)
            : '1:1';

        const refsRaw = Array.isArray(parsed.selected_references) ? parsed.selected_references : [];
        const selectedReferences = refsRaw
            .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
            .map((r) => ({
                asset_id: typeof r.asset_id === 'string' ? r.asset_id : '',
                reason: typeof r.reason === 'string' ? r.reason.slice(0, 200) : '',
            }))
            .filter((r) => r.asset_id);

        const caption = typeof parsed.caption === 'string' ? parsed.caption.slice(0, 600) : '';

        const tagsRaw = Array.isArray(parsed.hashtags) ? parsed.hashtags : [];
        const hashtags = tagsRaw
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.replace(/^#/, '').replace(/\s+/g, '').toLowerCase().slice(0, 40))
            .filter((t) => t.length > 0)
            .slice(0, 8);

        // Plan must have at least caption OR prompt — otherwise it's useless.
        if (!caption && !prompt) return null;

        return { imageMode, prompt, aspectRatio, selectedReferences, caption, hashtags, rawPlan: cleaned };
    } catch {
        return null;
    }
}

// ─── Gemini call ──────────────────────────────────────────────────────
async function callGemini(
    apiKey: string,
    contextBlob: string,
    userIntent: string,
    contentType: ContentType,
): Promise<{ raw: string | null; rateLimited: boolean }> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_VISION_MODEL}:generateContent`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DIRECTOR_TIMEOUT_MS);

    const userMessage = [
        `Content type: ${contentType}`,
        userIntent ? `User brief: ${userIntent}` : '',
        '',
        contextBlob,
    ].filter(Boolean).join('\n');

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: userMessage }] }],
                systemInstruction: { parts: [{ text: getDirectorPrompt() }] },
                generationConfig: {
                    temperature: 0.85,
                    topP: 0.92,
                    topK: 40,
                    maxOutputTokens: 1280,
                    responseMimeType: 'application/json',
                },
            }),
            signal: controller.signal,
        });
        clearTimeout(timeout);
        if (res.status === 429 || res.status === 503) {
            markKeyRateLimited(apiKey);
            return { raw: null, rateLimited: true };
        }
        if (!res.ok) {
            console.error('[Director] gemini error', res.status, await res.text().catch(() => ''));
            return { raw: null, rateLimited: false };
        }
        const json = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
        return { raw: text, rateLimited: false };
    } catch (err) {
        clearTimeout(timeout);
        console.error('[Director] gemini exception', err instanceof Error ? err.message : err);
        return { raw: null, rateLimited: false };
    }
}

/**
 * Run the Gemini director with retry-on-rate-limit (up to 3 keys).
 * Returns null if every attempt failed — caller falls back to a hard plan.
 */
export async function runDirector(
    contextBlob: string,
    userIntent: string,
    contentType: ContentType,
): Promise<DirectorPlan | null> {
    for (let attempt = 0; attempt < 3; attempt++) {
        const apiKey = getGeminiApiKey();
        if (!apiKey) break;
        const { raw, rateLimited } = await callGemini(apiKey, contextBlob, userIntent, contentType);
        if (rateLimited) continue;
        const plan = parseDirectorPlan(raw);
        if (plan) return plan;
        break; // parse failure on a valid response — retrying won't help
    }
    return null;
}

/** Hard fallback when Gemini totally bails. */
export function makeFallbackPlan(input: {
    contentType: ContentType;
    userIntent: string | undefined;
    pageName: string;
    preferredTone: string | undefined;
}): DirectorPlan {
    const tone = input.preferredTone || 'professional';
    return {
        imageMode: 'image',
        prompt: `A polished ${input.contentType} image for ${input.pageName}. ${input.userIntent || ''} Style: ${tone}, clean composition, vibrant lighting.`.trim(),
        aspectRatio: DEFAULT_ASPECT[input.contentType],
        selectedReferences: [],
        caption: input.userIntent || `${input.pageName} update`,
        hashtags: [],
        rawPlan: '(director fallback — Gemini unavailable)',
    };
}
