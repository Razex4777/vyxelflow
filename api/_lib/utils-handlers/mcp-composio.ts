/**
 * Utils router · MCP + Composio handlers
 * ─────────────────────────────────────────────────────────────────────────
 * Extracted from api/utils.ts to keep the dispatcher under 500 lines per
 * steering rules. Each function is the same JWT-authed handler the router
 * delegates to via `?action=<name>`.
 *
 * Razex Xelite — render only HTTP plumbing, no business state. Handlers
 * here use service-role Supabase only for ownership checks; they all proxy
 * to the Edge MCP Gateway with a Bearer secret.
 */

import type { VercelRequest } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

type HandlerResult = { status: number; data: unknown };

function getSupabaseUrl(): string {
    return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
}
function getSupabaseAnonKey(): string {
    return process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
}

async function verifyAuth(req: VercelRequest): Promise<{ userId: string } | { error: string; status: number }> {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return { error: 'Missing Authorization header', status: 401 };
    const jwt = authHeader.slice('Bearer '.length).trim();
    if (!jwt) return { error: 'Invalid Authorization header', status: 401 };

    const supabaseAnon = createClient(getSupabaseUrl(), getSupabaseAnonKey(), { auth: { persistSession: false } });
    const { data: userData, error: userError } = await supabaseAnon.auth.getUser(jwt);
    if (userError || !userData.user) return { error: 'Unauthorized', status: 401 };
    return { userId: userData.user.id };
}

function parseStringQueryParam(value: unknown): string | null {
    if (typeof value === 'string' && value.trim()) return value.trim();
    return null;
}

// ─── MCP Health ───────────────────────────────────────────────────────
export async function handleMcpHealth(req: VercelRequest): Promise<HandlerResult> {
    const EDGE_MCP_URL = process.env.EDGE_MCP_URL || process.env.VITE_EDGE_MCP_URL || '';
    const EDGE_MCP_SECRET = process.env.EDGE_MCP_SECRET || '';

    if (!EDGE_MCP_URL || !EDGE_MCP_SECRET) {
        return { status: 503, data: { error: 'MCP Gateway not configured' } };
    }

    const auth = await verifyAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const providerName = req.body?.provider_name || parseStringQueryParam(req.query.provider_name);

    try {
        const startMs = Date.now();
        const res = await fetch(`${EDGE_MCP_URL}/mcp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${EDGE_MCP_SECRET}`,
                'X-Profile-ID': auth.userId,
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'tools/health',
                params: { profile_id: auth.userId, provider_name: providerName || undefined },
            }),
        });

        const latencyMs = Date.now() - startMs;
        const raw = (await res.json()) as { result?: { providers?: any[] }; error?: any };

        if (!res.ok || raw.error) {
            return {
                status: res.ok ? 502 : res.status,
                data: { error: raw.error?.message || `Gateway returned ${res.status}` },
            };
        }

        const providers = raw.result?.providers || [];
        const totalTools = providers.reduce((sum: number, p: any) => sum + (p.toolCount || 0), 0);

        return {
            status: 200,
            data: {
                timestamp: new Date().toISOString(),
                gateway: { status: 'healthy', latencyMs, providers: providers.length, totalTools },
                userTools: { status: totalTools > 0 ? 'loaded' : 'empty', toolCount: totalTools, tools: [] },
                providers,
            },
        };
    } catch (err) {
        return { status: 500, data: { error: err instanceof Error ? err.message : 'Network error' } };
    }
}

// ─── MCP List ─────────────────────────────────────────────────────────
export async function handleMcpList(req: VercelRequest): Promise<HandlerResult> {
    const EDGE_MCP_URL = process.env.EDGE_MCP_URL || process.env.VITE_EDGE_MCP_URL || '';
    const EDGE_MCP_SECRET = process.env.EDGE_MCP_SECRET || '';

    if (!EDGE_MCP_URL || !EDGE_MCP_SECRET) {
        return { status: 503, data: { error: 'MCP Gateway not configured' } };
    }

    const auth = await verifyAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const providerName = req.body?.provider_name;

    try {
        const res = await fetch(`${EDGE_MCP_URL}/mcp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${EDGE_MCP_SECRET}`,
                'X-Profile-ID': auth.userId,
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'tools/list',
                params: { profile_id: auth.userId, provider_name: providerName || undefined },
            }),
        });

        const data = await res.json();
        return { status: res.ok ? 200 : 502, data };
    } catch (err) {
        return { status: 500, data: { error: err instanceof Error ? err.message : 'Network error' } };
    }
}

// ─── Composio Connect ─────────────────────────────────────────────────
export async function handleComposioConnect(req: VercelRequest): Promise<HandlerResult> {
    const EDGE_MCP_URL = process.env.EDGE_MCP_URL || process.env.VITE_EDGE_MCP_URL || '';
    const EDGE_MCP_SECRET = process.env.EDGE_MCP_SECRET || '';

    if (!EDGE_MCP_URL || !EDGE_MCP_SECRET) {
        return { status: 503, data: { error: 'MCP Gateway not configured' } };
    }

    const auth = await verifyAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const { auth_config_id, callback_url, toolkit, auth_scheme, credentials, connection_data } = req.body || {};
    if (!auth_config_id) return { status: 400, data: { error: 'auth_config_id is required' } };

    try {
        const res = await fetch(`${EDGE_MCP_URL}/composio/connect`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${EDGE_MCP_SECRET}`,
                'X-Profile-ID': auth.userId,
            },
            body: JSON.stringify({ auth_config_id, callback_url, toolkit, auth_scheme, credentials, connection_data }),
        });

        const data = await res.json();
        return { status: res.ok ? 200 : res.status, data };
    } catch (err) {
        return { status: 500, data: { error: err instanceof Error ? err.message : 'Network error' } };
    }
}

// ─── Composio Status ──────────────────────────────────────────────────
export async function handleComposioStatus(req: VercelRequest): Promise<HandlerResult> {
    const EDGE_MCP_URL = process.env.EDGE_MCP_URL || process.env.VITE_EDGE_MCP_URL || '';
    const EDGE_MCP_SECRET = process.env.EDGE_MCP_SECRET || '';

    if (!EDGE_MCP_URL || !EDGE_MCP_SECRET) {
        return { status: 503, data: { error: 'MCP Gateway not configured' } };
    }

    const auth = await verifyAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const toolkit = parseStringQueryParam(req.query.toolkit) || '';

    try {
        const params = new URLSearchParams({ user_id: auth.userId });
        if (toolkit) params.append('toolkit', toolkit);

        const res = await fetch(`${EDGE_MCP_URL}/composio/status?${params.toString()}`, {
            headers: {
                Authorization: `Bearer ${EDGE_MCP_SECRET}`,
                'X-Profile-ID': auth.userId,
            },
        });

        const data = await res.json();
        return { status: res.ok ? 200 : res.status, data };
    } catch (err) {
        return { status: 500, data: { connected: false, error: err instanceof Error ? err.message : 'Network error' } };
    }
}

// ─── Composio Disconnect ──────────────────────────────────────────────
export async function handleComposioDisconnect(req: VercelRequest): Promise<HandlerResult> {
    const EDGE_MCP_URL = process.env.EDGE_MCP_URL || process.env.VITE_EDGE_MCP_URL || '';
    const EDGE_MCP_SECRET = process.env.EDGE_MCP_SECRET || '';

    if (!EDGE_MCP_URL || !EDGE_MCP_SECRET) {
        return { status: 503, data: { error: 'MCP Gateway not configured' } };
    }

    const auth = await verifyAuth(req);
    if ('error' in auth) return { status: auth.status, data: { error: auth.error } };

    const toolkit = parseStringQueryParam(req.query.toolkit) || '';

    try {
        const params = new URLSearchParams({ user_id: auth.userId });
        if (toolkit) params.append('toolkit', toolkit);

        const res = await fetch(`${EDGE_MCP_URL}/composio/disconnect?${params.toString()}`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${EDGE_MCP_SECRET}`,
                'X-Profile-ID': auth.userId,
            },
        });

        const data = await res.json();
        return { status: res.ok ? 200 : res.status, data };
    } catch (err) {
        return { status: 500, data: { error: err instanceof Error ? err.message : 'Network error' } };
    }
}
