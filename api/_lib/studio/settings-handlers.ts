/**
 * Studio · Settings handlers
 * ─────────────────────────────────────────────────────────────────────────
 *   - studio-get-settings   GET    fetch the row, lazy-create with defaults
 *   - studio-update-settings PATCH whitelist-update + return the fresh row
 *
 * The `studio_settings` table has one row per page. Defaults match the
 * column defaults in Supabase, so a missing row is treated as "use defaults"
 * and gets materialized on first save.
 *
 * Razex Xelite — keep this file boring. UI does the heavy lifting.
 */

import type { VercelRequest } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type HandlerResult = { status: number; data: unknown };

// ─── Schema constants (kept in lockstep with the DB CHECK constraints) ─
const ALLOWED_CONTENT_TYPES = new Set(['text', 'photo', 'carousel', 'story']);
const ALLOWED_SCHEDULING_MODES = new Set(['manual', 'ai', 'hybrid']);
const ALLOWED_PLANNER_MODES = new Set(['conservative', 'balanced', 'aggressive']);
const ALLOWED_DAYS = new Set(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);

const DEFAULTS = {
    enabled_content_types: ['text', 'photo', 'carousel', 'story'] as string[],
    default_scheduling_mode: 'manual',
    approval_required_before_publish: true,
    smart_skip_enabled: false,
    auto_pause_on_bad_performance: false,
    max_posts_per_day: 3,
    active_days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    posting_hours_start: '08:00:00',
    posting_hours_end: '22:00:00',
    min_hours_between_posts: 3,
    avoid_back_to_back_same_type: true,
    ai_planner_mode: 'balanced',
    notify_in_app: true,
    notify_email: true,
    auto_analyze_on_upload: true,
    auto_extract_text_from_pdfs: true,
    allow_stock_fallback: false,
    auto_scan_fb_posts: false,
    storage_warning_threshold_pct: 80,
};

// ─── Supabase plumbing ────────────────────────────────────────────────
function url(): string {
    return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}
function anonKey(): string {
    return process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
}
function serviceKey(): string {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}
function service(): SupabaseClient {
    return createClient(url(), serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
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
    const { data } = await service()
        .from('facebook_pages')
        .select('user_id')
        .eq('page_id', pageId)
        .maybeSingle();
    return !!data && data.user_id === userId;
}

// Trim a TIME column to 'HH:MM:SS' so Postgres doesn't choke on bare 'HH:MM'.
function normalizeTime(raw: unknown, fallback: string): string {
    if (typeof raw !== 'string') return fallback;
    const m = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) return fallback;
    const h = String(Math.max(0, Math.min(23, Number(m[1])))).padStart(2, '0');
    const mm = String(Math.max(0, Math.min(59, Number(m[2])))).padStart(2, '0');
    return `${h}:${mm}:00`;
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeStringArray(raw: unknown, allowed: Set<string>, fallback: string[]): string[] {
    if (!Array.isArray(raw)) return fallback;
    const out: string[] = [];
    for (const v of raw) {
        if (typeof v === 'string' && allowed.has(v) && !out.includes(v)) out.push(v);
    }
    return out.length ? out : fallback;
}

// ─── studio-get-settings ──────────────────────────────────────────────
export async function handleStudioGetSettings(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const pageId = typeof req.query.pageId === 'string' ? req.query.pageId : '';
    if (!pageId) return { status: 400, data: { error: 'pageId required' } };
    if (!(await ownsPage(auth.userId, pageId))) return { status: 403, data: { error: 'Forbidden' } };

    const supabase = service();
    const { data, error } = await supabase
        .from('studio_settings')
        .select('*')
        .eq('page_id', pageId)
        .maybeSingle();

    if (error) return { status: 500, data: { error: error.message } };

    if (!data) {
        // Return defaults but don't write them yet — first save materializes
        // the row. This matches how Protocols / chatbot_settings behave.
        return {
            status: 200,
            data: {
                settings: { page_id: pageId, user_id: auth.userId, ...DEFAULTS },
                isDefault: true,
            },
        };
    }
    return { status: 200, data: { settings: data, isDefault: false } };
}

// ─── studio-update-settings ───────────────────────────────────────────
export async function handleStudioUpdateSettings(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const body = (req.body ?? {}) as Record<string, unknown>;
    const pageId = typeof body.pageId === 'string' ? body.pageId : '';
    if (!pageId) return { status: 400, data: { error: 'pageId required' } };
    if (!(await ownsPage(auth.userId, pageId))) return { status: 403, data: { error: 'Forbidden' } };

    // Build a sanitized payload. Anything not in this map silently gets dropped.
    const upsert: Record<string, unknown> = {
        page_id: pageId,
        user_id: auth.userId,
        updated_at: new Date().toISOString(),
    };

    if ('enabled_content_types' in body) {
        upsert.enabled_content_types = sanitizeStringArray(
            body.enabled_content_types,
            ALLOWED_CONTENT_TYPES,
            DEFAULTS.enabled_content_types,
        );
    }
    if ('default_scheduling_mode' in body) {
        upsert.default_scheduling_mode = ALLOWED_SCHEDULING_MODES.has(String(body.default_scheduling_mode))
            ? String(body.default_scheduling_mode)
            : DEFAULTS.default_scheduling_mode;
    }
    if ('approval_required_before_publish' in body) {
        upsert.approval_required_before_publish = body.approval_required_before_publish === true;
    }
    if ('smart_skip_enabled' in body) {
        upsert.smart_skip_enabled = body.smart_skip_enabled === true;
    }
    if ('auto_pause_on_bad_performance' in body) {
        upsert.auto_pause_on_bad_performance = body.auto_pause_on_bad_performance === true;
    }
    if ('max_posts_per_day' in body) {
        upsert.max_posts_per_day = clampInt(body.max_posts_per_day, 1, 5, DEFAULTS.max_posts_per_day);
    }
    if ('active_days' in body) {
        upsert.active_days = sanitizeStringArray(body.active_days, ALLOWED_DAYS, DEFAULTS.active_days);
    }
    if ('posting_hours_start' in body) {
        upsert.posting_hours_start = normalizeTime(body.posting_hours_start, DEFAULTS.posting_hours_start);
    }
    if ('posting_hours_end' in body) {
        upsert.posting_hours_end = normalizeTime(body.posting_hours_end, DEFAULTS.posting_hours_end);
    }
    if ('min_hours_between_posts' in body) {
        upsert.min_hours_between_posts = clampInt(body.min_hours_between_posts, 0, 12, DEFAULTS.min_hours_between_posts);
    }
    if ('avoid_back_to_back_same_type' in body) {
        upsert.avoid_back_to_back_same_type = body.avoid_back_to_back_same_type === true;
    }
    if ('ai_planner_mode' in body) {
        upsert.ai_planner_mode = ALLOWED_PLANNER_MODES.has(String(body.ai_planner_mode))
            ? String(body.ai_planner_mode)
            : DEFAULTS.ai_planner_mode;
    }
    if ('notify_in_app' in body) upsert.notify_in_app = body.notify_in_app === true;
    if ('notify_email' in body) upsert.notify_email = body.notify_email === true;
    if ('auto_analyze_on_upload' in body) upsert.auto_analyze_on_upload = body.auto_analyze_on_upload === true;
    if ('auto_extract_text_from_pdfs' in body) upsert.auto_extract_text_from_pdfs = body.auto_extract_text_from_pdfs === true;
    if ('allow_stock_fallback' in body) upsert.allow_stock_fallback = body.allow_stock_fallback === true;
    if ('auto_scan_fb_posts' in body) upsert.auto_scan_fb_posts = body.auto_scan_fb_posts === true;
    if ('storage_warning_threshold_pct' in body) {
        upsert.storage_warning_threshold_pct = clampInt(body.storage_warning_threshold_pct, 50, 99, DEFAULTS.storage_warning_threshold_pct);
    }

    // Sanity: posting_hours_start must be earlier than posting_hours_end.
    // This needs to handle PARTIAL updates — if the caller only patched
    // one of the two, we coalesce the missing side from the existing row
    // before comparing. Otherwise a single-field update could silently
    // bypass the check.
    //
    // Razex Xelite — the previous version only validated when both were
    // present, leaving partial updates as a back door.
    const supabase = service();
    const startTouched = typeof upsert.posting_hours_start === 'string';
    const endTouched = typeof upsert.posting_hours_end === 'string';
    if (startTouched || endTouched) {
        let startVal = upsert.posting_hours_start as string | undefined;
        let endVal = upsert.posting_hours_end as string | undefined;

        if (!startTouched || !endTouched) {
            const { data: existing } = await supabase
                .from('studio_settings')
                .select('posting_hours_start, posting_hours_end')
                .eq('page_id', pageId)
                .maybeSingle();
            if (!startTouched) {
                startVal = (existing?.posting_hours_start as string | undefined)
                    ?? DEFAULTS.posting_hours_start;
            }
            if (!endTouched) {
                endVal = (existing?.posting_hours_end as string | undefined)
                    ?? DEFAULTS.posting_hours_end;
            }
        }

        if (typeof startVal === 'string' && typeof endVal === 'string' && startVal >= endVal) {
            return {
                status: 400,
                data: { error: 'posting_hours_start must be earlier than posting_hours_end' },
            };
        }
    }

    const { data, error } = await supabase
        .from('studio_settings')
        .upsert(upsert, { onConflict: 'page_id' })
        .select()
        .single();

    if (error) return { status: 500, data: { error: error.message } };
    return { status: 200, data: { settings: data } };
}
