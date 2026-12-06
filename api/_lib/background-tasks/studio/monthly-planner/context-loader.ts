/**
 * Studio · Monthly Planner — context loader.
 * ─────────────────────────────────────────────────────────────────────────
 * Hits Supabase + Graph v25 to assemble *everything* the planner needs in
 * parallel, then hands a single `PlannerContext` blob back to the director.
 *
 * Razex Xelite — separated from the model call so retries don't re-fetch.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
    PlannerAsset,
    PlannerBrandKit,
    PlannerContext,
    PlannerEvent,
    PlannerInsightsCache,
    PlannerMode,
    PlannerNiche,
    PlannerRecentPostStat,
    PlannerSettings,
} from './types.js';

const FB_API = 'https://graph.facebook.com/v25.0';
const FB_BATCH_CHUNK = 50;
const RECENT_POSTS_LIMIT = 20;

function url(): string {
    return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}
function serviceKey(): string {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}
function service(): SupabaseClient {
    return createClient(url(), serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
}

// Razex Xelite — must stay in lockstep with the studio_calendar_slots
// content_type CHECK constraint, frontend STUDIO_CONTENT_TYPES, and the
// PlannerContentType union. Reels / videos / lives / polls are out — see
// `monthly-planner/types.ts` for the rationale. If `studio_settings` is
// missing for a page, this fallback is what reaches Gemini, so any drift
// here would silently re-introduce unsupported types.
const DEFAULT_SETTINGS: PlannerSettings = {
    max_posts_per_day: 3,
    active_days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    posting_hours_start: '08:00:00',
    posting_hours_end: '22:00:00',
    min_hours_between_posts: 3,
    avoid_back_to_back_same_type: true,
    enabled_content_types: ['text', 'photo', 'carousel', 'story'],
    ai_planner_mode: 'balanced',
};

const DEFAULT_NICHE: PlannerNiche = {
    niche: null,
    primary_topics: [],
    forbidden_topics: [],
    preferred_tone: null,
    language: null,
    posting_frequency: null,
    goals: [],
    notes: null,
};

const DEFAULT_BRAND: PlannerBrandKit = {
    primary_color: null,
    secondary_color: null,
    accent_color: null,
    brand_voice: null,
    do_phrases: [],
    dont_phrases: [],
};

function safeNumber(v: unknown): number | null {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    return null;
}

function asArray<T>(v: unknown): T[] {
    return Array.isArray(v) ? (v as T[]) : [];
}

// ─── Recent post performance via Graph v25 ───────────────────────────
async function loadRecentPostStats(pageId: string, accessToken: string): Promise<PlannerRecentPostStat[]> {
    try {
        const u = new URL(`${FB_API}/${pageId}/posts`);
        u.searchParams.set('access_token', accessToken);
        u.searchParams.set('limit', String(RECENT_POSTS_LIMIT));
        u.searchParams.set('fields', [
            'id',
            'message',
            'created_time',
            'shares',
            'comments.limit(0).summary(true)',
            'reactions.limit(0).summary(true)',
            'reactions.type(LIKE).limit(0).summary(total_count).as(r_like)',
        ].join(','));

        const res = await fetch(u.toString());
        if (!res.ok) return [];
        const json = await res.json() as { data?: Array<Record<string, unknown>> };
        const rows = Array.isArray(json.data) ? json.data : [];

        const stats: PlannerRecentPostStat[] = rows.map((r): PlannerRecentPostStat => {
            const sumCount = (k: string) => safeNumber(
                (r[k] as { summary?: { total_count?: number } } | undefined)?.summary?.total_count,
            ) ?? 0;
            return {
                post_id: String(r.id),
                created_time: typeof r.created_time === 'string' ? r.created_time : new Date().toISOString(),
                content_summary: typeof r.message === 'string' ? r.message.slice(0, 220) : null,
                likes: sumCount('r_like'),
                comments: sumCount('comments'),
                shares: safeNumber((r.shares as { count?: number } | undefined)?.count) ?? 0,
                impressions: null,
                reach: null,
                engaged_users: null,
            };
        });

        // Layer on lifetime insights via Batch API.
        const ids = stats.map((s) => s.post_id);
        if (ids.length === 0) return stats;

        const metrics = 'post_impressions,post_impressions_unique,post_engaged_users';
        for (let i = 0; i < ids.length; i += FB_BATCH_CHUNK) {
            const chunk = ids.slice(i, i + FB_BATCH_CHUNK);
            const batch = chunk.map((id) => ({
                method: 'GET',
                relative_url: `${id}/insights?metric=${metrics}&period=lifetime`,
            }));

            try {
                const res = await fetch(`${FB_API}/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ access_token: accessToken, batch: JSON.stringify(batch) }),
                });
                if (!res.ok) continue;
                const results = await res.json() as Array<{ code: number; body: string }>;

                chunk.forEach((id, idx) => {
                    try {
                        const entry = results[idx];
                        if (!entry || entry.code !== 200) return;
                        const body = JSON.parse(entry.body) as {
                            data?: Array<{ name: string; values?: Array<{ value: number }> }>;
                        };
                        const arr = Array.isArray(body.data) ? body.data : [];
                        const pick = (name: string) => safeNumber(arr.find((m) => m.name === name)?.values?.[0]?.value);
                        const target = stats.find((s) => s.post_id === id);
                        if (target) {
                            target.impressions = pick('post_impressions');
                            target.reach = pick('post_impressions_unique');
                            target.engaged_users = pick('post_engaged_users');
                        }
                    } catch { /* skip per-post failures */ }
                });
            } catch { /* skip chunk */ }
        }

        return stats;
    } catch (err) {
        console.error('[MonthlyPlanner] loadRecentPostStats failed', err instanceof Error ? err.message : err);
        return [];
    }
}

// ─── Core loader ─────────────────────────────────────────────────────
export async function loadPlannerContext(args: {
    pageId: string;
    monthStart: Date;
    plannerMode?: PlannerMode;
}): Promise<PlannerContext | null> {
    const supabase = service();
    const { pageId, monthStart } = args;

    const monthEnd = new Date(monthStart);
    monthEnd.setMonth(monthEnd.getMonth() + 1);

    const [
        pageRow,
        nicheRow,
        brandRow,
        settingsRow,
        eventsRows,
        assetsRows,
        insightsRow,
    ] = await Promise.all([
        supabase.from('facebook_pages').select('page_name, access_token').eq('page_id', pageId).maybeSingle(),
        supabase.from('studio_niche_profile').select('*').eq('page_id', pageId).maybeSingle(),
        supabase.from('studio_brand_kit').select('*').eq('page_id', pageId).maybeSingle(),
        supabase.from('studio_settings').select('*').eq('page_id', pageId).maybeSingle(),
        supabase.from('studio_events')
            .select('title, description, event_date, event_type, importance')
            .eq('page_id', pageId)
            .gte('event_date', monthStart.toISOString().slice(0, 10))
            .lt('event_date', monthEnd.toISOString().slice(0, 10))
            .order('event_date', { ascending: true }),
        supabase.from('studio_assets')
            .select('id, type, title, description, ai_summary, lifecycle, topic, tone, used_count, last_used_at, status')
            .eq('page_id', pageId)
            .eq('status', 'ready')
            .order('last_used_at', { ascending: true, nullsFirst: true })
            .limit(60),
        supabase.from('studio_insights_cache').select('*').eq('page_id', pageId).maybeSingle(),
    ]);

    if (!pageRow.data) return null;
    const accessToken = pageRow.data.access_token as string;
    if (!accessToken) return null;

    const niche: PlannerNiche = nicheRow.data
        ? {
            niche: (nicheRow.data.niche as string | null) ?? null,
            primary_topics: asArray<string>(nicheRow.data.primary_topics),
            forbidden_topics: asArray<string>(nicheRow.data.forbidden_topics),
            preferred_tone: (nicheRow.data.preferred_tone as string | null) ?? null,
            language: (nicheRow.data.language as string | null) ?? null,
            posting_frequency: (nicheRow.data.posting_frequency as string | null) ?? null,
            goals: asArray<string>(nicheRow.data.goals),
            notes: (nicheRow.data.notes as string | null) ?? null,
        }
        : DEFAULT_NICHE;

    const brandKit: PlannerBrandKit = brandRow.data
        ? {
            primary_color: (brandRow.data.primary_color as string | null) ?? null,
            secondary_color: (brandRow.data.secondary_color as string | null) ?? null,
            accent_color: (brandRow.data.accent_color as string | null) ?? null,
            brand_voice: (brandRow.data.brand_voice as string | null) ?? null,
            do_phrases: asArray<string>(brandRow.data.do_phrases),
            dont_phrases: asArray<string>(brandRow.data.dont_phrases),
        }
        : DEFAULT_BRAND;

    const VALID_TYPES = new Set(['text', 'photo', 'carousel', 'story']);
    const sanitizeTypes = (raw: string[]): string[] => {
        const filtered = raw.filter((t) => VALID_TYPES.has(t));
        return filtered.length > 0 ? filtered : DEFAULT_SETTINGS.enabled_content_types;
    };

    const settings: PlannerSettings = settingsRow.data
        ? {
            max_posts_per_day: (settingsRow.data.max_posts_per_day as number) ?? DEFAULT_SETTINGS.max_posts_per_day,
            active_days: asArray<string>(settingsRow.data.active_days).length > 0
                ? asArray<string>(settingsRow.data.active_days)
                : DEFAULT_SETTINGS.active_days,
            posting_hours_start: (settingsRow.data.posting_hours_start as string) ?? DEFAULT_SETTINGS.posting_hours_start,
            posting_hours_end: (settingsRow.data.posting_hours_end as string) ?? DEFAULT_SETTINGS.posting_hours_end,
            min_hours_between_posts: (settingsRow.data.min_hours_between_posts as number) ?? DEFAULT_SETTINGS.min_hours_between_posts,
            avoid_back_to_back_same_type: (settingsRow.data.avoid_back_to_back_same_type as boolean) ?? DEFAULT_SETTINGS.avoid_back_to_back_same_type,
            // Razex Xelite — sanitize at the boundary. Older rows may still
            // carry 'reel' / 'video' / 'live' / 'poll' / 'auto'; any of those
            // would bleed into Gemini's prompt and cause valid Gemini output
            // to be rejected downstream. Belt + suspenders.
            enabled_content_types: sanitizeTypes(asArray<string>(settingsRow.data.enabled_content_types)),
            ai_planner_mode: (settingsRow.data.ai_planner_mode as PlannerMode) ?? DEFAULT_SETTINGS.ai_planner_mode,
        }
        : DEFAULT_SETTINGS;

    const events: PlannerEvent[] = (eventsRows.data ?? []).map((r) => ({
        title: String(r.title ?? ''),
        description: (r.description as string | null) ?? null,
        event_date: String(r.event_date),
        event_type: (r.event_type as string | null) ?? null,
        importance: (r.importance as string | null) ?? null,
    }));

    const assets: PlannerAsset[] = (assetsRows.data ?? []).map((r) => ({
        id: String(r.id),
        type: String(r.type),
        title: (r.title as string | null) ?? null,
        description: (r.description as string | null) ?? null,
        ai_summary: (r.ai_summary as string | null) ?? null,
        lifecycle: (r.lifecycle as string | null) ?? null,
        topic: asArray<string>(r.topic),
        tone: asArray<string>(r.tone),
        used_count: (r.used_count as number) ?? 0,
        last_used_at: (r.last_used_at as string | null) ?? null,
    }));

    const insights: PlannerInsightsCache | null = insightsRow.data
        ? {
            reach_28d: (insightsRow.data.reach_28d as number | null) ?? null,
            followers_total: (insightsRow.data.followers_total as number | null) ?? null,
            followers_delta_28d: (insightsRow.data.followers_delta_28d as number | null) ?? null,
            best_hours: asArray<number>(insightsRow.data.best_hours),
            engagement_rate: (insightsRow.data.engagement_rate as number | null) ?? null,
            audience_demographics: (insightsRow.data.audience_demographics as Record<string, unknown>) ?? {},
        }
        : null;

    const recentPosts = await loadRecentPostStats(pageId, accessToken);

    return {
        pageId,
        pageName: (pageRow.data.page_name as string | null) ?? null,
        monthStart,
        plannerMode: args.plannerMode ?? settings.ai_planner_mode,
        niche,
        brandKit,
        settings,
        events,
        assets,
        insights,
        recentPosts,
        accessToken,
    };
}
