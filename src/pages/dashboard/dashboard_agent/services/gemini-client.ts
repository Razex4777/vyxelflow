/**
 * Gemini Client — Server-Proxy Wrapper
 *
 * Routes all Gemini calls through /api/dashboard_agent/generate so the API key
 * stays server-side. Supports streaming (SSE) and non-streaming modes.
 */

import type {
  GeminiMessage,
  GeminiPart,
  McpToolDeclaration,
  AgentToolCall,
} from '../types';
import { AGENT_CONFIG } from '../types';
import { supabase } from '../../../../supabase';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface StreamCallbacks {
  /** Called with each text chunk as it arrives */
  onChunk: (text: string, type?: 'text' | 'reasoning') => void;
  /** Called when a tool call is first detected during streaming (name + partial args) */
  onToolCallDetected?: (toolCall: { index: number; id: string; name: string }) => void;
  /** Called on error */
  onError?: (error: Error) => void;
}

export interface GenerateOptions {
  systemInstruction: string;
  history: GeminiMessage[];
  currentParts: GeminiPart[];
  tools?: McpToolDeclaration[];
  callbacks: StreamCallbacks;
  signal?: AbortSignal;
  temperature?: number;
  model?: string;
}

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

/** Get the current user's Supabase JWT for authenticating proxy requests. */
async function getAuthToken(): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('[GeminiClient] Not authenticated — no active session');
  }
  return session.access_token;
}

/** Build the common request payload sent to /api/dashboard_agent/generate */
function buildPayload(
  mode: 'stream' | 'nonstream',
  opts: {
    systemInstruction: string;
    history: GeminiMessage[];
    currentParts: GeminiPart[];
    tools?: McpToolDeclaration[];
    temperature?: number;
    model?: string;
  }
) {
  return {
    mode,
    systemInstruction: opts.systemInstruction,
    history: opts.history,
    currentParts: opts.currentParts,
    tools: opts.tools?.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    })),
    model: opts.model ?? AGENT_CONFIG.model,
    config: {
      temperature: opts.temperature,
      maxOutputTokens: AGENT_CONFIG.maxOutputTokens,
      topP: AGENT_CONFIG.topP,
      topK: AGENT_CONFIG.topK,
    },
    // Enable thinking only for models that support it.
    // Flash models support "minimal"; Pro models require "low" or "high".
    // Non-thinking models (e.g. Gemini 1.5) must omit thinkingConfig entirely.
    ...(opts.model?.includes('flash') ? { thinkingConfig: { thinkingLevel: 'minimal' } }
      : opts.model?.includes('pro') ? { thinkingConfig: { thinkingLevel: 'low' } }
      : opts.model?.includes('gemini-3') && !opts.model?.includes('pro') ? { thinkingConfig: { thinkingLevel: 'minimal' } }
      : {}),
  };
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════

/**
 * Generate a streaming response from Gemini via the server proxy.
 * Reads SSE chunks from /api/dashboard_agent/generate and parses Gemini events.
 *
 * Returns the full text, function calls, and raw model parts.
 * CRITICAL: rawModelParts preserves ALL parts from Gemini's response verbatim,
 * including thoughtSignature fields that Gemini 3 thinking models require
 * for follow-up requests. Stripping these causes 400 errors.
 */
export async function generateStream(
  options: GenerateOptions
): Promise<{ fullText: string; functionCalls: AgentToolCall[]; rawModelParts: unknown[] }> {
  const { systemInstruction, history, currentParts, tools, callbacks, signal, temperature, model } = options;

  // ⏱️ TIMING: Track auth token retrieval
  const tAuthStart = performance.now();
  const token = await getAuthToken();
  const tAuthEnd = performance.now();
  console.log(`[TIMING-GEMINI] 🔑 Auth token retrieved in ${(tAuthEnd - tAuthStart).toFixed(2)}ms`);

  const payload = buildPayload('stream', { systemInstruction, history, currentParts, tools, temperature, model });

  // ⏱️ TIMING: Track request start
  const tRequestStart = performance.now();
  // Route through CF Worker (no Vercel 60s free-plan timeout)
  const AGENT_GENERATE_URL = 'https://api-vyxelflow.confirmily-mcp.workers.dev/v1/agent/generate';
  console.log(`[TIMING-GEMINI] 📤 Sending request to CF Worker /v1/agent/generate...`);

  const response = await fetch(AGENT_GENERATE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const errText = await response.text();
    const err = new Error(`[GeminiClient] Proxy error ${response.status}: ${errText.slice(0, 200)}`) as Error & { status?: number };
    (err as any).status = response.status;
    callbacks.onError?.(err);
    throw err;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const err = new Error('[GeminiClient] No response body from proxy');
    callbacks.onError?.(err);
    throw err;
  }

  const decoder = new TextDecoder();
  let fullText = '';
  const functionCalls: AgentToolCall[] = [];
  // CRITICAL: Collect ALL raw parts verbatim from Gemini's response.
  // Gemini 3 thinking models include thoughtSignature fields that MUST be
  // echoed back on follow-up requests. Stripping them causes 400 errors.
  const rawModelParts: unknown[] = [];
  let buffer = '';

  // ⏱️ TIMING: Track first chunk (TTFB)
  let tFirstChunk: number | null = null;
  let chunkCount = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (signal?.aborted) {
        // Throw so the caller unwinds cleanly instead of receiving a partial
        // "successful" result and running finalization (TTS, persistence, etc.)
        reader.cancel().catch(() => {});
        throw new DOMException('Stream aborted by user', 'AbortError');
      }

      // ⏱️ TIMING: Track first chunk received (TTFB)
      if (tFirstChunk === null) {
        tFirstChunk = performance.now();
        const ttfb = tFirstChunk - tRequestStart;
        console.log(`[TIMING-GEMINI] ⚡ First chunk received (TTFB): ${ttfb.toFixed(2)}ms`);
      }
      chunkCount++;

      buffer += decoder.decode(value, { stream: true });

      // Parse SSE events from buffer
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep incomplete line in buffer

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const dataStr = line.slice(6).trim();
        if (!dataStr || dataStr === '[DONE]') continue;

        try {
          const data = JSON.parse(dataStr);
          
          if (data.error) {
            const errMsg = typeof data.error === 'string' ? data.error : data.error.message || 'Unknown stream error';
            throw new Error(`[GeminiStream] API Error: ${errMsg}`);
          }

          const candidates = data.candidates;
          if (!candidates) continue;

          for (const candidate of candidates) {
            const parts = candidate.content?.parts;
            if (!parts) continue;

            for (const part of parts) {
              // Preserve the ENTIRE raw part verbatim (includes thoughtSignature, etc.)
              rawModelParts.push(part);

              // Stream Gemini thought parts as reasoning blocks
              if (part.thought && part.text) {
                callbacks.onChunk(part.text, 'reasoning');
                continue;
              }

              if (part.functionCall) {
                const tc = {
                  id: `tc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                  name: part.functionCall.name ?? '',
                  args: part.functionCall.args ?? {},
                  status: 'pending',
                  startedAt: Date.now(),
                };
                functionCalls.push(tc);
                callbacks.onToolCallDetected?.({
                  index: functionCalls.length - 1,
                  id: tc.id,
                  name: tc.name,
                });
              } else if (part.text) {
                fullText += part.text;
                callbacks.onChunk(part.text, 'text');
              }
            }
          }
        } catch (err: any) {
          if (err?.message?.includes('[GeminiStream]')) {
            throw err;
          }
          // Skip malformed SSE chunks
        }
      }
    }
  } catch (err) {
    callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
    throw err;
  } finally {
    reader.releaseLock();
  }

  // ⏱️ TIMING: Stream completed
  const tStreamEnd = performance.now();
  const totalStreamTime = tStreamEnd - tRequestStart;
  console.log(`[TIMING-GEMINI] ✅ Stream completed in ${totalStreamTime.toFixed(2)}ms (${chunkCount} chunks, ${fullText.length} chars, ${functionCalls.length} tool calls)`);

  return { fullText, functionCalls, rawModelParts };
}

/**
 * Non-streaming generation (used for tool result follow-ups).
 * Returns the full response with potential function calls.
 */
export async function generateNonStream(options: {
  systemInstruction: string;
  history: GeminiMessage[];
  currentParts: GeminiPart[];
  tools?: McpToolDeclaration[];
}): Promise<{
  text: string;
  functionCalls: Array<{ name: string; args: Record<string, unknown> }>;
}> {
  const { systemInstruction, history, currentParts, tools } = options;
  const token = await getAuthToken();

  const payload = buildPayload('nonstream', { systemInstruction, history, currentParts, tools });

  const response = await fetch('/api/dashboard_agent/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`[GeminiClient] Proxy error ${response.status}: ${errText.slice(0, 200)}`);
  }

  return await response.json();
}
