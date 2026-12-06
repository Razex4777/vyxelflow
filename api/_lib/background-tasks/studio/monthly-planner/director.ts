/**
 * Studio · Monthly Planner — Gemini director + response validator.
 * ─────────────────────────────────────────────────────────────────────────
 * Calls Gemini 3.1 Flash via the key rotator with structured JSON output,
 * then sanitizes the response into a strict array of `PlannerSlot`s that
 * obey the page's calendar constraints.
 *
 * Razex Xelite — never trust an LLM. Always re-validate after parsing.
 */

import { getGeminiApiKey, markKeyRateLimited } from '../../../gemini/key-rotator.js';
import { GEMINI_MODEL } from '../../../gemini/config.js';
import { getPlannerSystemPrompt, buildPlannerUserMessage } from './prompt.js';
import type {
    PlannerContentType,
    PlannerContext,
    PlannerSlot,
} from './types.js';

const PLANNER_TIMEOUT_MS = 55_000;
const MAX_ATTEMPTS = 3;

const VALID_CONTENT_TYPES: ReadonlySet<PlannerContentType> = new Set([
    'text', 'photo', 'carousel', 'story',
]);

const DAY_SHORT: Record<number, string> = {
    0: 'sun', 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat',
};

// ─── Gemini call ─────────────────────────────────────────────────────
async function callGemini(apiKey: string, ctx: PlannerContext): Promise<{ raw: string | null; rateLimited: boolean }> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PLANNER_TIMEOUT_MS);

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: buildPlannerUserMessage(ctx) }] }],
                systemInstruction: { parts: [{ text: getPlannerSystemPrompt() }] },
                generationConfig: {
                    temperature: 0.65,
                    topP: 0.92,
                    topK: 40,
                    maxOutputTokens: 8192,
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
            console.error('[MonthlyPlanner] gemini error', res.status, await res.text().catch(() => ''));
            return { raw: null, rateLimited: false };
        }
        const json = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
        return { raw: text, rateLimited: false };
    } catch (err) {
        clearTimeout(timeout);
        console.error('[MonthlyPlanner] gemini exception', err instanceof Error ? err.message : err);
        return { raw: null, rateLimited: false };
    }
}

// ─── Response parsing + validation ───────────────────────────────────
interface RawSlotIsh {
    scheduled_at?: unknown;
    content_type?: unknown;
    asset_ids?: unknown;
    caption?: unknown;
    hashtags?: unknown;
    reason?: unknown;
}

function clamp<T>(v: T, allowed: T[], fallback: T): T {
    return allowed.includes(v) ? v : fallback;
}

function parseTimeOfDay(t: string): { h: number; m: number } {
    const parts = t.split(':');
    const h = Math.max(0, Math.min(23, Number(parts[0] ?? 0)));
    const m = Math.max(0, Math.min(59, Number(parts[1] ?? 0)));
    return { h: Number.isFinite(h) ? h : 8, m: Number.isFinite(m) ? m : 0 };
}

function clampDateToMonthAndHours(
    iso: string,
    monthStart: Date,
    monthEndExclusive: Date,
    earliest: Date,
    hoursStart: { h: number; m: number },
    hoursEnd: { h: number; m: number },
): Date | null {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;

    if (d < monthStart || d >= monthEndExclusive) return null;
    if (d < earliest) return null; // Past dates rejected.

    // Clamp the hour-of-day to the posting window.
    const hour = d.getUTCHours();
    if (hour < hoursStart.h) {
        d.setUTCHours(hoursStart.h, hoursStart.m, 0, 0);
    } else if (hour > hoursEnd.h || (hour === hoursEnd.h && d.getUTCMinutes() > hoursEnd.m)) {
        d.setUTCHours(hoursEnd.h, Math.max(0, hoursEnd.m - 1), 0, 0);
    } else {
        d.setUTCSeconds(0, 0);
    }
    return d;
}

function dedupeAssetIds(ids: unknown, validIds: Set<string>): string[] {
    if (!Array.isArray(ids)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const v of ids) {
        if (typeof v === 'string' && validIds.has(v) && !seen.has(v)) {
            seen.add(v);
            out.push(v);
            if (out.length >= 5) break;
        }
    }
    return out;
}

function cleanHashtags(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    for (const v of raw) {
        if (typeof v !== 'string') continue;
        const cleaned = v.replace(/^#/, '').replace(/\s+/g, '').toLowerCase().slice(0, 40);
        if (cleaned && !out.includes(cleaned)) out.push(cleaned);
        if (out.length >= 8) break;
    }
    return out;
}

export function parsePlannerResponse(raw: string | null, ctx: PlannerContext): PlannerSlot[] {
    if (!raw) return [];
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
    let parsed: unknown;
    try {
        parsed = JSON.parse(cleaned);
    } catch (err) {
        console.error('[MonthlyPlanner] JSON parse failed', err instanceof Error ? err.message : err);
        return [];
    }
    const slotsRaw: unknown = (parsed as { slots?: unknown })?.slots ?? parsed;
    if (!Array.isArray(slotsRaw)) return [];

    const validIds = new Set(ctx.assets.map((a) => a.id));
    const enabledTypes = new Set(ctx.settings.enabled_content_types);
    const activeDays = new Set(ctx.settings.active_days.map((d) => d.toLowerCase()));
    const hoursStart = parseTimeOfDay(ctx.settings.posting_hours_start);
    const hoursEnd = parseTimeOfDay(ctx.settings.posting_hours_end);
    const minGapMs = ctx.settings.min_hours_between_posts * 60 * 60 * 1000;

    // Earliest valid slot is "now + 60 min" so we never schedule a post
    // in the past or one that's about to fire instantly. monthEnd is exclusive.
    // Must match the floor used in prompt.ts to avoid silent rejections.
    const monthEnd = new Date(ctx.monthStart);
    monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
    const now = new Date();
    const earliest = new Date(Math.max(ctx.monthStart.getTime(), now.getTime() + 60 * 60 * 1000));

    // First pass: validate + normalize each slot.
    type Buf = { date: string; ts: number; slot: PlannerSlot };
    const buf: Buf[] = [];

    for (const item of slotsRaw as RawSlotIsh[]) {
        if (!item || typeof item !== 'object') continue;
        const isoIn = typeof item.scheduled_at === 'string' ? item.scheduled_at : '';
        const date = clampDateToMonthAndHours(isoIn, ctx.monthStart, monthEnd, earliest, hoursStart, hoursEnd);
        if (!date) continue;

        const dayShort = DAY_SHORT[date.getUTCDay()];
        if (!activeDays.has(dayShort)) continue;

        const ctRaw = typeof item.content_type === 'string' ? item.content_type : 'photo';
        const contentType = clamp<string>(ctRaw, [...VALID_CONTENT_TYPES], 'photo') as PlannerContentType;
        if (!enabledTypes.has(contentType)) continue;

        const caption = typeof item.caption === 'string' ? item.caption.slice(0, 1200).trim() : '';
        const reason = typeof item.reason === 'string' ? item.reason.slice(0, 240) : '';
        const hashtags = cleanHashtags(item.hashtags);
        const assetIds = dedupeAssetIds(item.asset_ids, validIds);

        // A slot must have either a caption or referenced assets.
        if (!caption && assetIds.length === 0) continue;

        buf.push({
            date: date.toISOString().slice(0, 10),
            ts: date.getTime(),
            slot: {
                scheduled_at: date.toISOString(),
                content_type: contentType,
                asset_ids: assetIds,
                caption,
                hashtags,
                reason,
            },
        });
    }

    // Sort chronologically.
    buf.sort((a, b) => a.ts - b.ts);

    // Spread slots that landed on the exact same minute. Gemini regularly
    // returns 5+ slots all at "18:00:00" — that's the spam-stacking bug.
    // Push duplicates forward by min-gap-hours so they fan out naturally.
    const seenTs = new Set<number>();
    for (const entry of buf) {
        let ts = entry.ts;
        while (seenTs.has(ts)) ts += minGapMs;
        entry.ts = ts;
        entry.slot.scheduled_at = new Date(ts).toISOString();
        entry.date = entry.slot.scheduled_at.slice(0, 10);
        seenTs.add(ts);
    }
    // Re-sort — pushing duplicates may have shifted ordering.
    buf.sort((a, b) => a.ts - b.ts);

    // Second pass: enforce per-day cap + min gap + back-to-back per-day.
    // (back-to-back tracking resets each day so a "Photo" on Monday and a
    // "Photo" first-thing-Tuesday don't get filtered out.)
    const perDayCount = new Map<string, number>();
    const perDayLastTs = new Map<string, number>();
    const perDayLastType = new Map<string, string>();
    // Asset reuse window: don't re-pick the same non-evergreen asset within
    // 7 days. Evergreen assets are unrestricted. Tighter rules killed too
    // many valid slots when the library was small.
    const REUSE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
    const lastUsedAssetTs = new Map<string, number>();
    const final: PlannerSlot[] = [];

    for (const entry of buf) {
        const usedToday = perDayCount.get(entry.date) ?? 0;
        if (usedToday >= ctx.settings.max_posts_per_day) continue;

        const lastTs = perDayLastTs.get(entry.date);
        if (lastTs !== undefined && entry.ts - lastTs < minGapMs) continue;

        const lastType = perDayLastType.get(entry.date);
        if (
            ctx.settings.avoid_back_to_back_same_type &&
            lastType !== undefined &&
            lastType === entry.slot.content_type
        ) continue;

        // Filter assets: keep evergreen freely, gate others on the reuse window.
        const filteredAssets = entry.slot.asset_ids.filter((id) => {
            const asset = ctx.assets.find((a) => a.id === id);
            if (asset?.lifecycle === 'evergreen') return true;
            const lastTsForId = lastUsedAssetTs.get(id);
            if (lastTsForId === undefined) return true;
            return entry.ts - lastTsForId >= REUSE_WINDOW_MS;
        });
        const slot: PlannerSlot = { ...entry.slot, asset_ids: filteredAssets };
        for (const id of filteredAssets) lastUsedAssetTs.set(id, entry.ts);

        final.push(slot);
        perDayCount.set(entry.date, usedToday + 1);
        perDayLastTs.set(entry.date, entry.ts);
        perDayLastType.set(entry.date, entry.slot.content_type);
    }

    return final;
}

/** Run Gemini with retry-on-rate-limit. Returns parsed slots (possibly empty). */
export async function runDirector(ctx: PlannerContext): Promise<{ slots: PlannerSlot[]; raw: string | null }> {
    let raw: string | null = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const apiKey = getGeminiApiKey();
        if (!apiKey) break;
        const result = await callGemini(apiKey, ctx);
        if (result.rateLimited) continue;
        raw = result.raw;
        break;
    }
    const slots = parsePlannerResponse(raw, ctx);
    return { slots, raw };
}
