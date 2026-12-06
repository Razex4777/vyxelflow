/**
 * Studio · Monthly Planner — orchestrator
 * ─────────────────────────────────────────────────────────────────────────
 * Phase 4: read everything → call Gemini → return validated slot list.
 *
 *   1. loadPlannerContext()   — brand, niche, assets, events, settings,
 *                                insights cache, last-20-posts performance
 *   2. runDirector()          — Gemini 3.1 Flash with key rotation +
 *                                response sanitizer (clamps month / hours /
 *                                day cap / gap / asset reuse / spam-stack)
 *   3. studio_ai_plans insert  — snapshot for reproducibility (no slots)
 *   4. return slots            — frontend stages them as local drafts so the
 *                                user can review behind UnsavedChangesBanner
 *                                and commit (or reset) like a manual edit.
 *
 * Razex Xelite — heavy lifting in:
 *   - context-loader.ts  (data fetch)
 *   - prompt.ts          (system + user message)
 *   - director.ts        (Gemini call + sanitize + spam-stack defuse)
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadPlannerContext } from './context-loader.js';
import { runDirector } from './director.js';
import { mergeWithFiller } from './filler.js';
import type {
    MonthlyPlannerInput,
    MonthlyPlannerResult,
} from './types.js';

export type {
    MonthlyPlannerInput,
    MonthlyPlannerResult,
    PlannerSlot,
} from './types.js';

function url(): string {
    return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}
function serviceKey(): string {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}
function service(): SupabaseClient {
    return createClient(url(), serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
}

function ensureFirstOfMonthUTC(d: Date): Date {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 0, 0, 0));
}

export async function runMonthlyPlanner(input: MonthlyPlannerInput): Promise<MonthlyPlannerResult | null> {
    const monthStart = ensureFirstOfMonthUTC(input.monthStart);
    console.log(`[Studio · MonthlyPlanner] page=${input.pageId} month=${monthStart.toISOString().slice(0, 10)} mode=${input.plannerMode ?? 'default'}`);

    // Days remaining (today inclusive) inside this month — used in error
    // diagnostics so the frontend can tell the user "only N days left".
    const monthEnd = new Date(monthStart);
    monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const startForRemaining = today > monthStart ? today : monthStart;
    const daysRemaining = Math.max(
        0,
        Math.ceil((monthEnd.getTime() - startForRemaining.getTime()) / (24 * 60 * 60 * 1000)),
    );

    // 1. Load everything in parallel.
    const ctx = await loadPlannerContext({
        pageId: input.pageId,
        monthStart,
        plannerMode: input.plannerMode,
    });
    if (!ctx) {
        console.error('[Studio · MonthlyPlanner] context load failed — page or token missing');
        return null;
    }

    // 2. Run director (Gemini + validate + spam-defuse).
    const { slots: geminiSlots, raw } = await runDirector(ctx);

    console.log(
        `[Studio · MonthlyPlanner] settings: types=[${ctx.settings.enabled_content_types.join(',')}] ` +
        `days=[${ctx.settings.active_days.join(',')}] hours=${ctx.settings.posting_hours_start}-${ctx.settings.posting_hours_end} ` +
        `max/day=${ctx.settings.max_posts_per_day} | assets=${ctx.assets.length} events=${ctx.events.length}`,
    );

    // 3. Top up every remaining active day to `max_posts_per_day`. Gemini
    //    keeps priority (every Gemini slot survives); the filler only
    //    plugs in the missing slots for each day until the cap is hit.
    //    Even with zero Gemini output, the filler still hands back a
    //    complete plan from today through end-of-month.
    const slots = mergeWithFiller(geminiSlots, ctx);

    if (slots.length === 0) {
        console.error(
            '[Studio · MonthlyPlanner] zero slots after merge — likely the active-days window leaves no plannable days.\n' +
            `  → active_days=${ctx.settings.active_days.join(',')} \n` +
            `  → posting hours=${ctx.settings.posting_hours_start}-${ctx.settings.posting_hours_end} \n` +
            `  → days remaining in month: ${daysRemaining}`,
        );
        return null;
    }
    console.log(`[Studio · MonthlyPlanner] gemini=${geminiSlots.length} → merged=${slots.length} (target ${ctx.settings.max_posts_per_day}/day)`);

    // 3. Persist plan snapshot for reproducibility. Slots are NOT written to
    //    studio_calendar_slots here — the frontend stages them as local
    //    drafts so the existing UnsavedChangesBanner runs the review/commit
    //    flow (same path as manual edits).
    const supabase = service();
    let planId: string | null = null;
    try {
        const { data: planRow, error: planErr } = await supabase
            .from('studio_ai_plans')
            .insert({
                page_id: input.pageId,
                user_id: input.userId,
                plan_for_month: monthStart.toISOString().slice(0, 10),
                insights_snapshot: ctx.insights ?? {},
                niche_snapshot: ctx.niche,
                events_snapshot: { events: ctx.events },
                asset_pool_size: ctx.assets.length,
                raw_response: { slots, model_raw: raw ? String(raw).slice(0, 12000) : null },
                total_slots: slots.length,
                status: 'pending',
            })
            .select('id')
            .single();

        if (planErr) {
            // Snapshot is best-effort; never fail the whole call on logging.
            console.warn('[Studio · MonthlyPlanner] plan snapshot insert failed', planErr.message);
        } else if (planRow) {
            planId = planRow.id as string;
        }
    } catch (err) {
        console.warn('[Studio · MonthlyPlanner] plan snapshot threw', err instanceof Error ? err.message : err);
    }

    console.log(`[Studio · MonthlyPlanner] returned ${slots.length} draft slots (plan=${planId ?? 'unsaved'})`);

    return {
        planId: planId ?? '',
        slots,
        totalSlots: slots.length,
        rawResponse: raw,
        summary: {
            assetsConsidered: ctx.assets.length,
            eventsConsidered: ctx.events.length,
            recentPostsConsidered: ctx.recentPosts.length,
            insightsAvailable: ctx.insights !== null,
            daysRemaining,
        },
    };
}
