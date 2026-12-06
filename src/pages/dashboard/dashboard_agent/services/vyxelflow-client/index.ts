/**
 * VyxelFlow Client — Index (Orchestrator)
 * ==========================================
 * Routes all agent calls through the VyxelFlow gateway endpoint.
 * Protocol: OpenAI Chat Completions (SSE streaming)
 * Auth: Supabase JWT + X-Key-Id (playground auth)
 *
 * Module Architecture:
 *   - auth.ts          → JWT + API key resolution
 *   - message-builder.ts → GeminiPart ↔ OpenAI conversion
 *   - stream-handler.ts  → SSE stream processing (zero fallback parsing)
 *   - pow-solver.ts      → Browser-side PoW pre-warm cache
 *   - index.ts (this)   → Public API + request orchestration
 */

import type {
  GeminiMessage,
  GeminiPart,
  McpToolDeclaration,
  AgentToolCall,
} from '../../types';
import { AGENT_CONFIG } from '../../types';
import { getAuthToken, getKeyId, clearKeyCache } from './auth';
import { buildOpenAIMessages, toolsToOpenAI } from './message-builder';
import { processStream, lastStreamDiagnostics as _lastStreamDiagnostics } from './stream-handler';
import { consumeCachedPow, warmPowCache, warmPowPool, getPoolSize, destroyPowWorker } from './pow-solver';
import type { StreamCallbacks, StreamDiagnostics } from './stream-handler';

// ═══════════════════════════════════════════════════════════════
// RE-EXPORTS
// ═══════════════════════════════════════════════════════════════

export type { StreamCallbacks, StreamDiagnostics };
export { lastStreamDiagnostics } from './stream-handler';
export { warmPowCache, warmPowPool, getPoolSize, destroyPowWorker } from './pow-solver';

// ═══════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════

const VYXELFLOW_BASE_URL = 'https://api-vyxelflow.confirmily-mcp.workers.dev';

// ═══════════════════════════════════════════════════════════════
// GENERATE OPTIONS
// ═══════════════════════════════════════════════════════════════

export interface GenerateOptions {
  systemInstruction: string;
  history: GeminiMessage[];
  currentParts: GeminiPart[];
  tools?: McpToolDeclaration[];
  callbacks: StreamCallbacks;
  signal?: AbortSignal;
  temperature?: number;
  /** Override model ID at runtime (e.g. 'deepseek-chat'). Defaults to AGENT_CONFIG.model. */
  model?: string;
}

// ═══════════════════════════════════════════════════════════════
// DEEPSEEK POW — Pre-warmed cache (browser-side, zero latency)
// ═══════════════════════════════════════════════════════════════

/** Check if a model is DeepSeek (needs PoW) */
function isDeepSeekModel(model: string): boolean {
  return model.toLowerCase().startsWith('deepseek');
}

// ═══════════════════════════════════════════════════════════════
// MAIN GENERATE (STREAMING)
// ═══════════════════════════════════════════════════════════════

/**
 * Send a streaming generation request to the VyxelFlow gateway.
 * Returns the complete response after stream finishes.
 *
 * For DeepSeek models, automatically uses pre-warmed PoW cache
 * (solved in background Web Worker before user sends).
 * If cache is cold, CF Worker falls back to its own WASM solver.
 */
export async function generateStream(options: GenerateOptions): Promise<{
  fullText: string;
  functionCalls: AgentToolCall[];
  rawModelParts: unknown[];
}> {
  const { systemInstruction, history, currentParts, tools, callbacks, signal, temperature, model } = options;

  // ── Auth ──
  const token = await getAuthToken();
  // `let` so a retry can re-resolve after clearKeyCache() (a missing/stale key
  // must be re-fetched — the same captured value would just fail again).
  let keyId = await getKeyId();
  const requestedModel = model ?? AGENT_CONFIG.model;

  // ── Build messages ──
  const messages = buildOpenAIMessages(systemInstruction, history, currentParts);

  // ── Build request body ──
  const body: Record<string, unknown> = {
    model: requestedModel,
    messages,
    stream: true,
    ...(temperature !== undefined ? { temperature } : {}),
  };

  // Add tools if present
  if (tools && tools.length > 0) {
    body.tools = toolsToOpenAI(tools);
    body.tool_choice = 'auto';
  }

  // ── Unified retry loop: fetch → validate → stream ──
  // A single attempt loop wraps the WHOLE request (network + HTTP status +
  // SSE streaming) so a transient upstream failure — e.g. the worker's
  // "NVIDIA request failed" (a 500 or an early SSE error event when the
  // shared 40 RPM NIM tier hiccups) — is retried automatically instead of
  // surfacing as an "Error" bubble. Both the primary agent and subagents go
  // through this function, so this one place makes retries uniform for both.
  //
  // Stream-phase retries are gated on `emittedAnything`: once even one token
  // or tool-call has been painted to the UI, a mid-stream failure can NOT be
  // retried (re-streaming would duplicate/garble the visible output), so we
  // rethrow. The NVIDIA failure lands BEFORE any token, so it retries cleanly.
  const requestStartTime = performance.now();
  const MAX_ATTEMPTS = 5; // linear backoff: 3s, 6s, 9s, 12s between the tries
  const RETRY_DELAY_MS = 3_000;

  // Wrap the caller's callbacks so we can tell whether the stream already
  // produced visible output this run (guards stream-phase retries above).
  let emittedAnything = false;
  const wrappedCallbacks: StreamCallbacks = {
    onChunk: (text, type) => { emittedAnything = true; callbacks.onChunk(text, type); },
    onToolCallDetected: callbacks.onToolCallDetected
      ? (tc) => { emittedAnything = true; callbacks.onToolCallDetected!(tc); }
      : undefined,
    // Deliberately DO NOT forward onError mid-stream. generateStream owns error
    // handling now: a transient failure is thrown, caught below, and silently
    // retried. Forwarding here would signal the caller on a failure we're about
    // to retry — mixing an error with a later successful render. The caller's
    // onError is invoked exactly once, on the FINAL give-up (see the catch).
    onError: (err) => { console.error('[VyxelFlow] stream error (retrying if transient):', err?.message); },
  };

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (signal?.aborted) throw new DOMException('Request aborted', 'AbortError');

    const backoff = async (reason: string): Promise<void> => {
      const delay = RETRY_DELAY_MS * attempt;
      console.log(`[VyxelFlow] ⏳ ${reason} — retry ${attempt}/${MAX_ATTEMPTS} in ${delay}ms`);
      await new Promise((r) => setTimeout(r, delay));
    };

    // ── DeepSeek PoW: consume a FRESH pre-warmed token per attempt ──
    // PoW responses are single-use, so a retry must pull a new one (or let
    // the CF Worker solve). Non-DeepSeek models (NVIDIA/Kimi) skip this.
    if (isDeepSeekModel(requestedModel)) {
      delete body._sessionId;
      delete body._powResponse;
      const pow = consumeCachedPow(VYXELFLOW_BASE_URL, token, keyId);
      if (pow) {
        body._sessionId = pow.sessionId;
        body._powResponse = pow.powResponse;
        console.log(`[VyxelFlow] ⚡ Using pre-warmed PoW (pool remaining: ${getPoolSize()})`);
      } else {
        console.log(`[VyxelFlow] ⏳ PoW pool empty — CF Worker will solve`);
      }
    }

    // ── 1) FETCH ──
    let response: Response;
    try {
      response = await fetch(`${VYXELFLOW_BASE_URL}/v1/playground/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(keyId ? { 'X-Key-Id': keyId } : {}),
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (err: unknown) {
      if (signal?.aborted) throw new DOMException('Request aborted', 'AbortError');
      const msg = err instanceof Error ? err.message : String(err);
      lastError = new Error(`[VyxelFlow] Network error: ${msg}. Check your internet connection or try again.`);
      if (attempt < MAX_ATTEMPTS) { await backoff(`Network error (${msg})`); continue; }
      callbacks.onError?.(lastError);
      throw lastError;
    }

    // ── 2) VALIDATE HTTP STATUS ──
    if (!response.ok) {
      // If we had no keyId and got an error, drop the (missing) cached key so
      // the next attempt re-resolves it below.
      if (!keyId) clearKeyCache();
      const errorText = await response.text().catch(() => 'Unknown error');
      const lower = errorText.toLowerCase();

      // Any 5xx, 429, or a body that reads like a transient upstream hiccup
      // (NVIDIA request failed / server busy / unavailable / overloaded) is
      // worth retrying — the shared NIM tier recovers within seconds.
      const transientBody =
        lower.includes('nvidia request failed') || lower.includes('request failed') ||
        lower.includes('server busy') || lower.includes('try again') ||
        lower.includes('unavailable') || lower.includes('overloaded') ||
        lower.includes('bad gateway') || lower.includes('rate limit');
      const retryable = response.status >= 500 || response.status === 429 || transientBody;

      if (retryable && attempt < MAX_ATTEMPTS) {
        // Re-resolve a missing key AFTER the cache clear so the retry actually
        // carries fresh credentials instead of the same empty captured value.
        if (!keyId) keyId = await getKeyId();
        await backoff(`Upstream ${response.status} (${errorText.slice(0, 80)})`);
        continue;
      }

      // Exhausted / non-retryable — surface the error (terminal onError once).
      if (response.status === 429) {
        const err = new Error(`[VyxelFlow] Rate limited — please wait and try again`) as Error & { rateLimited: boolean };
        err.rateLimited = true;
        callbacks.onError?.(err);
        throw err;
      }
      const httpErr = new Error(`[VyxelFlow] HTTP ${response.status}: ${errorText}`);
      callbacks.onError?.(httpErr);
      throw httpErr;
    }

    // ── 3) STREAM ──
    try {
      const result = await processStream(response, wrappedCallbacks, signal, requestStartTime);
      return {
        fullText: result.fullText,
        functionCalls: result.functionCalls,
        rawModelParts: result.rawModelParts,
      };
    } catch (err: unknown) {
      // Abort is intentional — never retry, never swallow.
      const isAbort =
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError');
      if (isAbort) throw err;

      const errObj = err instanceof Error ? err : new Error(String(err));
      lastError = errObj;
      const msg = errObj.message.toLowerCase();

      // A token-limit block is permanent — retrying wastes time; surface it.
      const permanent = msg.includes('token_limit_exceeded');

      // Only retry if NOTHING was painted yet (re-streaming after visible
      // output would duplicate it) and attempts remain. The NVIDIA failure
      // arrives before the first token, so this catches it.
      if (!emittedAnything && !permanent && attempt < MAX_ATTEMPTS) {
        await backoff(`Stream failed (${errObj.message.slice(0, 80)})`);
        continue;
      }
      // Terminal give-up — signal the caller's onError exactly once, then throw.
      callbacks.onError?.(errObj);
      throw errObj;
    }
  }

  // Loop only exits via return/throw; this satisfies the type checker.
  throw lastError ?? new Error('[VyxelFlow] Request failed after retries');
}
