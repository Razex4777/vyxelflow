/**
 * Studio · Monthly Planner — deterministic filler
 * ─────────────────────────────────────────────────────────────────────────
 * If Gemini under-produces (or returns nothing), we still owe the user a
 * complete plan. This module walks every remaining active day and emits
 * UP TO `max_posts_per_day` slots per day, spaced by `min_hours_between_
 * posts`. The merge step tops up days that Gemini partially filled, so a
 * day with one Gemini slot and `max_posts_per_day = 3` gets two more from
 * the filler — never six.
 *
 * Razex Xelite — purely deterministic. Zero network calls.
 */

import type {
    PlannerAsset,
    PlannerContentType,
    PlannerContext,
    PlannerSlot,
} from './types.js';

const DAY_SHORT: Record<number, string> = {
    0: 'sun', 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat',
};

/**
 * Map asset.type → publishable content_type. Falls back to "text" when no
 * asset is provided, and skips unsupported surfaces (video / audio still
 * need a render pipeline we don't ship — those assets get scheduled as
 * `text` slots referencing the asset for now).
 */
function contentTypeFor(asset: PlannerAsset | null): PlannerContentType {
    if (!asset) return 'text';
    switch (asset.type) {
        case 'image': return 'photo';
        case 'document': return 'text';
        case 'text': return 'text';
        case 'link': return 'text';
        // video / audio assets fall through to text — we can't publish them
        // as native FB Reels yet, but the caption can still reference them.
        default: return 'text';
    }
}

/**
 * Build the "preferred hours" list for a day.
 * Best hours from insights take priority, then fall back to common peaks
 * (12 / 18 / 20 / 15 / 9). Always clamped to the posting window.
 */
function preferredHours(ctx: PlannerContext): number[] {
    const hStart = parseInt(ctx.settings.posting_hours_start.slice(0, 2), 10);
    const hEnd = parseInt(ctx.settings.posting_hours_end.slice(0, 2), 10);
    const inWindow = (h: number) => h >= hStart && h <= hEnd;

    const seen = new Set<number>();
    const out: number[] = [];
    const push = (h: number) => {
        if (!inWindow(h) || seen.has(h)) return;
        seen.add(h); out.push(h);
    };

    for (const h of ctx.insights?.best_hours ?? []) push(h);
    for (const h of [18, 12, 20, 15, 9, 14, 17, 21]) push(h);
    if (out.length === 0) push(Math.max(hStart, Math.min(hEnd, 12)));
    return out;
}

function captionFor(asset: PlannerAsset | null, ctx: PlannerContext, contentType: PlannerContentType): string {
    const niche = ctx.niche.niche || ctx.pageName || 'our brand';
    if (asset) {
        const summary = asset.ai_summary || asset.description || asset.title;
        if (summary) return String(summary).slice(0, 220);
    }
    if (contentType === 'story') {
        return `What's on your mind today? Drop a reaction below.`;
    }
    if (contentType === 'carousel') {
        return `A few things worth a swipe today from ${niche}.`;
    }
    return `A small note from ${niche}. Hope your day is going well.`;
}

function defaultHashtags(ctx: PlannerContext): string[] {
    const tags = new Set<string>();
    for (const t of ctx.niche.primary_topics ?? []) {
        const cleaned = t.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9_]/g, '').slice(0, 30);
        if (cleaned) tags.add(cleaned);
        if (tags.size >= 4) break;
    }
    if (ctx.pageName) {
        const branded = ctx.pageName.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9_]/g, '').slice(0, 25);
        if (branded) tags.add(branded);
    }
    return [...tags].slice(0, 6);
}

interface FillerOptions {
    /** Hours already taken on this day (e.g. by Gemini slots). Filler avoids
     *  these and keeps min_hours_between_posts away from each. */
    occupiedHoursByDate?: Map<string, number[]>;
    /** When set, only emit slots until each day has this many entries total
     *  (combining occupied + emitted). Defaults to `settings.max_posts_per_day`. */
    targetPerDay?: number;
    /** Asset rotation cursor — starts at 0; bumps for every slot emitted. */
    assetCursor?: number;
}

interface FillerResult {
    slots: PlannerSlot[];
    /** Final asset cursor, useful when chaining calls. */
    assetCursor: number;
}

/**
 * Fill every remaining active day with up to `targetPerDay` slots, picking
 * hours that don't collide with `occupiedHoursByDate` and that respect
 * `min_hours_between_posts`. Used both standalone (when Gemini fails) and
 * as a top-up after a partial Gemini plan.
 */
export function fillRemainingMonth(ctx: PlannerContext, options: FillerOptions = {}): FillerResult {
    const out: PlannerSlot[] = [];
    const activeDays = new Set(ctx.settings.active_days.map((d) => d.toLowerCase()));
    const enabledTypes = new Set(ctx.settings.enabled_content_types as PlannerContentType[]);
    const targetPerDay = Math.max(1, options.targetPerDay ?? ctx.settings.max_posts_per_day);
    const minGapH = Math.max(1, ctx.settings.min_hours_between_posts);
    const occupied = options.occupiedHoursByDate ?? new Map<string, number[]>();

    const monthEnd = new Date(ctx.monthStart);
    monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);

    const now = new Date();
    const earliest = new Date(Math.max(ctx.monthStart.getTime(), now.getTime() + 60 * 60 * 1000));
    const hStart = parseInt(ctx.settings.posting_hours_start.slice(0, 2), 10);
    const hEnd = parseInt(ctx.settings.posting_hours_end.slice(0, 2), 10);

    const cursor = new Date(earliest);
    cursor.setUTCMinutes(0, 0, 0);
    if (cursor.getUTCHours() < hStart) cursor.setUTCHours(hStart, 0, 0, 0);

    const assetsByFreshness = [...ctx.assets].sort((a, b) => {
        const aLast = a.last_used_at ? Date.parse(a.last_used_at) : 0;
        const bLast = b.last_used_at ? Date.parse(b.last_used_at) : 0;
        if (a.used_count !== b.used_count) return a.used_count - b.used_count;
        return aLast - bLast;
    });

    let assetCursor = options.assetCursor ?? 0;
    const hoursPool = preferredHours(ctx);

    while (cursor < monthEnd) {
        const dayShort = DAY_SHORT[cursor.getUTCDay()];
        if (!activeDays.has(dayShort)) {
            cursor.setUTCDate(cursor.getUTCDate() + 1);
            cursor.setUTCHours(hStart, 0, 0, 0);
            continue;
        }

        const dayKey = cursor.toISOString().slice(0, 10);
        const taken: number[] = [...(occupied.get(dayKey) ?? [])];
        let dayLastType: PlannerContentType | null = null;

        let placedToday = taken.length;
        // Try each preferred hour until the day reaches targetPerDay.
        for (const hour of hoursPool) {
            if (placedToday >= targetPerDay) break;
            if (hour < hStart || hour > hEnd) continue;

            // Respect min_hours_between_posts vs all already-taken hours.
            const conflicts = taken.some((h) => Math.abs(h - hour) < minGapH);
            if (conflicts) continue;

            const ts = new Date(cursor);
            ts.setUTCHours(hour, 0, 0, 0);
            if (ts < earliest) continue;

            const asset = assetsByFreshness.length > 0
                ? assetsByFreshness[assetCursor % assetsByFreshness.length]
                : null;
            let contentType = contentTypeFor(asset);
            if (!enabledTypes.has(contentType)) {
                const firstEnabled = [...enabledTypes][0] as PlannerContentType | undefined;
                contentType = firstEnabled ?? 'text';
            }
            if (
                ctx.settings.avoid_back_to_back_same_type &&
                dayLastType !== null &&
                dayLastType === contentType &&
                enabledTypes.size > 1
            ) {
                const alt = [...enabledTypes].find((t) => t !== contentType) as PlannerContentType | undefined;
                if (alt) contentType = alt;
            }

            out.push({
                scheduled_at: ts.toISOString(),
                content_type: contentType,
                asset_ids: asset ? [asset.id] : [],
                caption: captionFor(asset, ctx, contentType),
                hashtags: defaultHashtags(ctx),
                reason: `Auto-filled draft for ${dayKey} at ${String(hour).padStart(2, '0')}:00 (slot ${placedToday + 1}/${targetPerDay}).`,
            });

            taken.push(hour);
            taken.sort((a, b) => a - b);
            placedToday += 1;
            assetCursor += 1;
            dayLastType = contentType;
        }

        cursor.setUTCDate(cursor.getUTCDate() + 1);
        cursor.setUTCHours(hStart, 0, 0, 0);
    }

    return { slots: out, assetCursor };
}

/**
 * Merge Gemini slots with filler slots. Gemini takes priority — we keep
 * every Gemini slot, then top each day up to `max_posts_per_day` using the
 * filler. The filler is rebuilt with awareness of which hours Gemini
 * already reserved so they don't collide.
 */
export function mergeWithFiller(
    geminiSlots: PlannerSlot[],
    ctx: PlannerContext,
): PlannerSlot[] {
    const occupied = new Map<string, number[]>();
    for (const s of geminiSlots) {
        const dayKey = s.scheduled_at.slice(0, 10);
        const hour = new Date(s.scheduled_at).getUTCHours();
        const arr = occupied.get(dayKey) ?? [];
        arr.push(hour);
        occupied.set(dayKey, arr);
    }

    const { slots: fillerSlots } = fillRemainingMonth(ctx, {
        occupiedHoursByDate: occupied,
        targetPerDay: ctx.settings.max_posts_per_day,
    });

    const merged = [...geminiSlots, ...fillerSlots];
    merged.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
    return merged;
}
