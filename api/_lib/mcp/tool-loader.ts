/**
 * MCP Tool Loader — Single Gateway Architecture
 * Fetches available tools from Edge MCP Gateway (Cloudflare Worker).
 * Returns Gemini-compatible function declarations.
 *
 * ── Tool selection strategy ──
 * Built-in tools (vyxel_*) are ALWAYS included — they are universal,
 * always relevant, and gate every conversation flow.
 *
 * External tools are scoped by what the user has ENABLED in
 * `user_agent_config.active_mcp`. We rely on the bot's own
 * `vyxel_manage_providers` tool (action=list / action=list_tools) for
 * runtime discovery — that's a deterministic, cheap, accurate
 * primitive that beats the prior Groq-based subagent on every axis:
 *
 *   - No extra LLM call per turn (~500ms + tokens saved)
 *   - No "selector picks 1-3 tools blindly" failure mode
 *   - Bot can drill into a provider on demand and see real schemas
 *
 * The legacy `tool-selector.ts` subagent has been removed.
 */

// ═══════════════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════════════

const EDGE_MCP_URL = process.env.EDGE_MCP_URL || process.env.EDGE_MCP_GATEWAY_URL || process.env.VITE_EDGE_MCP_URL || '';
const EDGE_MCP_SECRET = process.env.EDGE_MCP_SECRET || process.env.EDGE_MCP_API_KEY || '';
const TOOL_LOAD_TIMEOUT_MS = 30_000;

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

/** Tool from MCP Gateway response */
interface McpTool {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
}

/** Gemini-compatible function declaration */
export interface GeminiFunctionDeclaration {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
}

// ═══════════════════════════════════════════════════════════════
// CACHE — per-user, short TTL to avoid stale tools
// ═══════════════════════════════════════════════════════════════

interface CacheEntry {
    tools: GeminiFunctionDeclaration[];
    timestamp: number;
}

// Cache
const toolCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// ═══════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════

/**
 * Load MCP tools from Edge MCP Gateway and return Gemini-compatible declarations.
 * Returns empty array if gateway is not configured or user has no tools.
 */
export async function loadUserMcpTools(
    profileId: string,
    agentType: 'dashboard' | 'channels' | 'outside_agent' | 'all' = 'dashboard',
    options?: {
        /** Specific tool names to load (caller wants an exact subset, e.g. dashboard UI). */
        toolNames?: string[];
        /** When true, ALL built-in tools (vyxel_*) are always included plus
         *  every external tool from providers the user has explicitly enabled.
         *  The bot picks the right sub-tool itself via vyxel_manage_providers
         *  (action=list / action=list_tools) — no LLM selector runs here. */
        includeAllBuiltins?: boolean;
        /**
         * Drop tools that depend on a protocol the page hasn't enabled.
         * Pass the page_id of the conversation so we can read the protocols
         * row and gate things like vyxel_trigger_handover (urgence) from
         * even appearing in the tool list when the owner has urgence OFF.
         */
        pageId?: string;
        /**
         * 👑 Owner Hotline: the verified page owner is texting. Skip ALL agent
         * scope filtering on the worker (dashboard_agent / outside_agent) so the
         * owner sees EVERY tool they own — same reach as the in-dashboard agent.
         * Implemented by omitting the X-Agent-Type header: the worker only scope-
         * filters when agentType is truthy, so no header = no scope filter.
         * Execution is already unscoped (tool-router sends no agent type), so a
         * tool that appears in this list can always be run.
         */
        unscoped?: boolean;
        /**
         * Legacy params kept for ABI compatibility with existing callers.
         * They are intentionally ignored — the Groq subagent selector was
         * removed in favour of bot-driven discovery via
         * vyxel_manage_providers. Remove the args at next refactor.
         * @deprecated
         */
        autoSelect?: boolean;
        userMessage?: string;
        conversationHistory?: { role: string; content: string }[];
    }
): Promise<GeminiFunctionDeclaration[]> {
    // Guard: no profile
    if (!profileId) {
        return [];
    }

    // Cache key includes includeAllBuiltins flag AND pageId — the tool set
    // differs depending on mode and on per-page protocol state (e.g.
    // vyxel_trigger_handover is gated by urgence.enabled).
    const cacheKey = `${profileId}:${agentType}:${options?.includeAllBuiltins ? 'all_builtins' : 'selective'}:${options?.pageId || 'no_page'}:${options?.unscoped ? 'unscoped' : 'scoped'}`;

    // Check cache — skip when includeAllBuiltins is true since we always want fresh selection
    // for external tools while built-in tools are deterministic (cache is fine for repeated calls)
    const cached = toolCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        console.log(`[MCP] Using cached tools for user ${profileId.substring(0, 8)} (${agentType}, includeAllBuiltins=${!!options?.includeAllBuiltins})...`);
        return cached.tools;
    }

    // Guard: Edge MCP not configured
    if (!EDGE_MCP_URL || !EDGE_MCP_SECRET) {
        return [];
    }

    // Guard: env vars are swapped — URL must start with https://
    if (!EDGE_MCP_URL.startsWith('https://')) {
        console.error(`[MCP] EDGE_MCP_URL is not a valid URL (length=${EDGE_MCP_URL.length}, starts_https=false). Check Vercel env vars — URL and SECRET may be swapped.`);
        return [];
    }

    try {
        let attempts = 0;
        let data: any = null;
        let res: Response | null = null;
        const maxAttempts = 2;

        while (attempts < maxAttempts) {
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), TOOL_LOAD_TIMEOUT_MS);

                res = await fetch(`${EDGE_MCP_URL}/mcp`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${EDGE_MCP_SECRET}`,
                        'X-Profile-ID': profileId,
                        // 👑 Owner mode omits the scope header → worker returns
                        // every tool (no dashboard_agent/outside_agent filter).
                        ...(options?.unscoped ? {} : { 'X-Agent-Type': agentType }),
                        ...(options?.pageId ? { 'X-Page-ID': options.pageId } : {}),
                    },
                    body: JSON.stringify({
                        jsonrpc: '2.0',
                        id: 1,
                        method: 'tools/list',
                        params: { profile_id: profileId, ...(options?.pageId ? { page_id: options.pageId } : {}) },
                    }),
                    signal: controller.signal,
                });

                clearTimeout(timeoutId);

                if (res.ok) {
                    data = await res.json() as {
                        result?: { tools?: McpTool[] };
                        error?: { message: string };
                    };
                    break;
                } else {
                    console.error(`[MCP] Tool load failed on attempt ${attempts + 1}: ${res.status}`);
                }
            } catch (err) {
                if (err instanceof Error && err.name === 'AbortError') {
                    console.warn(`[MCP] Tool load timed out on attempt ${attempts + 1}`);
                } else {
                    console.error(`[MCP] Network error on attempt ${attempts + 1}:`, err instanceof Error ? err.message : err);
                }
            }

            attempts++;
            if (attempts < maxAttempts) {
                await new Promise(r => setTimeout(r, 800));
            }
        }

        if (!data || data.error) {
            console.error(`[MCP] Gateway error after ${attempts} attempts:`, data?.error?.message || (res ? res.statusText : 'Unknown Error'));
            return cached?.tools || [];
        }

        const mcpTools: McpTool[] = data.result?.tools || [];

        // ─────────────────────────────────────────────────────────────────
        // TOOL FILTERING — deterministic, no LLM selector
        // ─────────────────────────────────────────────────────────────────
        // Built-in tools (vyxel_*) are ALWAYS available — they don't need
        // user config or API keys and are critical for every conversation.
        // External tools (Composio toolkits etc.) are filtered by what the
        // bot actually wants to see. The bot drives selection itself via
        // `vyxel_manage_providers list / list_tools` — no LLM selector
        // runs here.
        const builtinTools = mcpTools.filter((t: McpTool) => t.name.startsWith('vyxel_'));
        const externalTools = mcpTools.filter((t: McpTool) => !t.name.startsWith('vyxel_'));

        let toolsToLoad: McpTool[];

        if (options?.toolNames && options.toolNames.length > 0) {
            // Explicit allow-list provided by caller (e.g. dashboard UI
            // wants to render a specific tool). Honour it verbatim.
            console.log(`[MCP] Loading ${options.toolNames.length} caller-specified tool(s)`);
            const filterSet = new Set(options.toolNames.map(n => n.toLowerCase()));
            toolsToLoad = mcpTools.filter((t: McpTool) =>
                filterSet.has(t.name.toLowerCase()) ||
                filterSet.has(t.name.replace(/-/g, '_').toLowerCase())
            );
        } else if (options?.includeAllBuiltins) {
            // Messenger / outside agent path: pin all built-ins, attach
            // every external tool the user has enabled. The bot will drill
            // into specific sub-tools via `vyxel_manage_providers` when it
            // needs them.
            toolsToLoad = [...builtinTools, ...externalTools];
            console.log(`[MCP] Built-in: ${builtinTools.length} (always) | External (user-enabled): ${externalTools.length} | Total: ${toolsToLoad.length}`);
        } else {
            // Default: ship everything the gateway returned (the gateway
            // already filtered to enabled providers + scope).
            toolsToLoad = mcpTools;
        }

        // Convert to Gemini function declarations
        const declarations: GeminiFunctionDeclaration[] = toolsToLoad.map((tool: McpTool) => {
            const sanitizedName = tool.name.replace(/-/g, '_');
            return {
                name: sanitizedName,
                description: tool.description || tool.name,
                parameters: cleanSchemaForGemini(tool.inputSchema),
            };
        });

        // ─────────────────────────────────────────────────────────────────
        // PROTOCOL-GATED TOOL FILTERING
        // ─────────────────────────────────────────────────────────────────
        // Some built-in tools only make sense when the matching protocol
        // is enabled for the page. If the owner has urgence OFF, hiding
        // vyxel_trigger_handover from the tool list is the only honest
        // signal to the AI — otherwise it tries to call it, hits a server
        // error, and confuses the user.
        const filteredDeclarations = options?.pageId
            ? await filterProtocolGatedTools(declarations, options.pageId)
            : declarations;

        // Cache
        toolCache.set(cacheKey, { tools: filteredDeclarations, timestamp: Date.now() });
        console.log(`[MCP] ✅ Loaded ${filteredDeclarations.length} tool(s) for user ${profileId.substring(0, 8)} (${agentType})...`);

        return filteredDeclarations;
    } catch (error) {
        console.error('[MCP] Tool load error:', error instanceof Error ? error.message : error);
        return cached?.tools || [];
    }
}

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

/**
 * Deep-sanitize a JSON Schema so Gemini accepts it.
 * Uses an ALLOWED_KEYS whitelist — strips additionalProperties, $schema,
 * default, examples, $ref, title, minLength, maxLength, etc.
 * Recurses into properties, items, anyOf, and oneOf.
 */
function cleanSchemaForGemini(schema: Record<string, unknown>): Record<string, unknown> {
    if (!schema || typeof schema !== 'object') {
        return { type: 'object', properties: {} };
    }

    if (Array.isArray(schema)) {
        return schema.map(item =>
            typeof item === 'object' && item !== null
                ? cleanSchemaForGemini(item as Record<string, unknown>)
                : item
        ) as unknown as Record<string, unknown>;
    }

    const ALLOWED_KEYS = new Set([
        'type', 'description', 'properties', 'items', 'required',
        'enum', 'format', 'nullable', 'anyOf', 'oneOf',
    ]);

    const clean: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(schema)) {
        if (!ALLOWED_KEYS.has(key)) continue;

        if (key === 'properties' && typeof value === 'object' && value !== null) {
            const cleanProps: Record<string, unknown> = {};
            for (const [propName, propVal] of Object.entries(value as Record<string, unknown>)) {
                if (typeof propVal === 'object' && propVal !== null) {
                    const sanitized = cleanSchemaForGemini(propVal as Record<string, unknown>);
                    if (!(sanitized as Record<string, unknown>).type) {
                        (sanitized as Record<string, unknown>).type = 'string';
                    }
                    cleanProps[propName] = sanitized;
                }
            }
            clean[key] = cleanProps;
        } else if (key === 'items' && typeof value === 'object' && value !== null) {
            const sanitizedItems = cleanSchemaForGemini(value as Record<string, unknown>);
            if (!sanitizedItems.type) sanitizedItems.type = 'string';
            clean[key] = sanitizedItems;
        } else if ((key === 'anyOf' || key === 'oneOf') && Array.isArray(value)) {
            clean[key] = value.map(v =>
                typeof v === 'object' && v !== null
                    ? cleanSchemaForGemini(v as Record<string, unknown>)
                    : v
            );
        } else if (key === 'required') {
            // Gemini rejects empty required arrays
            if (Array.isArray(value) && value.length > 0) {
                clean[key] = value;
            }
        } else if (key === 'enum') {
            if (Array.isArray(value) && value.length > 0) {
                clean[key] = value;
            }
        } else if (key === 'type') {
            // Gemini API ONLY supports string for 'type'
            // If it's an array e.g., ["string", "null"], take the first non-null type
            if (Array.isArray(value)) {
                const nonNullType = value.find(v => v !== 'null');
                clean[key] = nonNullType || 'string';
            } else {
                clean[key] = value;
            }
        } else {
            clean[key] = value;
        }
    }

    // Filter required to only reference existing properties
    if (Array.isArray(clean.required) && clean.properties && typeof clean.properties === 'object') {
        const validProps = new Set(Object.keys(clean.properties as Record<string, unknown>));
        clean.required = (clean.required as string[]).filter(r => validProps.has(r));
        if ((clean.required as string[]).length === 0) {
            delete clean.required;
        }
    }

    // Ensure top-level defaults
    if (!clean.type) clean.type = 'object';
    if (!clean.properties && clean.type === 'object') clean.properties = {};

    // CRITICAL: Gemini requires 'items' when type is 'array'
    if (clean.type === 'array' && !clean.items) {
        clean.items = { type: 'string' };
    }

    return clean;
}

/** Clear cache for a user (e.g., when they update their MCP config) */
export function clearMcpToolCache(profileId?: string): void {
    if (profileId) {
        // Cache keys are composite: `${profileId}:${agentType}:${mode}` (see line 100).
        // We must iterate and delete every entry that begins with this profile's prefix,
        // otherwise stale entries linger after a config change.
        const prefix = `${profileId}:`;
        for (const key of toolCache.keys()) {
            if (key.startsWith(prefix)) toolCache.delete(key);
        }
    } else {
        toolCache.clear();
    }
}

// ═══════════════════════════════════════════════════════════════
// PROTOCOL-GATED TOOL FILTERING
// ═══════════════════════════════════════════════════════════════

/**
 * Map of tool name → protocol name. Tools listed here are only included
 * when their gating protocol is enabled in `protocols` for the page.
 */
const PROTOCOL_GATED_TOOLS: Record<string, string> = {
    vyxel_trigger_handover: 'urgence',
    vyxel_resolve_handover: 'urgence',
};

/** Per-page protocol cache (60s TTL) — avoids one Supabase round-trip per message. */
interface ProtocolCacheEntry {
    flags: Record<string, boolean>;
    cachedAt: number;
}
const protocolFlagsCache = new Map<string, ProtocolCacheEntry>();
const PROTOCOL_CACHE_TTL_MS = 60_000;

async function getProtocolFlags(pageId: string): Promise<Record<string, boolean>> {
    const cached = protocolFlagsCache.get(pageId);
    if (cached && Date.now() - cached.cachedAt < PROTOCOL_CACHE_TTL_MS) {
        return cached.flags;
    }

    try {
        // Lazy-import to avoid loading supabase in dashboard-only paths
        const { getSupabaseClient } = await import('../services/supabase/client.js');
        const { data } = await getSupabaseClient()
            .from('protocols')
            .select('urgence, anti_spam, engagement, voice, anticipatory_soul, comment_bridge')
            .eq('page_id', pageId)
            .single();

        const row = (data || {}) as Record<string, { enabled?: boolean } | null>;
        const flags: Record<string, boolean> = {
            urgence: row.urgence?.enabled === true,
            anti_spam: row.anti_spam?.enabled === true,
            engagement: row.engagement?.enabled === true,
            voice: row.voice?.enabled === true,
            anticipatory_soul: row.anticipatory_soul?.enabled === true,
            comment_bridge: row.comment_bridge?.enabled === true,
        };
        protocolFlagsCache.set(pageId, { flags, cachedAt: Date.now() });
        return flags;
    } catch (err) {
        console.warn(`[MCP] Could not read protocols for page ${pageId.substring(0, 8)}:`, err instanceof Error ? err.message : err);
        // Fail-closed: if we can't read protocols, gate tools OFF (safer default).
        const fallback = Object.fromEntries(Object.values(PROTOCOL_GATED_TOOLS).map(p => [p, false]));
        return fallback;
    }
}

/**
 * Drop tools whose gating protocol is disabled for the page.
 * Hiding the tool from the function declarations is the cleanest signal —
 * the AI can't see it, so it can't call it, so the customer never gets a
 * confusing "X is not connected" mid-reply.
 */
async function filterProtocolGatedTools(
    declarations: GeminiFunctionDeclaration[],
    pageId: string
): Promise<GeminiFunctionDeclaration[]> {
    const flags = await getProtocolFlags(pageId);
    const dropped: string[] = [];

    const filtered = declarations.filter(d => {
        const requiredProtocol = PROTOCOL_GATED_TOOLS[d.name];
        if (!requiredProtocol) return true; // Not gated — always include
        if (flags[requiredProtocol]) return true; // Protocol is ON
        dropped.push(d.name);
        return false;
    });

    if (dropped.length > 0) {
        console.log(`[MCP] 🚫 Hid ${dropped.length} protocol-gated tool(s) — protocols disabled: ${dropped.join(', ')}`);
    }

    return filtered;
}

/** Manually invalidate the protocol cache (e.g. when owner toggles a protocol). */
export function clearProtocolFlagsCache(pageId?: string): void {
    if (pageId) {
        protocolFlagsCache.delete(pageId);
    } else {
        protocolFlagsCache.clear();
    }
}
