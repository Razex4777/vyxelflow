/**
 * Studio · Calendar slot CRUD handlers
 * ─────────────────────────────────────────────────────────────────────────
 * Manual-mode endpoints for the Content Calendar (Phase 2 of the plan).
 *   - studio-create-slot          POST   one slot
 *   - studio-update-slot          PATCH  edit caption / time / status / refs
 *   - studio-delete-slot          DELETE remove from the grid
 *   - studio-bulk-save-slots      POST   commit AI-generated draft slots in
 *                                        one shot (used by the planner)
 *
 * Razex Xelite — keep it boring. Just typed Supabase reads/writes scoped
 * by page-ownership and field whitelisting.
 */

import type { VercelRequest } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type HandlerResult = { status: number; data: unknown };

// Razex Xelite — keep this in lockstep with the studio_calendar_slots
// content_type CHECK constraint and the frontend STUDIO_CONTENT_TYPES list.
// reel / video / live / poll / auto are intentionally absent — see the
// monthly-planner/types.ts comment for the rationale.
const ALLOWED_CONTENT_TYPES = ['text', 'photo', 'carousel', 'story'] as const;
const ALLOWED_STATUSES = ['draft', 'scheduled', 'awaiting_user', 'publishing', 'published', 'failed', 'skipped'] as const;
const ALLOWED_SOURCES = ['manual', 'ai_planner', 'ai_regenerated'] as const;
const ALLOWED_PUBLISH_MODES = ['auto', 'manual', 'smart'] as const;

type ContentType = typeof ALLOWED_CONTENT_TYPES[number];
type SlotStatus = typeof ALLOWED_STATUSES[number];
type SlotSource = typeof ALLOWED_SOURCES[number];
type PublishMode = typeof ALLOWED_PUBLISH_MODES[number];

// ─── Supabase scaffolding ─────────────────────────────────────────────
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

async function ownsSlot(userId: string, slotId: string): Promise<{ ok: boolean; pageId?: string }> {
    const { data } = await service()
        .from('studio_calendar_slots')
        .select('user_id, page_id')
        .eq('id', slotId)
        .maybeSingle();
    if (!data || data.user_id !== userId) return { ok: false };
    return { ok: true, pageId: data.page_id };
}

// ─── Body validators ──────────────────────────────────────────────────
interface SlotInput {
    pageId: string;
    scheduled_at: string;       // ISO timestamp
    content_type: ContentType;
    status?: SlotStatus;
    source?: SlotSource;
    caption?: string | null;
    hashtags?: string[];
    asset_ids?: string[];
    auto_publish?: boolean;
    publish_mode?: PublishMode;
    ai_plan_id?: string | null;
}

function parseSlotInput(raw: unknown): SlotInput | string {
    const body = (raw ?? {}) as Record<string, unknown>;
    const pageId = typeof body.pageId === 'string' ? body.pageId : '';
    const scheduledAt = typeof body.scheduled_at === 'string' ? body.scheduled_at : '';
    const contentTypeRaw = typeof body.content_type === 'string' ? body.content_type : '';
    if (!pageId) return 'pageId required';
    if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt))) return 'scheduled_at must be a valid ISO timestamp';
    if (!(ALLOWED_CONTENT_TYPES as readonly string[]).includes(contentTypeRaw)) return 'invalid content_type';

    const status = (ALLOWED_STATUSES as readonly string[]).includes(body.status as string)
        ? (body.status as SlotStatus)
        : 'draft';
    const source = (ALLOWED_SOURCES as readonly string[]).includes(body.source as string)
        ? (body.source as SlotSource)
        : 'manual';
    const caption = typeof body.caption === 'string' ? body.caption.slice(0, 4000) : null;
    const hashtags = Array.isArray(body.hashtags)
        ? body.hashtags.filter((t): t is string => typeof t === 'string').slice(0, 30)
        : [];
    const assetIds = Array.isArray(body.asset_ids)
        ? body.asset_ids.filter((t): t is string => typeof t === 'string').slice(0, 10)
        : [];
    const autoPublish = body.auto_publish === true;
    const publishMode: PublishMode = (ALLOWED_PUBLISH_MODES as readonly string[]).includes(body.publish_mode as string)
        ? (body.publish_mode as PublishMode)
        : (autoPublish ? 'auto' : 'manual');
    const aiPlanId = typeof body.ai_plan_id === 'string' ? body.ai_plan_id : null;

    return {
        pageId,
        scheduled_at: scheduledAt,
        content_type: contentTypeRaw as ContentType,
        status,
        source,
        caption,
        hashtags,
        asset_ids: assetIds,
        // Keep auto_publish in sync with publish_mode so the existing
        // auto-publish gate in the orchestrator still works for old code.
        auto_publish: publishMode === 'auto' || publishMode === 'smart',
        publish_mode: publishMode,
        ai_plan_id: aiPlanId,
    };
}

function isoToDate(iso: string): string {
    return iso.slice(0, 10); // YYYY-MM-DD
}

// ─── studio-create-slot ───────────────────────────────────────────────
export async function handleStudioCreateSlot(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };
    const parsed = parseSlotInput(req.body);
    if (typeof parsed === 'string') return { status: 400, data: { error: parsed } };
    if (!(await ownsPage(auth.userId, parsed.pageId))) return { status: 403, data: { error: 'Forbidden' } };

    const { data, error } = await service()
        .from('studio_calendar_slots')
        .insert({
            page_id: parsed.pageId,
            user_id: auth.userId,
            scheduled_at: parsed.scheduled_at,
            scheduled_date: isoToDate(parsed.scheduled_at),
            content_type: parsed.content_type,
            status: parsed.status,
            source: parsed.source,
            caption: parsed.caption,
            hashtags: parsed.hashtags,
            asset_ids: parsed.asset_ids,
            auto_publish: parsed.auto_publish,
            publish_mode: parsed.publish_mode,
            ai_plan_id: parsed.ai_plan_id,
        })
        .select()
        .single();
    if (error || !data) return { status: 500, data: { error: error?.message || 'create failed' } };
    return { status: 200, data: { slot: data } };
}

// ─── studio-update-slot ───────────────────────────────────────────────
export async function handleStudioUpdateSlot(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const body = (req.body ?? {}) as Record<string, unknown>;
    const slotId = typeof body.slotId === 'string' ? body.slotId : '';
    if (!slotId) return { status: 400, data: { error: 'slotId required' } };

    const ownership = await ownsSlot(auth.userId, slotId);
    if (!ownership.ok) return { status: 403, data: { error: 'Forbidden' } };

    // Whitelist mutable fields
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.scheduled_at === 'string' && !Number.isNaN(Date.parse(body.scheduled_at))) {
        update.scheduled_at = body.scheduled_at;
        update.scheduled_date = isoToDate(body.scheduled_at);
    }
    if ((ALLOWED_CONTENT_TYPES as readonly string[]).includes(body.content_type as string)) {
        update.content_type = body.content_type;
    }
    if ((ALLOWED_STATUSES as readonly string[]).includes(body.status as string)) {
        update.status = body.status;
    }
    if (typeof body.caption === 'string') update.caption = body.caption.slice(0, 4000);
    if (Array.isArray(body.hashtags)) update.hashtags = body.hashtags.filter((t): t is string => typeof t === 'string').slice(0, 30);
    if (Array.isArray(body.asset_ids)) update.asset_ids = body.asset_ids.filter((t): t is string => typeof t === 'string').slice(0, 10);
    if (typeof body.auto_publish === 'boolean') update.auto_publish = body.auto_publish;
    if ((ALLOWED_PUBLISH_MODES as readonly string[]).includes(body.publish_mode as string)) {
        update.publish_mode = body.publish_mode;
        // Keep auto_publish in sync so the orchestrator's gate is correct
        // even for callers that only set one of the two fields.
        update.auto_publish = body.publish_mode === 'auto' || body.publish_mode === 'smart';
    }

    const { data, error } = await service()
        .from('studio_calendar_slots')
        .update(update)
        .eq('id', slotId)
        .select()
        .single();
    if (error || !data) return { status: 500, data: { error: error?.message || 'update failed' } };
    return { status: 200, data: { slot: data } };
}

// ─── studio-delete-slot ───────────────────────────────────────────────
export async function handleStudioDeleteSlot(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const body = (req.body ?? {}) as Record<string, unknown>;
    const slotId = typeof body.slotId === 'string' ? body.slotId : '';
    if (!slotId) return { status: 400, data: { error: 'slotId required' } };

    const ownership = await ownsSlot(auth.userId, slotId);
    if (!ownership.ok) return { status: 403, data: { error: 'Forbidden' } };

    const { error } = await service().from('studio_calendar_slots').delete().eq('id', slotId);
    if (error) return { status: 500, data: { error: error.message } };
    return { status: 200, data: { success: true } };
}

// ─── studio-bulk-save-slots ───────────────────────────────────────────
// POST /api/utils?action=studio-bulk-save-slots
// body: { pageId, slots: SlotInput[], replaceMonthStart?: 'YYYY-MM-01' }
// If replaceMonthStart is provided, we delete all existing draft slots in
// that month before inserting (used when accepting an AI-generated plan).
export async function handleStudioBulkSaveSlots(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const body = (req.body ?? {}) as Record<string, unknown>;
    const pageId = typeof body.pageId === 'string' ? body.pageId : '';
    const slotsRaw = Array.isArray(body.slots) ? body.slots : [];
    const replaceMonthStart = typeof body.replaceMonthStart === 'string' ? body.replaceMonthStart : null;

    if (!pageId) return { status: 400, data: { error: 'pageId required' } };
    if (!(await ownsPage(auth.userId, pageId))) return { status: 403, data: { error: 'Forbidden' } };

    // Validate every slot — bail on the first bad one (transactional vibe)
    const validated: SlotInput[] = [];
    for (const raw of slotsRaw) {
        const parsed = parseSlotInput({ ...(raw as object), pageId });
        if (typeof parsed === 'string') return { status: 400, data: { error: `slot rejected: ${parsed}` } };
        validated.push(parsed);
    }

    const supabase = service();

    // Optional clean slate for the month — only `draft` rows so we don't
    // accidentally nuke already-published or in-flight slots.
    if (replaceMonthStart && /^\d{4}-\d{2}-01$/.test(replaceMonthStart)) {
        const start = new Date(replaceMonthStart);
        const end = new Date(start);
        end.setMonth(end.getMonth() + 1);
        const { error: delErr } = await supabase
            .from('studio_calendar_slots')
            .delete()
            .eq('page_id', pageId)
            .eq('status', 'draft')
            .gte('scheduled_at', start.toISOString())
            .lt('scheduled_at', end.toISOString());
        if (delErr) {
            // Razex Xelite — we used to swallow this error, then keep
            // inserting on top of stale drafts. Bail out cleanly so the
            // user sees the failure and the calendar isn't left half-stale.
            console.error('[studio-bulk-save-slots] clean-slate delete failed', delErr);
            return { status: 500, data: { error: `clean-slate failed: ${delErr.message}` } };
        }
    }

    if (validated.length === 0) {
        return { status: 200, data: { inserted: 0, slots: [] } };
    }

    const rows = validated.map((s) => ({
        page_id: pageId,
        user_id: auth.userId,
        scheduled_at: s.scheduled_at,
        scheduled_date: isoToDate(s.scheduled_at),
        content_type: s.content_type,
        status: s.status,
        source: s.source,
        caption: s.caption,
        hashtags: s.hashtags,
        asset_ids: s.asset_ids,
        auto_publish: s.auto_publish,
        publish_mode: s.publish_mode,
        ai_plan_id: s.ai_plan_id,
    }));

    const { data, error } = await supabase.from('studio_calendar_slots').insert(rows).select();
    if (error) return { status: 500, data: { error: error.message } };
    return { status: 200, data: { inserted: data?.length ?? 0, slots: data ?? [] } };
}
