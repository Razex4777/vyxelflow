/**
 * Studio · Activity & Insights handler
 * ─────────────────────────────────────────────────────────────────────────
 * Fetches the last N published posts on the connected Facebook page along
 * with live engagement metrics from Graph v25:
 *   - reactions (by type), comments count, shares count
 *   - paginated reach + impressions via Batch API on each post's
 *     /insights edge (lifetime period)
 *   - publish history from Studio's own `studio_publish_logs` so the user
 *     sees both AI-published items and "queued / failed" rows
 *
 * Razex Xelite — single-purpose, ~250 lines. Safe to call anonymously
 * from the Activity page; auth + page-ownership check at the top.
 */

import type { VercelRequest } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type HandlerResult = { status: number; data: unknown };

const FB_API = 'https://graph.facebook.com/v25.0';
const FB_BATCH_CHUNK = 50;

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

async function getPageRow(pageId: string, userId: string) {
    const { data, error } = await service()
        .from('facebook_pages')
        .select('user_id, page_name, access_token, picture_url')
        .eq('page_id', pageId)
        .maybeSingle();
    if (error || !data) return null;
    if (data.user_id !== userId) return null;
    return data as { user_id: string; page_name: string | null; access_token: string; picture_url: string | null };
}

// ─── Types we hand back to the frontend ──────────────────────────────
type ReactionTotals = {
    like: number; love: number; care: number; haha: number; wow: number; sad: number; angry: number;
};

interface ActivityPost {
    id: string;
    message: string | null;
    created_time: string;
    permalink_url: string | null;
    full_picture: string | null;
    status_type: string | null;
    attachments: Array<{
        type: string | null;
        media_type: string | null;
        url: string | null;
        title: string | null;
        media_image: string | null;
    }>;
    counts: {
        likes: number;
        comments: number;
        shares: number;
        total_reactions: number;
        reactions_by_type: ReactionTotals;
    };
    insights: {
        impressions: number | null;
        reach: number | null;
        clicks: number | null;
        engaged_users: number | null;
    };
}

interface PublishLogRow {
    id: string;
    slot_id: string | null;
    fb_post_id: string | null;
    outcome: 'success' | 'failure' | 'skipped';
    error_message: string | null;
    attempted_at: string;
}

// ─── FB graph helpers ────────────────────────────────────────────────
function safeNumber(v: unknown): number | null {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    return null;
}

async function fbGet(endpoint: string, params: Record<string, string>, accessToken: string) {
    const u = new URL(`${FB_API}/${endpoint}`);
    u.searchParams.set('access_token', accessToken);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    const res = await fetch(u.toString());
    const json = await res.json() as Record<string, unknown>;
    if (!res.ok) {
        const err = (json as { error?: { message?: string } }).error?.message || res.statusText;
        throw new Error(`Graph ${res.status}: ${err}`);
    }
    return json;
}

/** Batch-fetch lifetime insights for a slice of post IDs. */
async function batchInsights(postIds: string[], accessToken: string): Promise<Record<string, ActivityPost['insights']>> {
    if (postIds.length === 0) return {};
    const out: Record<string, ActivityPost['insights']> = {};
    const metrics = 'post_impressions,post_impressions_unique,post_clicks,post_engaged_users';

    for (let i = 0; i < postIds.length; i += FB_BATCH_CHUNK) {
        const chunk = postIds.slice(i, i + FB_BATCH_CHUNK);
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
                    const body = JSON.parse(entry.body) as { data?: Array<{ name: string; values?: Array<{ value: number }> }> };
                    const arr = Array.isArray(body.data) ? body.data : [];
                    const pick = (name: string) => safeNumber(arr.find((m) => m.name === name)?.values?.[0]?.value);
                    out[id] = {
                        impressions: pick('post_impressions'),
                        reach: pick('post_impressions_unique'),
                        clicks: pick('post_clicks'),
                        engaged_users: pick('post_engaged_users'),
                    };
                } catch { /* skip per-post failures */ }
            });
        } catch { /* skip whole chunk */ }
    }
    return out;
}

// ─── studio-activity (GET) ────────────────────────────────────────────
// GET /api/utils?action=studio-activity&pageId=...&limit=20
export async function handleStudioActivity(req: VercelRequest): Promise<HandlerResult> {
    const auth = await verifyJwt(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const pageId = typeof req.query.pageId === 'string' ? req.query.pageId : '';
    if (!pageId) return { status: 400, data: { error: 'pageId required' } };

    const limit = Math.min(Math.max(Number(req.query.limit) || 15, 1), 30);

    const page = await getPageRow(pageId, auth.userId);
    if (!page) return { status: 403, data: { error: 'Forbidden' } };

    let posts: ActivityPost[] = [];
    let warning: string | null = null;
    try {
        const feed = await fbGet(
            `${pageId}/posts`,
            {
                fields: [
                    'id',
                    'message',
                    'created_time',
                    'permalink_url',
                    'full_picture',
                    'status_type',
                    'attachments{type,media_type,url,title,media{image}}',
                    'shares',
                    'comments.limit(0).summary(true)',
                    'reactions.limit(0).summary(true)',
                    'reactions.type(LIKE).limit(0).summary(total_count).as(r_like)',
                    'reactions.type(LOVE).limit(0).summary(total_count).as(r_love)',
                    'reactions.type(CARE).limit(0).summary(total_count).as(r_care)',
                    'reactions.type(HAHA).limit(0).summary(total_count).as(r_haha)',
                    'reactions.type(WOW).limit(0).summary(total_count).as(r_wow)',
                    'reactions.type(SAD).limit(0).summary(total_count).as(r_sad)',
                    'reactions.type(ANGRY).limit(0).summary(total_count).as(r_angry)',
                ].join(','),
                limit: String(limit),
            },
            page.access_token,
        ) as { data?: Array<Record<string, unknown>> };

        const rows = Array.isArray(feed.data) ? feed.data : [];
        posts = rows.map((r): ActivityPost => {
            const attachmentsData = (r.attachments as { data?: Array<Record<string, unknown>> } | undefined)?.data ?? [];
            const sumCount = (k: string) => safeNumber((r[k] as { summary?: { total_count?: number } } | undefined)?.summary?.total_count) ?? 0;
            const reactionsByType: ReactionTotals = {
                like: sumCount('r_like'),
                love: sumCount('r_love'),
                care: sumCount('r_care'),
                haha: sumCount('r_haha'),
                wow: sumCount('r_wow'),
                sad: sumCount('r_sad'),
                angry: sumCount('r_angry'),
            };
            const totalReactions = (r.reactions as { summary?: { total_count?: number } } | undefined)?.summary?.total_count
                ?? Object.values(reactionsByType).reduce((a, b) => a + b, 0);

            return {
                id: String(r.id),
                message: typeof r.message === 'string' ? r.message : null,
                created_time: typeof r.created_time === 'string' ? r.created_time : new Date().toISOString(),
                permalink_url: typeof r.permalink_url === 'string' ? r.permalink_url : null,
                full_picture: typeof r.full_picture === 'string' ? r.full_picture : null,
                status_type: typeof r.status_type === 'string' ? r.status_type : null,
                attachments: attachmentsData.map((a) => {
                    const media = a.media as { image?: { src?: string } } | undefined;
                    return {
                        type: typeof a.type === 'string' ? a.type : null,
                        media_type: typeof a.media_type === 'string' ? a.media_type : null,
                        url: typeof a.url === 'string' ? a.url : null,
                        title: typeof a.title === 'string' ? a.title : null,
                        media_image: media?.image?.src || null,
                    };
                }),
                counts: {
                    likes: reactionsByType.like,
                    comments: sumCount('comments'),
                    shares: safeNumber((r.shares as { count?: number } | undefined)?.count) ?? 0,
                    total_reactions: totalReactions,
                    reactions_by_type: reactionsByType,
                },
                insights: { impressions: null, reach: null, clicks: null, engaged_users: null },
            };
        });

        // Now layer on insights via Batch API
        if (posts.length > 0) {
            const insightsMap = await batchInsights(posts.map((p) => p.id), page.access_token);
            posts = posts.map((p) => ({ ...p, insights: insightsMap[p.id] ?? p.insights }));
        }
    } catch (err) {
        warning = err instanceof Error ? err.message : 'Failed to fetch posts from Facebook';
    }

    // Pull the last 50 publish-log rows so we can show queued/failed slot attempts too.
    let publishLogs: PublishLogRow[] = [];
    try {
        const { data } = await service()
            .from('studio_publish_logs')
            .select('id, slot_id, fb_post_id, outcome, error_message, attempted_at')
            .eq('page_id', pageId)
            .order('attempted_at', { ascending: false })
            .limit(50);
        publishLogs = (data ?? []) as PublishLogRow[];
    } catch { /* logs optional */ }

    return {
        status: 200,
        data: {
            page: {
                pageId,
                pageName: page.page_name,
                pictureUrl: page.picture_url,
            },
            posts,
            publishLogs,
            warning,
            fetchedAt: new Date().toISOString(),
        },
    };
}
