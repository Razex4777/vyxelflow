/**
 * MCP Bridge — Frontend Client for Dashboard Agent MCP Endpoint
 *
 * Routes all MCP calls through /api/dashboard_agent/mcp which reuses
 * the shared _lib/mcp modules (tool-loader + tool-router). All retry,
 * caching, schema cleaning, and auth injection happen server-side.
 *
 * This client handles:
 * - Supabase JWT forwarding
 * - Client-side tool cache (avoids redundant requests)
 * - Request deduplication
 * - Concurrency-limited request queue (prevents 503 overload)
 * - Circuit breaker pattern (auto back-off on failures)
 * - Priority lanes (critical tools first)
 * - 503-specific retry with exponential backoff
 * - AbortSignal for cleanup on unmount
 */

import type { McpToolDeclaration, McpToolResult } from '../types';
import { supabase } from '../../../../supabase';
import { mcpRequestQueue, getToolPriority, type QueueHealthMetrics } from './request-queue';

// ═══════════════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════════════

const MCP_ENDPOINT = '/api/dashboard_agent/mcp';
const TOOL_LOAD_TIMEOUT_MS = 30_000;
const TOOL_CALL_TIMEOUT_MS = 195_000; // 3.25 min — slightly above the edge worker's 3-min global timeout so the clean "timeout reached" message arrives first
const RETRY_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 1_500;

// ═══════════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════════

/**
 * Get the current user's Supabase JWT for authenticating proxy requests.
 * If the cached session is expired or missing, forces a refresh first.
 */
async function getAuthToken(): Promise<string> {
  // First try the cached session (fast path)
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.access_token) {
    // Check if token is still valid (has >120s remaining to cover network latency)
    const expiresAt = session.expires_at ?? 0;
    const nowSecs = Math.floor(Date.now() / 1000);
    if (expiresAt - nowSecs > 120) {
      return session.access_token;
    }
  }

  // Session expired or nearly expired — force refresh
  const { data: { session: refreshed }, error } = await supabase.auth.refreshSession();
  if (error || !refreshed?.access_token) {
    throw new Error('[MCPBridge] Not authenticated — please re-login');
  }
  return refreshed.access_token;
}

// ═══════════════════════════════════════════════════════════════
// TOOL CACHE (browser session)
// ═══════════════════════════════════════════════════════════════

interface CacheEntry {
  tools: McpToolDeclaration[];
  timestamp: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
let toolCache: CacheEntry | null = null;

/** Deduplication: coalesce concurrent loadMcpTools() calls into one in-flight request */
let pendingLoadPromise: Promise<McpToolDeclaration[]> | null = null;

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

/** Detect transient network errors worth retrying */
function isRetryableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    error.name === 'TypeError' ||
    error.name === 'AbortError' ||
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('cors') ||
    msg.includes('load failed') ||
    msg.includes('networkerror')
  );
}

/** Sleep helper for exponential backoff */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════

/**
 * Load available MCP tools via /api/dashboard_agent/mcp.
 * Server-side handles: edge gateway auth, retry, schema cleaning, caching.
 * Client-side handles: JWT forwarding, deduplication, browser-level retry.
 */
export async function loadMcpTools(
  _profileId: string,
  signal?: AbortSignal,
  agentType: 'dashboard' | 'channels' | 'outside_agent' | 'all' = 'dashboard',
  options?: {
    /** Enable AI-based tool selection */
    autoSelect?: boolean;
    /** User message for tool selection */
    userMessage?: string;
    /** When true, ALL built-in tools (vyxel_*) are always included regardless of autoSelect.
     *  AI selection is only applied to external MCP tools (Gmail, Stripe, etc.).
     *  This saves tokens by not sending external tool schemas on every message
     *  while ensuring all business-critical built-in tools are always available. */
    includeAllBuiltins?: boolean;
    /** Facebook Page ID — isolates tool config + security overrides per page */
    pageId?: string;
  }
): Promise<McpToolDeclaration[]> {
  // 🔍 DEBUG: Log lazy loading options
  console.group('[MCP] 🔍 Tool Loading Request');
  console.log('Profile ID:', _profileId?.slice(0, 8) + '...');
  console.log('Agent Type:', agentType);
  console.log('Auto Select:', options?.autoSelect);
  console.log('Include All Builtins:', options?.includeAllBuiltins);
  console.log('User Message:', options?.userMessage?.substring(0, 50) + (options?.userMessage?.length > 50 ? '...' : ''));
  console.groupEnd();

  // Check client-side cache first
  // Bypass cache when includeAllBuiltins is set — the cached result may be from
  // a filtered (non-includeAllBuiltins) call that excluded some built-in tools.
  if (!options?.includeAllBuiltins && toolCache && Date.now() - toolCache.timestamp < CACHE_TTL_MS) {
    const cacheAge = Math.round((Date.now() - toolCache.timestamp) / 1000);
    console.log(`[MCP] ⚡ Using cached tools (${toolCache.tools.length} tools, ${cacheAge}s old)`);
    return toolCache.tools;
  }

  // Deduplicate: if another call is already in-flight, piggyback on it
  if (pendingLoadPromise) {
    console.log(`[TIMING-MCP] ⏳ Waiting for in-flight tool load...`);
    return pendingLoadPromise;
  }

  const doLoad = async (): Promise<McpToolDeclaration[]> => {
    // ⏱️ TIMING: Track tool loading
    const tLoadStart = performance.now();
    let lastError: unknown = null;
    let overrideToken: string | null = null;

    for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
      if (signal?.aborted) {
        return toolCache?.tools ?? [];
      }

      try {
        const token = overrideToken ?? await getAuthToken();
        overrideToken = null; // consume the override
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), TOOL_LOAD_TIMEOUT_MS);

        // Forward caller's abort signal
        const onExternalAbort = () => controller.abort();
        signal?.addEventListener('abort', onExternalAbort, { once: true });

        const res = await fetch(MCP_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'X-Agent-Type': agentType,
          },
          body: JSON.stringify({
            action: 'list',
            autoSelect: options?.autoSelect,
            userMessage: options?.userMessage,
            includeAllBuiltins: options?.includeAllBuiltins,
            pageId: options?.pageId,
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        signal?.removeEventListener('abort', onExternalAbort);

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          // Parse server error reason for better diagnostics
          let reason = '';
          try {
            const parsed = JSON.parse(errText);
            reason = parsed?.reason ? ` (reason: ${parsed.reason})` : '';
          } catch { /* not JSON */ }
          console.error(`[MCPBridge] Tool load failed: HTTP ${res.status} ${errText.slice(0, 100)}${reason}`);

          // 401 on first attempt → refresh token and retry immediately
          if (res.status === 401 && attempt === 1) {
            console.warn('[MCPBridge] Token expired — refreshing session and retrying…');
            const { data: { session: refreshed }, error: refreshErr } = await supabase.auth.refreshSession();
            if (refreshErr || !refreshed?.access_token) {
              console.error('[MCPBridge] Session refresh failed — user must re-login');
              return toolCache?.tools ?? [];
            }
            // Use the fresh token directly on the next iteration (bypass getSession cache)
            overrideToken = refreshed.access_token;
            continue;
          }

          // 401/403 after refresh → token is truly dead, bail out
          if (res.status === 401 || res.status === 403) {
            return toolCache?.tools ?? [];
          }
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json() as { tools?: McpToolDeclaration[]; error?: string };

        if (data.error) {
          console.error(`[MCPBridge] Server error: ${data.error}`);
          return toolCache?.tools ?? [];
        }

        // 🔍 DEBUG: Log results
        const toolsCount = data.tools?.length ?? 0;
        const estimatedTokens = Math.ceil(JSON.stringify(data).length / 4);
        console.log(`[MCP] ✅ Loaded ${toolsCount} tools (estimated ~${estimatedTokens} tokens)`);
        if (options?.autoSelect) {
          console.log(`[MCP] 🎯 Lazy loading: AI selected relevant tools based on message`);
        }

        const tools = data.tools ?? [];

        // Update client-side cache
        toolCache = { tools, timestamp: Date.now() };

        // ⏱️ TIMING: Tools loaded
        const tLoadEnd = performance.now();
        console.log(`[TIMING-MCP] ✅ Loaded ${tools.length} tool(s) in ${(tLoadEnd - tLoadStart).toFixed(2)}ms`);

        return tools;
      } catch (error) {
        lastError = error;

        // Caller unmounted (HMR) — silently return cache
        if (signal?.aborted) {
          return toolCache?.tools ?? [];
        }

        // ── Tab-suspend recovery ──
        // When Chrome/Edge backgrounds a tab, in-flight fetches get suspended
        // indefinitely. When the tab wakes up, they all fail at once with
        // AbortError/NetworkError. Piling exponential-backoff retries on top
        // adds several more seconds. Instead, if we have any cache at all,
        // return it immediately — a 30-second-old tool list is infinitely
        // better than waiting another 4.5s just to fail again.
        if (toolCache && toolCache.tools.length > 0) {
          const cacheAge = Math.round((Date.now() - toolCache.timestamp) / 1000);
          console.warn(`[MCPBridge] Fetch failed after tab wake — returning cached tools (${toolCache.tools.length} tools, ${cacheAge}s old) instead of retrying`);
          return toolCache.tools;
        }

        if (isRetryableError(error) && attempt < RETRY_ATTEMPTS) {
          const delay = RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1);
          console.warn(`[MCPBridge] Tool load error, retrying in ${delay}ms (attempt ${attempt}/${RETRY_ATTEMPTS})`);
          await sleep(delay);
          continue;
        }

        break;
      }
    }

    // All retries exhausted
    console.warn(
      `[MCPBridge] Tool load failed after ${RETRY_ATTEMPTS} attempts:`,
      lastError instanceof Error ? lastError.message : lastError
    );
    return toolCache?.tools ?? [];
  };

  pendingLoadPromise = doLoad().finally(() => {
    pendingLoadPromise = null;
  });

  return pendingLoadPromise;
}

/**
 * Execute a tool call via /api/dashboard_agent/mcp.
 * Server-side handles: edge gateway auth, approval bypass, routing.
 * Client-side handles: retry on transient network errors (up to 2 retries).
 */
export async function executeToolCall(
  toolName: string,
  toolArgs: Record<string, unknown>,
  _profileId: string,
  signal?: AbortSignal,
  bypassApproval: boolean = false,
  pageId?: string
): Promise<McpToolResult> {
  // ⏱️ TIMING: Track tool execution
  const tToolStart = performance.now();
  const priority = getToolPriority(toolName);
  console.log(`[TIMING-MCP] 🔧 Queuing tool: ${toolName} (priority: ${priority})`);

  // Route through the concurrency-limited request queue.
  // The queue handles: concurrency limiting, priority ordering,
  // circuit breaker, and 503-specific retry with backoff.
  return mcpRequestQueue.enqueue(async () => {
    const MAX_TOOL_RETRIES = 2;
    let lastError: unknown = null;
    let overrideToken: string | null = null;

    for (let attempt = 1; attempt <= MAX_TOOL_RETRIES + 1; attempt++) {
      // Create internal controller and wire up external signal if provided
      const controller = new AbortController();
      const externalAbortHandler = () => controller.abort();
      if (signal) {
        signal.addEventListener('abort', externalAbortHandler);
      }

      let timeoutId: ReturnType<typeof setTimeout> | undefined;

      try {
        // Check if already aborted before starting
        if (signal?.aborted) {
          if (signal) {
            signal.removeEventListener('abort', externalAbortHandler);
          }
          return { success: false, content: `Tool "${toolName}" was aborted`, isError: true };
        }

        const token = overrideToken ?? await getAuthToken();
        overrideToken = null; // consume the override
        
        // Check again after async token fetch
        if (signal?.aborted) {
          if (signal) {
            signal.removeEventListener('abort', externalAbortHandler);
          }
          return { success: false, content: `Tool "${toolName}" was aborted`, isError: true };
        }
        
        timeoutId = setTimeout(() => controller.abort(), TOOL_CALL_TIMEOUT_MS);

        const res = await fetch(MCP_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            ...(bypassApproval ? { 'X-Approval-Bypass': 'true' } : {}),
          },
          body: JSON.stringify({ action: 'call', toolName, toolArgs, pageId }),
          signal: controller.signal,
        });

        // Auth error — try refreshing the token once, then fail
        if (res.status === 401 && attempt === 1) {
          console.warn(`[MCPBridge] Tool ${toolName}: 401 — refreshing auth and retrying…`);
          const { data: { session: refreshed } } = await supabase.auth.refreshSession();
          if (refreshed?.access_token) {
            overrideToken = refreshed.access_token;
          }
          continue;
        }

        // 503 — throw a typed error so the request queue can catch & retry
        if (res.status === 503) {
          const errorText = await res.text().catch(() => '');
          console.warn(`[MCPBridge] Tool ${toolName}: 503 Service Unavailable — will retry via queue`);
          throw new Error(`503 Service Unavailable: ${errorText.substring(0, 200)}`);
        }

        if (!res.ok) {
          const errorText = await res.text().catch(() => '');
          console.error(`[MCPBridge] Tool execution HTTP error: ${res.status} — ${errorText.substring(0, 200)}`);
          return { success: false, content: `Tool execution failed (HTTP ${res.status}): ${errorText.substring(0, 300)}`, isError: true };
        }

        const result = await res.json() as McpToolResult;

        // ⏱️ TIMING: Tool completed
        const tToolEnd = performance.now();

        // Clear log when a tool is blocked by the security gate
        if (result.status === 'requires_approval') {
          console.warn(`[MCPBridge] 🛡️ Tool ${toolName} BLOCKED — requires approval (completed in ${(tToolEnd - tToolStart).toFixed(2)}ms)`);
        } else {
          console.log(`[TIMING-MCP] ✅ Tool ${toolName} completed in ${(tToolEnd - tToolStart).toFixed(2)}ms (${result.content?.length ?? 0} chars, error: ${result.isError})`);
        }

        return result;
      } catch (error) {
        lastError = error;

        if (error instanceof Error && error.name === 'AbortError') {
          const reason = signal?.aborted ? 'aborted by user' : `timed out after ${TOOL_CALL_TIMEOUT_MS / 1000}s`;
          return { success: false, content: `Tool "${toolName}" ${reason}`, isError: true };
        }

        // 503 errors: let them bubble up so the queue's circuit breaker can handle them
        if (error instanceof Error && error.message.includes('503')) {
          throw error; // Propagate to queue for retry + circuit breaker
        }

        // Retry on transient network errors
        if (isRetryableError(error) && attempt <= MAX_TOOL_RETRIES) {
          const delay = RETRY_BASE_DELAY_MS * attempt;
          console.warn(`[MCPBridge] Tool ${toolName}: network error, retrying in ${delay}ms (attempt ${attempt}/${MAX_TOOL_RETRIES + 1})`);
          await sleep(delay);
          continue;
        }

        break;
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
        if (signal) {
          signal.removeEventListener('abort', externalAbortHandler);
        }
      }
    }

    // All retries exhausted
    const tToolEnd = performance.now();
    const errMsg = lastError instanceof Error ? lastError.message : String(lastError);
    console.error(`[TIMING-MCP] ❌ Tool ${toolName} failed after ${(tToolEnd - tToolStart).toFixed(2)}ms:`, errMsg);

    return {
      success: false,
      content: `Tool "${toolName}" failed: ${errMsg}. This may be a temporary network issue — the tool can be called again.`,
      isError: true,
    };
  }, priority);
}

/**
 * Invalidate the client-side tool cache (e.g., when user updates MCP config).
 */
export function clearToolCache(): void {
  toolCache = null;
}

/**
 * Get real-time health metrics from the request queue.
 * Useful for debugging 503 overload issues in the console.
 */
export function getQueueHealth(): QueueHealthMetrics {
  return mcpRequestQueue.getMetrics();
}

/**
 * Reset the request queue (e.g., on logout or page navigation).
 * Rejects all pending queued requests.
 */
export function resetQueue(): void {
  mcpRequestQueue.reset();
}
