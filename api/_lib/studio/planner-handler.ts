/**
 * Studio · AI Monthly Planner — HTTP handler
 * ─────────────────────────────────────────────────────────────────────────
 * POST /api/utils?action=studio-generate-monthly-plan
 * body: { pageId: string, monthStart: 'YYYY-MM-01', plannerMode?: 'conservative'|'balanced'|'aggressive' }
 *
 * Verifies the user owns the page, then triggers the monthly planner. The
 * call is synchronous — Vercel function timeout is 300s so the ~30-60s
 * Gemini call fits comfortably.
 *
 * Razex Xelite — thin wrapper. All logic lives in the planner module.
 */

import type { VercelRequest } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { runMonthlyPlanner } from '../background-tasks/studio/monthly-planner/index.js';
import type { PlannerMode } from '../background-tasks/studio/monthly-planner/types.js';

type HandlerResult = { status: number; data: unknown };

const VALID_MODES: ReadonlySet<PlannerMode> = new Set(['conservative', 'balanced', 'aggressive']);
const MONTH_START_RE = /^\d{4}-\d{2}-01$/;

function url(): string {
    return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}
function anonKey(): string {
    return process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
}
function serviceKey(): string {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

async function verifyJwt(req: VercelRequest): Promise<{ userId: string } | { error: string; status: number }> {
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) return { error: 'Missing Authorization header', status: 401 };
    const jwt = auth.slice(7).trim();
    if (!jwt) return { error: 'Invalid Authorization header', status: 401 };
    const sb = createClient(url(), anonKey(), { auth: { persistSession: false } });
    const { data, error } = await sb.auth.getUser(jwt);
    if (error || !data.user) return { error: 'Unauthorized', status: 401 };
    return { userId: data.user.id };
}

async function ownsPage(userId: string, pageId: string): Promise<boolean> {
    const sb = createClient(url(), serviceKey(), { auth: { persistSession: false } });
    const { data } = await sb.from('facebook_pages').select('user_id').eq('page_id', pageId).maybeSingle();
    return !!data && data.user_id === userId;
}

/**
 * Quick diagnostics for the failure toast — runs in ~50ms, never throws.
 * Tells the user exactly how many assets and remaining days they have.
 */
async function loadFailureDiagnostics(pageId: string, monthStart: Date): Promise<{
    assetsReady: number;
    eventsThisMonth: number;
    daysRemaining: number;
}> {
    const sb = createClient(url(), serviceKey(), { auth: { persistSession: false } });

    const monthEnd = new Date(monthStart);
    monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const startForRemaining = today > monthStart ? today : monthStart;
    const daysRemaining = Math.max(
        0,
        Math.ceil((monthEnd.getTime() - startForRemaining.getTime()) / (24 * 60 * 60 * 1000)),
    );

    try {
        const [assets, events] = await Promise.all([
            sb.from('studio_assets')
                .select('id', { count: 'exact', head: true })
                .eq('page_id', pageId)
                .eq('status', 'ready'),
            sb.from('studio_events')
                .select('id', { count: 'exact', head: true })
                .eq('page_id', pageId)
                .gte('event_date', monthStart.toISOString().slice(0, 10))
                .lt('event_date', monthEnd.toISOString().slice(0, 10)),
        ]);
        return {
            assetsReady: assets.count ?? 0,
            eventsThisMonth: events.count ?? 0,
            daysRemaining,
        };
    } catch {
        return { assetsReady: 0, eventsThisMonth: 0, daysRemaining };
    }
}

export async function handleStudioGenerateMonthlyPlan(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const body = (req.body ?? {}) as Record<string, unknown>;
    const pageId = typeof body.pageId === 'string' ? body.pageId : '';
    const monthStartRaw = typeof body.monthStart === 'string' ? body.monthStart : '';
    const plannerModeRaw = typeof body.plannerMode === 'string' ? body.plannerMode : '';

    if (!pageId) return { status: 400, data: { error: 'pageId required' } };
    if (!MONTH_START_RE.test(monthStartRaw)) {
        return { status: 400, data: { error: 'monthStart must be YYYY-MM-01' } };
    }
    const monthStart = new Date(monthStartRaw + 'T00:00:00Z');
    if (Number.isNaN(monthStart.getTime())) {
        return { status: 400, data: { error: 'invalid monthStart' } };
    }

    const plannerMode: PlannerMode | undefined = VALID_MODES.has(plannerModeRaw as PlannerMode)
        ? (plannerModeRaw as PlannerMode)
        : undefined;

    if (!(await ownsPage(auth.userId, pageId))) {
        return { status: 403, data: { error: 'Forbidden' } };
    }

    try {
        const result = await runMonthlyPlanner({
            pageId,
            userId: auth.userId,
            monthStart,
            plannerMode,
        });

        if (!result) {
            const diag = await loadFailureDiagnostics(pageId, monthStart);
            const reasons: string[] = [];
            if (diag.daysRemaining <= 0) {
                reasons.push('this month is over — switch to next month');
            } else if (diag.assetsReady === 0 && diag.eventsThisMonth === 0) {
                reasons.push('no ready assets and no events — add at least 3 assets to your library first');
            } else {
                // We do have raw material and active days — the planner
                // itself choked. Give a real diagnostic instead of misleading
                // the user about asset counts.
                reasons.push(
                    `${diag.assetsReady} ready asset${diag.assetsReady === 1 ? '' : 's'}, ` +
                    `${diag.daysRemaining} day${diag.daysRemaining === 1 ? '' : 's'} left, ` +
                    'but the AI returned an empty plan. Try again — if it keeps happening, ' +
                    'check your Studio Settings (active days, posting hours, enabled content types).',
                );
            }
            const detail = reasons.join(' · ');

            return {
                status: 502,
                data: {
                    error: `Planner could not build a plan: ${detail}`,
                    diagnostics: diag,
                },
            };
        }

        return {
            status: 200,
            data: {
                planId: result.planId,
                insertedSlots: 0, // Nothing committed yet — frontend stages as drafts.
                draftSlots: result.slots,
                summary: result.summary,
            },
        };
    } catch (err) {
        console.error('[studio-generate-monthly-plan] failed', err);
        return {
            status: 500,
            data: { error: err instanceof Error ? err.message : 'Planner failed' },
        };
    }
}
