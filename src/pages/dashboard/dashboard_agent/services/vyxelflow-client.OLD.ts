/**
 * VyxelFlow Client — OpenAI-compatible API Gateway
 * ===================================================
 * Routes all agent calls through the VyxelFlow gateway endpoint,
 * which proxies to Gemini models via the VyxelFlow edge gateway.
 *
 * Protocol: OpenAI Chat Completions (SSE streaming)
 * Auth:     Supabase JWT + X-Key-Id (playground auth)
 *
 * Converts internal GeminiMessage/GeminiPart format ↔ OpenAI messages format
 * at the API boundary, keeping the rest of the codebase unchanged.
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
// CONSTANTS
// ═══════════════════════════════════════════════════════════════

const VYXELFLOW_BASE_URL = 'https://api-vyxelflow.confirmily-mcp.workers.dev';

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
  /** Override model ID at runtime (e.g. 'deepseek-chat'). Defaults to AGENT_CONFIG.model. */
  model?: string;
}

// ═══════════════════════════════════════════════════════════════
// STREAM DIAGNOSTICS — Captured per-call for debug dump
// ═══════════════════════════════════════════════════════════════

export interface StreamDiagnostics {
  httpStatus: number;
  contentType: string | null;
  payloadSizeKB: number;
  chunkCount: number;
  totalChars: number;
  totalToolCalls: number;
  ttfbMs: number | null;
  totalMs: number;
  firstChunkRaw: string;
  readerDoneOnFirst: boolean;
  signalAbortedDuringStream: boolean;
  error: string | null;
}

/** Last stream diagnostics — read by useSendMessage debug dump */
export let lastStreamDiagnostics: StreamDiagnostics | null = null;

// ═══════════════════════════════════════════════════════════════
// AUTH HELPERS
// ═══════════════════════════════════════════════════════════════

/** Get the current user's Supabase JWT for authenticating proxy requests. */
async function getAuthToken(): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('[VyxelFlowClient] Not authenticated — no active session');
  }
  return session.access_token;
}

/** Cache the user's default API key ID to avoid repeated Supabase lookups. */
let cachedKeyId: string | null = null;
let cachedKeyUserId: string | null = null;

/** Fetch the user's first active API key ID for X-Key-Id header. */
async function getKeyId(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.id) throw new Error('[VyxelFlowClient] No authenticated user');

  // Return cached key if it belongs to the same user
  if (cachedKeyId && cachedKeyUserId === user.id) {
    return cachedKeyId;
  }

  const { data: keys, error } = await supabase
    .from('api_keys')
    .select('id')
    .eq('user_id', user.id)
    .limit(1) as { data: Array<{ id: string }> | null; error: unknown };

  if (error || !keys || keys.length === 0) {
    throw new Error('[VyxelFlowClient] No API key found — please create one in the API Dashboard');
  }

  cachedKeyId = keys[0].id as string;
  cachedKeyUserId = user.id;
  return cachedKeyId;
}

// ═══════════════════════════════════════════════════════════════
// FORMAT CONVERTERS: Internal ↔ OpenAI
// ═══════════════════════════════════════════════════════════════

/**
 * Convert a GeminiPart[] to a single OpenAI message content.
 * Handles text, inline data (images), function calls, and function responses.
 */
function geminiPartsToOpenAIContent(parts: GeminiPart[]): string | Array<{ type: string; text?: string; image_url?: { url: string } }> {
  const hasMedia = parts.some((p) => p.inlineData);

  if (!hasMedia) {
    // Simple text-only — return concatenated string
    return parts
      .filter((p) => typeof p.text === 'string')
      .map((p) => p.text!)
      .join('\n');
  }

  // Multimodal — use content array format
  const content: Array<{ type: string; text?: string; image_url?: { url: string } }> = [];

  for (const part of parts) {
    if (part.inlineData) {
      content.push({
        type: 'image_url',
        image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` },
      });
    } else if (typeof part.text === 'string' && part.text.trim()) {
      content.push({ type: 'text', text: part.text });
    }
  }

  return content;
}

/**
 * Convert a single GeminiPart[] that contains functionResponse entries
 * into OpenAI-format tool result messages.
 */
function geminiFunctionResponseToOpenAI(parts: GeminiPart[]): Array<{
  role: 'tool';
  tool_call_id: string;
  content: string;
}> {
  const results: Array<{ role: 'tool'; tool_call_id: string; content: string }> = [];
  let responseIndex = 0;

  for (const part of parts) {
    if (part.functionResponse) {
      const resp = part.functionResponse;
      // Extract the actual content — avoid double-JSON-encoding strings.
      // When result/error is already a string (e.g., subagent report), use it directly.
      const raw = resp.response?.result ?? resp.response?.error ?? resp.response;
      const content = typeof raw === 'string' ? raw : (raw ? JSON.stringify(raw) : '');
      results.push({
        role: 'tool',
        tool_call_id: (resp as any).id || `call_${resp.name}_${responseIndex}`,
        content,
      });
      responseIndex++;
    }
  }

  return results;
}

/**
 * Convert internal GeminiMessage history + current parts to OpenAI messages format.
 */
function buildOpenAIMessages(
  systemInstruction: string,
  history: GeminiMessage[],
  currentParts: GeminiPart[],
): Array<Record<string, unknown>> {
  const messages: Array<Record<string, unknown>> = [];

  // 1. System message
  if (systemInstruction.trim()) {
    messages.push({ role: 'system', content: systemInstruction });
  }

  // 2. History messages
  for (const msg of history) {
    // Check if this message contains function calls (model response with tool calls)
    const hasFunctionCalls = msg.parts.some((p) => p.functionCall);
    // Check if this message contains function responses (tool results)
    const hasFunctionResponses = msg.parts.some((p) => p.functionResponse);

    if (hasFunctionResponses) {
      // Tool result messages
      const toolMessages = geminiFunctionResponseToOpenAI(msg.parts);
      for (const tm of toolMessages) {
        messages.push(tm);
      }
    } else if (hasFunctionCalls) {
      // Model message with tool calls — translate to assistant + tool_calls
      const textParts = msg.parts.filter((p) => typeof p.text === 'string' && p.text.trim());
      const fcParts = msg.parts.filter((p) => p.functionCall);

      messages.push({
        role: 'assistant',
        content: textParts.map((p) => p.text).join('\n') || null,
        tool_calls: fcParts.map((p, idx) => {
          const fc = p.functionCall as any;
          const callId = fc.id || `call_${fc.name}_${idx}`;
          return {
            id: callId,
            type: 'function',
            function: {
              name: fc.name,
              arguments: JSON.stringify(fc.args ?? {}),
            },
            thought_signature: fc.thought_signature || fc.thoughtSignature || `${callId}_sig`,
          };
        }),
      });
    } else {
      // Regular text message
      const role = msg.role === 'model' ? 'assistant' : 'user';
      const content = geminiPartsToOpenAIContent(msg.parts);
      messages.push({ role, content });
    }
  }

  // 3. Current user turn
  const hasCurrentResponses = currentParts.some((p) => p.functionResponse);

  if (hasCurrentResponses) {
    const toolMessages = geminiFunctionResponseToOpenAI(currentParts);
    for (const tm of toolMessages) {
      messages.push(tm);
    }
  } else {
    const currentContent = geminiPartsToOpenAIContent(currentParts);
    if (currentContent && (typeof currentContent === 'string' ? currentContent.trim() : currentContent.length > 0)) {
      messages.push({ role: 'user', content: currentContent });
    }
  }

  return messages;
}

/**
 * Convert MCP tool declarations to OpenAI tool format.
 */
function toolsToOpenAI(tools: McpToolDeclaration[]): Array<{
  type: 'function';
  function: { name: string; description: string; parameters: unknown };
}> {
  return tools.map((t) => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters ?? { type: 'object', properties: {} },
    },
  }));
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════

/**
 * Generate a streaming response from VyxelFlow (OpenAI-compatible SSE).
 *
 * Converts internal Gemini format → OpenAI request, streams the response,
 * then returns results in the same shape the agentic loop expects:
 *   { fullText, functionCalls, rawModelParts }
 *
 * rawModelParts is synthesized back into GeminiPart[] format so the
 * agentic loop's history management works unchanged.
 */
export async function generateStream(
  options: GenerateOptions
): Promise<{ fullText: string; fullReasoningText?: string; functionCalls: AgentToolCall[]; rawModelParts: unknown[] }> {
  const { systemInstruction, history, currentParts, tools, callbacks, signal, temperature, model: modelOverride } = options;
  const resolvedModel = modelOverride || AGENT_CONFIG.model;

  // ⏱️ TIMING: Track auth
  const tAuthStart = performance.now();
  const [token, keyId] = await Promise.all([getAuthToken(), getKeyId()]);
  console.log(`[TIMING-VYXEL] 🔑 Auth resolved in ${(performance.now() - tAuthStart).toFixed(2)}ms`);

  // Build OpenAI-format payload
  const openAIMessages = buildOpenAIMessages(systemInstruction, history, currentParts);

  const payload: Record<string, unknown> = {
    model: resolvedModel,
    messages: openAIMessages,
    stream: true,
    temperature: temperature ?? undefined,
    max_tokens: AGENT_CONFIG.maxOutputTokens,
    top_p: AGENT_CONFIG.topP,
  };

  // Add tools if present
  if (tools && tools.length > 0) {
    payload.tools = toolsToOpenAI(tools);
    payload.tool_choice = 'auto';
  }

  // ⏱️ TIMING: Track request start
  const tRequestStart = performance.now();
  console.log(`[TIMING-VYXEL] 📤 Sending to VyxelFlow (${resolvedModel}, ${openAIMessages.length} messages, ${tools?.length ?? 0} tools)...`);

  // 🔍 DEBUG: Log signal state before fetch
  console.log(`[VYXEL-DEBUG] Signal state before fetch: aborted=${signal?.aborted ?? 'no signal'}`);
  console.log(`[VYXEL-DEBUG] Payload size: ${(JSON.stringify(payload).length / 1024).toFixed(1)} KB`);

  const MAX_RETRIES = 3;
  const BASE_DELAY_MS = 1000;

  let response: Response;
  let lastNetworkErr: any = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    // If signal is already aborted, bail immediately (user cancelled)
    if (signal?.aborted) {
      const abortErr = new Error('[VyxelFlow] Request aborted by user.');
      callbacks.onError?.(abortErr);
      throw abortErr;
    }

    try {
      response = await fetch(`${VYXELFLOW_BASE_URL}/v1/playground/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          'Connection': 'keep-alive',
          'Authorization': `Bearer ${token}`,
          'X-Key-Id': keyId,
        },
        body: JSON.stringify(payload),
        signal,
      });
      lastNetworkErr = null;
      break; // Success — exit retry loop
    } catch (networkErr: any) {
      lastNetworkErr = networkErr;

      // AbortError = user cancelled or timeout — don't retry
      if (networkErr?.name === 'AbortError' || signal?.aborted) {
        const abortErr = new Error('[VyxelFlow] Request aborted.');
        callbacks.onError?.(abortErr);
        throw abortErr;
      }

      if (attempt < MAX_RETRIES) {
        const delay = BASE_DELAY_MS * Math.pow(2, attempt); // 1s, 2s, 4s
        console.warn(`[VYXEL-RETRY] Attempt ${attempt + 1}/${MAX_RETRIES} failed: ${networkErr?.message}. Retrying in ${delay}ms...`);
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }

  // All retries exhausted — report gracefully instead of crashing
  if (lastNetworkErr) {
    const errMsg = lastNetworkErr?.message || 'Unknown network error';
    console.error(`[VYXEL-RETRY] All ${MAX_RETRIES} retries exhausted. Last error: ${errMsg}`);
    const friendlyErr = new Error(
      `[VyxelFlow] Network error after ${MAX_RETRIES} retries: ${errMsg}. Check your internet connection or try again.`
    );
    callbacks.onError?.(friendlyErr);
    throw friendlyErr;
  }

  // 🔍 DEBUG: Log response details
  const _httpStatus = response.status;
  const _contentType = response.headers.get('content-type');
  const _payloadSizeKB = parseFloat((JSON.stringify(payload).length / 1024).toFixed(1));
  console.log(`[VYXEL-DEBUG] Response received: status=${_httpStatus}, type=${response.type}, ok=${response.ok}`);
  console.log(`[VYXEL-DEBUG] Content-Type: ${_contentType}`);
  console.log(`[VYXEL-DEBUG] Response.body exists: ${!!response.body}, bodyUsed: ${response.bodyUsed}`);
  console.log(`[VYXEL-DEBUG] Signal after fetch: aborted=${signal?.aborted ?? 'no signal'}`);

  if (!response.ok) {
    const errText = await response.text();
    const err = new Error(`[VyxelFlowClient] API error ${response.status}: ${errText.slice(0, 300)}`) as Error & { status?: number };
    (err as any).status = response.status;
    callbacks.onError?.(err);
    throw err;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const err = new Error('[VyxelFlowClient] No response body');
    callbacks.onError?.(err);
    throw err;
  }

  const decoder = new TextDecoder();
  let fullText = '';
  let fullReasoningText = '';
  const functionCalls: AgentToolCall[] = [];
  const rawModelParts: unknown[] = [];
  let buffer = '';

  // Track accumulated tool calls by index (OpenAI streams them incrementally)
  const toolCallAccumulator = new Map<number, {
    id: string;
    name: string;
    arguments: string;
    thought_signature?: string;
  }>();

  // ⏱️ TIMING: Track TTFB
  let tFirstChunk: number | null = null;
  let chunkCount = 0;
  let firstChunkRaw = '';
  let readerDoneOnFirst = false;
  let signalAbortedDuringStream = false;
  let streamError: string | null = null;

  try {
    while (true) {
      const { done, value } = await reader.read();
      
      // 🔍 DEBUG: Log first 3 reads and the final one
      if (chunkCount < 3 || done) {
        console.log(`[VYXEL-DEBUG] reader.read() #${chunkCount}: done=${done}, bytes=${value?.length ?? 0}, signalAborted=${signal?.aborted ?? 'n/a'}`);
      }
      
      // Capture first read state
      if (chunkCount === 0 && done) readerDoneOnFirst = true;
      if (chunkCount === 0 && value) firstChunkRaw = decoder.decode(value.slice(0, 500));
      
      if (done) break;
      if (signal?.aborted) {
        console.warn(`[VYXEL-DEBUG] ⚠️ Signal aborted during stream! Chunk #${chunkCount}`);
        signalAbortedDuringStream = true;
        break;
      }

      if (tFirstChunk === null) {
        tFirstChunk = performance.now();
        console.log(`[TIMING-VYXEL] ⚡ TTFB: ${(tFirstChunk - tRequestStart).toFixed(2)}ms`);
      }
      chunkCount++;

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const dataStr = line.slice(6).trim();
        if (!dataStr || dataStr === '[DONE]') continue;

        try {
          const data = JSON.parse(dataStr);
          
          if (data.error) {
            const errMsg = typeof data.error === 'string' ? data.error : data.error.message || 'Unknown stream error';
            const errType = typeof data.error === 'object' ? data.error.type : undefined;
            const error = new Error(`[VyxelFlow] API Error: ${errMsg}`) as Error & { rateLimited?: boolean };
            if (errType === 'rate_limit') {
              error.rateLimited = true;
            }
            throw error;
          }

          const choices = data.choices;
          if (!choices || choices.length === 0) continue;

          const delta = choices[0].delta;
          if (!delta) continue;

          // Handle reasoning content (DeepSeek thinking tokens)
          // Stream to UI for live feedback, but don't add to fullText
          if (delta.reasoning_content) {
            fullReasoningText += delta.reasoning_content;
            callbacks.onChunk(delta.reasoning_content, 'reasoning');
          }

          // Handle text content
          if (delta.content) {
            fullText += delta.content;
            callbacks.onChunk(delta.content, 'text');
          }

          // Handle tool calls (streamed incrementally)
          if (delta.tool_calls) {
            for (const tc of delta.tool_calls) {
              const idx = tc.index ?? 0;

              if (!toolCallAccumulator.has(idx)) {
                toolCallAccumulator.set(idx, {
                  id: tc.id || `call_${Date.now()}_${idx}`,
                  name: tc.function?.name || '',
                  arguments: '',
                  thought_signature: tc.thought_signature || tc.thoughtSignature,
                });

                // 🔔 Notify UI immediately so tool card shows in "pending" state
                const newAcc = toolCallAccumulator.get(idx)!;
                if (newAcc.name && callbacks.onToolCallDetected) {
                  callbacks.onToolCallDetected({ index: idx, id: newAcc.id, name: newAcc.name });
                }
              }

              const acc = toolCallAccumulator.get(idx)!;
              if (tc.id) acc.id = tc.id;
              if (tc.function?.name) {
                const wasEmpty = !acc.name;
                acc.name = tc.function.name;
                // Fire callback if name arrived in a later chunk (first chunk had no name)
                if (wasEmpty && acc.name && callbacks.onToolCallDetected) {
                  callbacks.onToolCallDetected({ index: idx, id: acc.id, name: acc.name });
                }
              }
              if (tc.function?.arguments) acc.arguments += tc.function.arguments;
              if (tc.thought_signature) acc.thought_signature = tc.thought_signature;
              else if (tc.thoughtSignature) acc.thought_signature = tc.thoughtSignature;
            }
          }
        } catch (err: any) {
          if (err?.message?.includes('[VyxelFlow]')) {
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

  // ── Finalize tool calls from accumulated data ──
  for (const [, acc] of toolCallAccumulator) {
    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = JSON.parse(acc.arguments || '{}');
    } catch {
      parsedArgs = {};
    }

    functionCalls.push({
      id: acc.id,
      name: acc.name,
      args: parsedArgs,
      status: 'pending',
      startedAt: Date.now(),
    });
  }

  // ── Fallback: Parse <tool_call> blocks from text content ──
  // If the stream transformer didn't intercept XML tool call blocks
  // (e.g., DeepSeek without tool-aware transformer), detect them here.
  // Handles both formats:
  //   Standard:  <tool_call>{"name":"...", "arguments":{...}}</tool_call>
  //   Attribute: <tool_call name="..."> {args} </tool_call>
  if (functionCalls.length === 0 && fullText.match(/<tool_call[\s>]/)) {
    const TOOL_CALL_RE = /<tool_call(?:\s+name="([^"]*)")?\s*>\s*([\s\S]*?)\s*<\/tool_call>/g;
    const matches = [...fullText.matchAll(TOOL_CALL_RE)];

    for (const match of matches) {
      const attrName = match[1]; // from name="..." attribute (may be undefined)
      const body = match[2].trim();
      try {
        const parsed = JSON.parse(body);
        const name = parsed.name || attrName;
        if (name) {
          functionCalls.push({
            id: `call_${Date.now()}_${functionCalls.length}`,
            name,
            args: parsed.arguments ?? parsed,
            status: 'pending',
            startedAt: Date.now(),
          });
        }
      } catch {
        // Graceful: try regex extraction for malformed JSON
        const nameMatch = body.match(/"name"\s*:\s*"([^"]+)"/);
        const resolvedName = nameMatch?.[1] || attrName;
        if (resolvedName) {
          functionCalls.push({
            id: `call_${Date.now()}_${functionCalls.length}`,
            name: resolvedName,
            args: {},
            status: 'pending',
            startedAt: Date.now(),
          });
        }
      }
    }

    if (functionCalls.length > 0) {
      // Strip ALL tool call blocks from the displayed text (both formats)
      fullText = fullText.replace(/<tool_call[^>]*>[\s\S]*?<\/tool_call>/g, '').trim();
    }
  }

  // ── Synthesize rawModelParts in GeminiPart format ──
  // The agentic loop expects these for history management
  if (fullText.trim()) {
    rawModelParts.push({ text: fullText });
  }
  for (const fc of functionCalls) {
    // Find matching accumulator to get thought_signature
    const acc = Array.from(toolCallAccumulator.values()).find(a => a.id === fc.id);
    const rawCall: any = {
      id: fc.id,
      name: fc.name,
      args: fc.args,
    };
    if (acc?.thought_signature) {
      rawCall.thoughtSignature = acc.thought_signature;
      rawCall.thought_signature = acc.thought_signature;
    }
    rawModelParts.push({ functionCall: rawCall });
  }

  // ⏱️ TIMING: Complete
  const totalTime = performance.now() - tRequestStart;
  console.log(
    `[TIMING-VYXEL] ✅ Stream completed in ${totalTime.toFixed(2)}ms ` +
    `(${chunkCount} chunks, ${fullText.length} chars, ${functionCalls.length} tool calls)`
  );

  // 📊 Save diagnostics for debug dump
  lastStreamDiagnostics = {
    httpStatus: _httpStatus,
    contentType: _contentType,
    payloadSizeKB: _payloadSizeKB,
    chunkCount,
    totalChars: fullText.length,
    totalToolCalls: functionCalls.length,
    ttfbMs: tFirstChunk ? parseFloat((tFirstChunk - tRequestStart).toFixed(2)) : null,
    totalMs: parseFloat(totalTime.toFixed(2)),
    firstChunkRaw,
    readerDoneOnFirst,
    signalAbortedDuringStream,
    error: streamError,
  };

  return { fullText, fullReasoningText, functionCalls, rawModelParts };
}
