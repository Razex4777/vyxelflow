/**
 * MCP Tool Router — Single Gateway Architecture
 * Routes Gemini function calls through Edge MCP Gateway (Cloudflare Worker).
 * Handles the agentic loop: call → result → feed back to Gemini.
 */

// ═══════════════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════════════

const EDGE_MCP_URL = process.env.EDGE_MCP_URL || process.env.EDGE_MCP_GATEWAY_URL || process.env.VITE_EDGE_MCP_URL || '';
const EDGE_MCP_SECRET = process.env.EDGE_MCP_SECRET || process.env.EDGE_MCP_API_KEY || '';
const TOOL_CALL_TIMEOUT_MS = 300_000; // 5 minutes timeout for complex operations like browser automation

import { log } from '../utils/logger.js';
import { getSupabaseClient } from '../services/supabase/client.js';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface ToolCall {
    name: string;
    args: Record<string, any>;
}

export interface ToolResult {
    success: boolean;
    content: string;
    isError?: boolean;
    status?: string;
}

// ═══════════════════════════════════════════════════════════════
// PAGE-AGNOSTIC TOOL CONFIG (DB-driven, lazy-cached)
// ═══════════════════════════════════════════════════════════════

/**
 * Set of built-in tool names that are NOT page-scoped — they take no page_id,
 * so force-injecting one would add an unexpected arg that strict tool schemas
 * (additionalProperties:false) can reject.
 *
 * Loaded from the `edge_mcp` table (vyxel-builtin row, config.page_agnostic
 * JSONB array) with a 60-second lazy cache. Falls back to a hardcoded set on
 * DB errors so the pipeline never breaks. Editable in the DB without a
 * redeploy — add or remove tool names from the config JSONB to change
 * which tools are skipped during page_id injection.
 */
let _pageAgnosticCache: Set<string> | null = null;
let _pageAgnosticCacheAt = 0;
const PAGE_AGNOSTIC_TTL_MS = 60_000;
// Hard bound on the lookup — this sits on the hot path of EVERY tool call, so
// a stalled edge_mcp query must fall back fast instead of hanging routeToolCall.
const PAGE_AGNOSTIC_LOOKUP_TIMEOUT_MS = 3_000;

/** Fallback set used when the DB is unreachable or config is missing. */
const PAGE_AGNOSTIC_FALLBACK = new Set<string>([
    'vyxel_web_search',
    'vyxel_scrape',
    'vyxel_token_usage',
    'vyxel_manage_providers',
]);

async function getPageAgnosticTools(): Promise<Set<string>> {
    if (_pageAgnosticCache && Date.now() - _pageAgnosticCacheAt < PAGE_AGNOSTIC_TTL_MS) {
        return _pageAgnosticCache;
    }

    const abortController = new AbortController();
    const abortTimer = setTimeout(() => abortController.abort(), PAGE_AGNOSTIC_LOOKUP_TIMEOUT_MS);
    try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase
            .from('edge_mcp')
            .select('config')
            .eq('tool_name', 'vyxel-builtin')
            .abortSignal(abortController.signal)
            .single();

        if (error || !data?.config) {
            _pageAgnosticCache = PAGE_AGNOSTIC_FALLBACK;
            _pageAgnosticCacheAt = Date.now();
            return _pageAgnosticCache;
        }

        const config = data.config as Record<string, unknown>;
        // Only an explicit array counts as configuration — a missing/malformed
        // key falls back to the hardcoded set, so a partial config edit can't
        // silently start injecting page_id into schema-strict tools.
        if (!Array.isArray(config.page_agnostic)) {
            _pageAgnosticCache = PAGE_AGNOSTIC_FALLBACK;
            _pageAgnosticCacheAt = Date.now();
            return _pageAgnosticCache;
        }
        _pageAgnosticCache = new Set<string>(
            config.page_agnostic.filter((x): x is string => typeof x === 'string')
        );
        _pageAgnosticCacheAt = Date.now();
        return _pageAgnosticCache;
    } catch {
        // Includes AbortError from the lookup timeout — same fallback path.
        _pageAgnosticCache = PAGE_AGNOSTIC_FALLBACK;
        _pageAgnosticCacheAt = Date.now();
        return _pageAgnosticCache;
    } finally {
        clearTimeout(abortTimer);
    }
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════

/**
 * Execute a tool call through Edge MCP Gateway.
 * Returns the raw result text to feed back to Gemini.
 *
 * @param options.bypassApproval - When true, sends X-Approval-Bypass header
 *   to skip the security gate for owner-approved tool calls.
 * @param options.contextOverrides - Server-known values that override or
 *   inject what the AI provided. Used to stop the model from hallucinating
 *   page_id / sender_psid (it tends to write the page NAME instead of the
 *   numeric ID). Anything in this object is treated as ground truth.
 */
export async function routeToolCall(
    toolCall: ToolCall,
    profileId: string,
    options?: {
        bypassApproval?: boolean;
        contextOverrides?: Record<string, string | number | undefined>;
        pageId?: string;
    }
): Promise<ToolResult> {
    // ── The selected page is GROUND TRUTH ──
    // Fold options.pageId into the context overrides as `page_id` so a built-in
    // tool can NEVER run against a different page than the one the user has open
    // — even when the model hallucinates the page NAME ("Razexdev47") or an
    // old/wrong page ID in its args. Dashboard callers pass options.pageId;
    // messenger callers pass contextOverrides.page_id (options.pageId is unset
    // there, so this merge is a no-op for them — no regression).
    //
    // WITHOUT this, the dashboard-agent path passed NO contextOverrides at all,
    // so applyContextOverrides never corrected the AI's page_id and tools leaked
    // another page's posts/comments/conversations into the selected page's chat.
    const effectiveOverrides: Record<string, string | number | undefined> = {
        ...(options?.contextOverrides || {}),
        ...(options?.pageId ? { page_id: options.pageId } : {}),
    };

    // Apply server-side context overrides BEFORE we log the args so we
    // can see what the AI sent vs what got corrected.
    const pageAgnostic = await getPageAgnosticTools();
    const sanitizedArgs = applyContextOverrides(toolCall.name, toolCall.args, effectiveOverrides, pageAgnostic);

    if (Object.keys(effectiveOverrides).length > 0) {
        const replaced: string[] = [];
        for (const [k, v] of Object.entries(effectiveOverrides)) {
            if (v !== undefined && toolCall.args?.[k] !== v) {
                replaced.push(`${k}=${String(v).substring(0, 30)}`);
            }
        }
        if (replaced.length > 0) {
            console.log(`[MCP] 🔧 Server-side arg overrides for ${toolCall.name}: ${replaced.join(', ')}`);
        }
    }

    console.log(`[MCP] ⚡ Routing tool call: ${toolCall.name}${options?.bypassApproval ? ' (APPROVAL BYPASS)' : ''}`);
    console.log(`[MCP]   Args: ${JSON.stringify(sanitizedArgs).substring(0, 200)}`);

    // Use the sanitized args for the rest of the function
    toolCall = { name: toolCall.name, args: sanitizedArgs };

    // Guard: MCP not configured
    if (!EDGE_MCP_URL || !EDGE_MCP_SECRET) {
        return {
            success: false,
            content: 'Edge MCP Gateway not configured',
            isError: true,
        };
    }

    // Guard: env vars are swapped — URL must start with https://
    if (!EDGE_MCP_URL.startsWith('https://')) {
        console.error(`[MCP] EDGE_MCP_URL is not a valid URL (got "${EDGE_MCP_URL.substring(0, 20)}..."). Check Vercel env vars — URL and SECRET may be swapped.`);
        return {
            success: false,
            content: 'Edge MCP Gateway misconfigured — invalid URL',
            isError: true,
        };
    }

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), TOOL_CALL_TIMEOUT_MS);

        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${EDGE_MCP_SECRET}`,
            'X-Profile-ID': profileId,
        };

        // Add bypass header for owner-approved tool calls
        if (options?.bypassApproval) {
            headers['X-Approval-Bypass'] = 'true';
        }

        // Add page ID header for per-page tool config isolation
        if (options?.pageId) {
            headers['X-Page-ID'] = options.pageId;
        }

        const res = await fetch(`${EDGE_MCP_URL}/mcp`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'tools/call',
                params: {
                    name: toolCall.name,
                    arguments: toolCall.args,
                    profile_id: profileId,
                    ...(options?.pageId ? { page_id: options.pageId } : {}),
                },
            }),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            const errorText = await res.text();
            console.error(`[MCP] Gateway HTTP error: ${res.status} — ${errorText.substring(0, 300)}`);

            // Check if this error is specifically because approval is required
            if (res.status === 403 || errorText.toLowerCase().includes('approval')) {
                return {
                    success: false,
                    content: 'This tool requires manual user approval before execution.',
                    isError: true,
                    status: 'requires_approval',
                };
            }

            return {
                success: false,
                content: `Tool execution failed (HTTP ${res.status})`,
                isError: true,
            };
        }

        const data = await res.json() as {
            result?: {
                content?: { type: string; text: string }[];
                isError?: boolean;
                status?: string;
                message?: string;
            };
            error?: { code: number; message: string };
        };

        // JSON-RPC error
        if (data.error) {
            console.error(`[MCP] Tool error: ${data.error.message}`);

            if (data.error.message.toLowerCase().includes('approval')) {
                return {
                    success: false,
                    content: 'This tool requires manual user approval before execution.',
                    isError: true,
                    status: 'requires_approval',
                };
            }

            return {
                success: false,
                content: data.error.message,
                isError: true,
            };
        }

        const isError = data.result?.isError ?? false;
        const status = data.result?.status;

        // Extract content from MCP response
        const contentParts = data.result?.content || [];
        const resultText = contentParts
            .filter(c => c.type === 'text')
            .map(c => c.text)
            .join('\n');

        if (isError) {
            console.error(`[MCP] ❌ Tool ${toolCall.name} FAILED: ${resultText.substring(0, 300)}`);
            log.error('MCP', `Tool ${toolCall.name} failed`, {
                tool: toolCall.name,
                args: toolCall.args,
                error: resultText.substring(0, 500),
            });
        } else {
            console.log(`[MCP] ✅ Tool ${toolCall.name} result:\n${resultText.substring(0, 500)}${resultText.length > 500 ? `\n... (${resultText.length} total chars)` : ''}`);
            log.info('MCP', `Tool ${toolCall.name} succeeded`, {
                tool: toolCall.name,
                result: resultText.substring(0, 500),
            });
        }

        let embeddedStatus = status;
        if (!embeddedStatus && resultText.includes('"status":"requires_approval"')) {
            try {
                const parsed = JSON.parse(resultText);
                if (parsed.status === 'requires_approval') {
                    embeddedStatus = 'requires_approval';
                }
            } catch {
                // Ignore parsing errors
            }
        }

        // When a tool is blocked by the security gate, the Edge MCP worker returns
        // status='requires_approval' WITHOUT isError=true.  Normalise here so the
        // rest of the pipeline (mcp-bridge, execute-normal-tools) can rely on the
        // `status` field without being misled by success=true.
        const isApprovalBlocked = embeddedStatus === 'requires_approval';

        if (isApprovalBlocked) {
            console.warn(`[MCP] 🛡️ Tool ${toolCall.name} BLOCKED — requires approval (provider: ${toolCall.args?.provider || 'unknown'})`);
        }

        return {
            success: !isError && !isApprovalBlocked,
            content: resultText || data.result?.message || 'Tool returned empty result',
            isError: isError || isApprovalBlocked,
            ...(embeddedStatus ? { status: embeddedStatus } : {}),
        };
    } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
            console.error(`[MCP] Tool call timed out after ${TOOL_CALL_TIMEOUT_MS}ms`);
            return {
                success: false,
                content: `Tool execution timed out after ${TOOL_CALL_TIMEOUT_MS / 1000}s`,
                isError: true,
            };
        }

        console.error('[MCP] Tool call error:', error instanceof Error ? error.message : error);
        return {
            success: false,
            content: 'Tool execution failed unexpectedly',
            isError: true,
        };
    }
}

/**
 * Apply server-known context values to tool args. Used by the messenger
 * pipeline to inject the trusted page_id and sender_psid so the AI can't
 * hallucinate them (it loves writing the page NAME instead of the ID).
 *
 * Only fields the tool actually expects get injected — keyed by tool name
 * so we don't pollute every call. Returns a new args object.
 */
function applyContextOverrides(
    toolName: string,
    args: Record<string, any> | undefined,
    overrides: Record<string, string | number | undefined> | undefined,
    pageAgnostic: Set<string>
): Record<string, any> {
    const base = { ...(args || {}) };
    if (!overrides) return base;

    /**
     * Map of tool name → ordered list of arg fields the override system can fill in.
     * If the AI provided a value that doesn't match the override (or is missing),
     * we replace it with the trusted server value.
     */
    const ALLOWED: Record<string, string[]> = {
        vyxel_trigger_handover: ['page_id', 'psid'],
        vyxel_resolve_handover: ['page_id', 'psid'],
        // ask_owner: AI only sends `message`; page_id/psid MUST be force-injected
        // (the auto-heal below only fixes fields the AI already included).
        vyxel_ask_owner: ['page_id', 'psid'],
        vyxel_send_message: ['page_id'],
        vyxel_send_media: ['page_id'],
        vyxel_search_customers: ['page_id'],
        vyxel_list_recent_customers: ['page_id'],
        vyxel_read_conversation: ['page_id'],
        vyxel_get_engagement_status: ['page_id'],
        vyxel_blacklist_user: ['page_id'],
        vyxel_unblacklist_user: ['page_id'],
    };

    // pageAgnostic is DB-driven (edge_mcp.config.page_agnostic). Tools in
    // this set are NOT page-scoped — they take no page_id, so force-injecting
    // one would add an unexpected arg that strict tool schemas
    // (additionalProperties:false) can reject. Keep them out of the blanket
    // page_id injection below.

    // Fields we'll correct for this tool. Start from the explicit map (handover
    // etc. need page_id/psid injected even when the AI omits them entirely).
    const fieldsToApply = new Set<string>(ALLOWED[toolName] || []);

    // ── page_id is page-scope GROUND TRUTH for every page-scoped built-in ──
    // Force the trusted page_id onto ANY page-scoped vyxel_* tool whenever we
    // have one, EVEN IF the AI omitted it. This is critical: the edge worker's
    // resolvePageId() silently falls back to the user's FIRST connected page
    // when no page_id arg is present (`facebook_pages?...&limit=1`, no order).
    // With multiple pages that first page is arbitrary — so an omitted page_id
    // leaked ANOTHER page's posts/comments/conversations into the selected
    // page's chat (the "SmartKey DZ agent showed Razexdev47's posts" bug). The
    // model also loves writing the page NAME ("Razexdev47") or an old numeric
    // ID; forcing the override fixes that case too. Page-agnostic tools are
    // skipped so we don't inject an arg their schema doesn't accept.
    if (toolName.startsWith('vyxel_') && !pageAgnostic.has(toolName)) {
        if (overrides.page_id !== undefined) fieldsToApply.add('page_id');
        // psid is per-conversation — only correct it when the AI already
        // included it (never force a global psid onto page-wide tools).
        if ('psid' in base) fieldsToApply.add('psid');
    }

    if (fieldsToApply.size === 0) return base;

    for (const field of fieldsToApply) {
        const trusted = overrides[field];
        if (trusted === undefined) continue;
        // Always overwrite — the server value is the source of truth even if
        // the AI provided something.
        base[field] = trusted;
    }

    return base;
}

/**
 * Try to parse a tool call from AI text response.
 * Some models embed function calls as JSON in text when native function calling isn't used.
 */
export function tryParseToolCallFromText(text: string): ToolCall | null {
    if (!text || (!text.includes('"action"') && !text.includes('"name"'))) {
        return null;
    }

    try {
        const jsonMatch = text.match(/\{[\s\S]*"action"[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed.action) {
                return { name: parsed.action, args: parsed };
            }
        }
    } catch {
        // Not valid JSON — ignore
    }

    return null;
}
