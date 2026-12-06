/**
 * VyxelFlow Client — Stream Handler
 * Processes OpenAI-compatible SSE streaming responses.
 * Includes DeepSeek reasoning-content recovery for empty tool call args.
 */

import type { AgentToolCall } from '../../types';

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
// HELPERS
// ═══════════════════════════════════════════════════════════════

/**
 * Chunk size for streaming text to the UI (both reasoning and content).
 * 20 chars balances smooth per-frame typing feel vs. React re-render overhead.
 * Kept the same for both paths so the streaming cadence stays consistent.
 */
const STREAM_CHUNK_SIZE = 20;

/**
 * Split a string into chunks of approximately `size` grapheme clusters.
 * Uses Intl.Segmenter when available to avoid splitting surrogate pairs
 * or combining marks (emoji, ZWJ sequences). Falls back to Array.from
 * (codepoint-safe but not grapheme-safe) on older runtimes.
 */
function chunkByGraphemes(text: string, size: number): string[] {
  if (text.length <= size) return [text];

  const graphemes: string[] =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? [...new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((s: any) => s.segment)
      : Array.from(text); // codepoint-safe fallback (not grapheme-safe for ZWJ)

  const chunks: string[] = [];
  for (let i = 0; i < graphemes.length; i += size) {
    chunks.push(graphemes.slice(i, i + size).join(''));
  }
  return chunks;
}

/** Split text into top-level JSON objects using brace-aware parsing. */
function splitTopLevelJson(text: string): string[] {
  const results: string[] = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\' && inStr) { esc = true; continue; }
    if (ch === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && start !== -1) {
        results.push(text.slice(start, i + 1));
        start = -1;
      }
    }
  }
  return results;
}

// ═══════════════════════════════════════════════════════════════
// STREAM PROCESSOR
// ═══════════════════════════════════════════════════════════════

/**
 * Process an SSE stream from the VyxelFlow API.
 *
 * Consumes the Response body and populates the provided containers
 * with text, reasoning, and tool call data. Fires callbacks as data
 * arrives for live UI updates.
 */
export async function processStream(
  response: Response,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
  requestStartTime?: number,
): Promise<{
  fullText: string;
  fullReasoningText: string;
  functionCalls: AgentToolCall[];
  rawModelParts: unknown[];
}> {
  const tRequestStart = requestStartTime ?? performance.now();
  const _httpStatus = response.status;
  const _contentType = response.headers.get('content-type');
  const _payloadSizeKB = 0; // Not available post-request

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

  // Track accumulated tool calls by unique key (handles DeepSeek's all-index-0 pattern)
  // Keys are either "id:{callId}" for identified calls, or "idx:{n}" for index-only
  const toolCallAccumulator = new Map<string, {
    id: string;
    name: string;
    arguments: string;
    thought_signature?: string;
  }>();

  let tFirstChunk: number | null = null;
  let chunkCount = 0;
  let firstChunkRaw = '';
  let readerDoneOnFirst = false;
  let signalAbortedDuringStream = false;
  let streamError: string | null = null;

  try {
    while (true) {
      const { done, value } = await reader.read();

      // Capture first read state
      if (chunkCount === 0 && done) readerDoneOnFirst = true;
      if (chunkCount === 0 && value) firstChunkRaw = decoder.decode(value.slice(0, 500));

      if (done) break;
      if (signal?.aborted) {
        signalAbortedDuringStream = true;
        // ── CRITICAL: Propagate abort instead of silently falling through
        // into finalization. Release the upstream reader first so the
        // SSE connection doesn't linger, then throw so the caller can
        // unwind cleanly without persisting a partial "final result".
        reader.cancel().catch(() => {});
        throw new DOMException('Stream aborted by user', 'AbortError');
      }

      if (tFirstChunk === null) {
        tFirstChunk = performance.now();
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

          // Handle reasoning content — grapheme-safe chunking for smooth streaming
          if (delta.reasoning_content) {
            fullReasoningText += delta.reasoning_content;
            for (const chunk of chunkByGraphemes(delta.reasoning_content, STREAM_CHUNK_SIZE)) {
              callbacks.onChunk(chunk, 'reasoning');
            }
          }

          // Handle text content — grapheme-safe chunking for smooth streaming
          if (delta.content) {
            fullText += delta.content;
            for (const chunk of chunkByGraphemes(delta.content, STREAM_CHUNK_SIZE)) {
              callbacks.onChunk(chunk, 'text');
            }
          }

          // Handle tool calls (streamed incrementally — clean OpenAI format)
          // IMPORTANT: DeepSeek's worker emits multiple tool calls ALL on index=0,
          // each with a unique tc.id. We must detect new IDs and create separate
          // accumulator entries instead of concatenating into one invalid JSON blob.
          if (delta.tool_calls) {
            for (const tc of delta.tool_calls) {
              const idx = tc.index ?? 0;

              // Determine the accumulator key:
              // If this chunk has a tc.id, it starts a NEW tool call (or continues one with that ID).
              // The worker sends each tool call with its own unique ID on index=0.
              let accKey: string;
              if (tc.id) {
                // New tool call ID — use it as the unique key
                accKey = `id:${tc.id}`;
              } else {
                // Continuation chunk (no id) — append to the most recently created entry
                // for this index. Fall back to the index itself.
                accKey = `idx:${idx}`;
                // Find the most recent entry that was created for this index
                for (const [key] of [...toolCallAccumulator].reverse()) {
                  if (key === `idx:${idx}` || key.startsWith('id:')) {
                    accKey = key;
                    break;
                  }
                }
              }

              if (!toolCallAccumulator.has(accKey)) {
                toolCallAccumulator.set(accKey, {
                  id: tc.id || `call_${Date.now()}_${toolCallAccumulator.size}`,
                  name: tc.function?.name || '',
                  arguments: '',
                  thought_signature: tc.thought_signature || tc.thoughtSignature,
                });

                // Notify UI immediately so tool card shows in "pending" state
                const newAcc = toolCallAccumulator.get(accKey)!;
                if (newAcc.name && callbacks.onToolCallDetected) {
                  callbacks.onToolCallDetected({ index: toolCallAccumulator.size - 1, id: newAcc.id, name: newAcc.name });
                }
              }

              const acc = toolCallAccumulator.get(accKey)!;
              if (tc.id && !acc.id.startsWith('call_')) acc.id = tc.id;
              else if (tc.id) acc.id = tc.id;
              if (tc.function?.name) {
                const wasEmpty = !acc.name;
                acc.name = tc.function.name;
                if (wasEmpty && acc.name && callbacks.onToolCallDetected) {
                  callbacks.onToolCallDetected({ index: toolCallAccumulator.size - 1, id: acc.id, name: acc.name });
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
    // AbortError is expected during page unload or manual stop.
    // Re-throw it so the caller (agentic-loop → useSendMessage) can skip
    // finalization, tool-arg recovery, TTS, and persistence. Swallowing it
    // here caused the old bug where clicking stop still produced a "final
    // result" card because the loop thought the stream completed cleanly.
    const isAbort =
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError');
    if (isAbort) {
      console.log('[stream-handler] ⏹️ Stream aborted — propagating AbortError to caller');
      reader.cancel().catch(() => {});
      throw err;
    }
    callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
    throw err;
  } finally {
    reader.releaseLock();
  }

  // ── Finalize tool calls from accumulated data ──
  // Track which tool calls had args intentionally empty (model sent "{}" or "")
  // vs. genuinely failed (corrupt/missing arg chunks). Only the latter need recovery.
  const intentionallyEmptyArgs = new Set<string>();

  for (const [, acc] of toolCallAccumulator) {
    let parsedArgs: Record<string, unknown> = {};
    let rawArgs = acc.arguments || '';

    // If the model explicitly sent "{}" or sent nothing (no required params),
    // that's intentional — no recovery needed.
    const trimmedRaw = rawArgs.trim();
    const isIntentionallyEmpty = trimmedRaw === '{}' || trimmedRaw === '';

    try {
      parsedArgs = JSON.parse(rawArgs || '{}');
    } catch {
      // Safety net: if args is concatenated JSON like "{...}{...}{...}",
      // split into individual objects using brace-aware splitting
      // (regex-based split breaks on nested braces).
      const splitAttempt = splitTopLevelJson(rawArgs);
      if (splitAttempt.length > 1) {
        // Multiple concatenated JSON objects — create separate function calls for each
        for (let i = 0; i < splitAttempt.length; i++) {
          try {
            const splitParsed = JSON.parse(splitAttempt[i]);
            if (i === 0) {
              parsedArgs = splitParsed;
            } else {
              // Push additional split calls as separate function calls
              functionCalls.push({
                id: `${acc.id}_split_${i}`,
                name: acc.name,
                args: splitParsed,
                status: 'pending',
                startedAt: Date.now(),
              });
            }
          } catch { /* skip invalid fragments */ }
        }
      } else {
        parsedArgs = {};
      }
    }

    functionCalls.push({
      id: acc.id,
      name: acc.name,
      args: parsedArgs,
      status: 'pending',
      startedAt: Date.now(),
    });

    // Mark this call if empty args are intentional (not a stream failure)
    if (isIntentionallyEmpty && Object.keys(parsedArgs).length === 0) {
      intentionallyEmptyArgs.add(acc.id);
    }
  }

  // ── Recovery: fix tool calls with empty args ──
  // DeepSeek reasoning models "think" about tool arguments in reasoning_content
  // but sometimes output empty {} in the actual function call. They consider the
  // args already "expressed" in their thinking phase.
  // Recovery priority: reasoning text → content text → XML tags → bare JSON
  //
  // IMPORTANT: Skip tool calls where empty args are INTENTIONAL (model sent "{}"
  // or no args at all). These are tools with no required params — not failures.
  const emptyArgCalls = functionCalls.filter(
    fc => Object.keys(fc.args as Record<string, unknown>).length === 0
      && !intentionallyEmptyArgs.has(fc.id),
  );

  if (emptyArgCalls.length > 0) {
    // ── Helper: extract JSON objects from text ──
    const extractJsonObjects = (text: string): Record<string, unknown>[] => {
      const results: Record<string, unknown>[] = [];
      let searchFrom = 0;
      while (searchFrom < text.length) {
        const idx = text.indexOf('{', searchFrom);
        if (idx === -1) break;
        let depth = 0, inStr = false, esc = false, jsonEnd = -1;
        for (let i = idx; i < text.length; i++) {
          const ch = text[i];
          if (esc) { esc = false; continue; }
          if (ch === '\\' && inStr) { esc = true; continue; }
          if (ch === '"') { inStr = !inStr; continue; }
          if (inStr) continue;
          if (ch === '{') depth++;
          else if (ch === '}') { depth--; if (depth === 0) { jsonEnd = i + 1; break; } }
        }
        if (jsonEnd === -1) { searchFrom = idx + 1; continue; }
        try {
          let candidate = text.slice(idx, jsonEnd);
          const parsed = JSON.parse(candidate);
          if (typeof parsed === 'object' && parsed !== null && Object.keys(parsed).length > 0) {
            results.push(parsed);
          }
        } catch { /* skip */ }
        searchFrom = jsonEnd;
      }
      return results;
    };

    // ── Strategy 0 (PRIMARY): Mine reasoning content for args ──
    // DeepSeek's thinking tokens contain the actual arg values the model "decided on"
    if (fullReasoningText.trim()) {
      const reasoningJsons = extractJsonObjects(fullReasoningText);

      for (const fc of emptyArgCalls) {
        if (Object.keys(fc.args as Record<string, unknown>).length > 0) continue; // Already recovered

        // Look for JSON objects that match the tool's expected parameters
        // For spawn_subagent: must have subagent_name, system_instruction, initial_task
        for (let i = 0; i < reasoningJsons.length; i++) {
          const candidate = reasoningJsons[i];

          // Check if this looks like a wrapper: {"name": "tool_name", "arguments": {...}}
          if (candidate.name && candidate.arguments && typeof candidate.arguments === 'object') {
            if (candidate.name === fc.name) {
              (fc as any).args = candidate.arguments;
              reasoningJsons.splice(i, 1);
              console.log(`[stream-handler] 🧠 Recovered args for "${fc.name}" from REASONING (wrapper format, ${Object.keys(candidate.arguments as object).length} keys)`);
              break;
            }
            continue;
          }

          // Check for direct arg objects with string values that look like real args
          // (not metadata, not code snippets — actual tool parameters)
          const keys = Object.keys(candidate);
          const hasStringValues = keys.some(k => typeof candidate[k] === 'string' && (candidate[k] as string).length > 3);
          if (keys.length >= 2 && hasStringValues) {
            // Extra validation for spawn_subagent: at least 2 of 3 required fields
            const spawnKeys = ['subagent_name', 'system_instruction', 'initial_task'];
            const matchingKeys = keys.filter(k => spawnKeys.includes(k));
            if (fc.name === 'spawn_subagent' && matchingKeys.length >= 2) {
              (fc as any).args = candidate;
              reasoningJsons.splice(i, 1);
              console.log(`[stream-handler] 🧠 Recovered args for "${fc.name}" from REASONING (direct match, ${keys.length} keys)`);
              break;
            }
            // For non-spawn tools, accept any object with 2+ string-valued keys
            if (fc.name !== 'spawn_subagent' && keys.length >= 2) {
              (fc as any).args = candidate;
              reasoningJsons.splice(i, 1);
              console.log(`[stream-handler] 🧠 Recovered args for "${fc.name}" from REASONING (generic match, ${keys.length} keys)`);
              break;
            }
          }
        }
      }
    }

    // ── Strategy 1: XML-tagged args in fullText ──
    const stillEmpty = emptyArgCalls.filter(fc => Object.keys(fc.args as Record<string, unknown>).length === 0);

    if (stillEmpty.length > 0 && fullText.trim()) {
      const xmlRegex = /<(?:tool_call|invoke)(?:\s+name="([^"]+)")?\s*>([\s\S]*?)<\/?(?:tool_call|invoke)[^>]*>/g;
      let xmlMatch: RegExpExecArray | null;
      const xmlExtracted = new Map<string, Record<string, unknown>>();

      while ((xmlMatch = xmlRegex.exec(fullText)) !== null) {
        const attrName = xmlMatch[1];
        const jsonStr = xmlMatch[2].trim();
        if (!attrName) continue;
        try {
          const parsed = JSON.parse(jsonStr);
          if (typeof parsed === 'object' && parsed !== null && Object.keys(parsed).length > 0) {
            if (parsed.arguments && typeof parsed.arguments === 'object') {
              xmlExtracted.set(attrName, parsed.arguments);
            } else {
              xmlExtracted.set(attrName, parsed);
            }
          }
        } catch { /* skip */ }
      }

      // ── Strategy 2: Bare JSON in fullText ──
      const textJsons = extractJsonObjects(fullText);

      // Apply recovered args
      for (const fc of stillEmpty) {
        // Try XML match first
        const xmlArgs = xmlExtracted.get(fc.name);
        if (xmlArgs && Object.keys(xmlArgs).length > 0) {
          (fc as any).args = xmlArgs;
          console.log(`[stream-handler] 🔧 Recovered args for "${fc.name}" from XML text (${Object.keys(xmlArgs).length} keys)`);
          continue;
        }

        // Try bare JSON from text
        for (let i = 0; i < textJsons.length; i++) {
          const candidate = textJsons[i];
          if (candidate.name && candidate.arguments && typeof candidate.arguments === 'object') {
            if (candidate.name === fc.name) {
              (fc as any).args = candidate.arguments;
              textJsons.splice(i, 1);
              console.log(`[stream-handler] 🔧 Recovered args for "${fc.name}" from text JSON wrapper (${Object.keys(candidate.arguments as object).length} keys)`);
              break;
            }
          } else if (Object.keys(candidate).length >= 2) {
            (fc as any).args = candidate;
            textJsons.splice(i, 1);
            console.log(`[stream-handler] 🔧 Recovered args for "${fc.name}" from bare text JSON (${Object.keys(candidate).length} keys)`);
            break;
          }
        }
      }

      // Strip tool call XML from fullText to prevent UI duplication
      if (emptyArgCalls.some(fc => Object.keys(fc.args as Record<string, unknown>).length > 0)) {
        fullText = fullText
          .replace(/<(?:tool_call|invoke)(?:\s+name="[^"]*")?\s*>[\s\S]*?<\/?(?:tool_call|invoke)[^>]*>/g, '')
          .trim();
      }
    }

    // ── Log final recovery status ──
    const recovered = emptyArgCalls.filter(fc => Object.keys(fc.args as Record<string, unknown>).length > 0);
    const stillFailed = emptyArgCalls.filter(fc => Object.keys(fc.args as Record<string, unknown>).length === 0);
    if (recovered.length > 0) {
      console.log(`[stream-handler] ✅ Recovered args for ${recovered.length}/${emptyArgCalls.length} empty tool call(s)`);
    }
    if (stillFailed.length > 0) {
      console.warn(`[stream-handler] ⚠️ ${stillFailed.length} tool call(s) still have empty args after recovery. Names: ${stillFailed.map(fc => fc.name).join(', ')}`);
      // Dump first 500 chars of reasoning for debugging
      if (fullReasoningText.trim()) {
        console.warn(`[stream-handler] 🧠 Reasoning preview (first 500 chars): ${fullReasoningText.slice(0, 500)}`);
      }
    }
  }

  // ── Fallback: scan fullText for tool calls the primary parser missed entirely ──
  if (functionCalls.length === 0) {
    // Fallback A: XML-tagged tool calls — <tool_call name="...">JSON</tool_call name="...">
    // or <invoke name="...">...</invoke>
    const xmlRegex = /<(?:tool_call|invoke)(?:\s+name="([^"]+)")?\s*>([\s\S]*?)<\/?(?:tool_call|invoke)[^>]*>/g;
    let xmlMatch: RegExpExecArray | null;
    while ((xmlMatch = xmlRegex.exec(fullText)) !== null) {
      const attrName = xmlMatch[1];
      const jsonStr = xmlMatch[2].trim();
      try {
        const parsed = JSON.parse(jsonStr);
        // Standard format: {"name": "...", "arguments": {...}}
        if (parsed.name && typeof parsed.name === 'string') {
          const args = parsed.arguments && typeof parsed.arguments === 'object'
            ? parsed.arguments as Record<string, unknown>
            : parsed;
          functionCalls.push({
            id: `call_${Date.now()}_${functionCalls.length}`,
            name: parsed.name,
            args,
            status: 'pending',
            startedAt: Date.now(),
          });
        }
        // Attribute format: name in XML attribute, body is just args
        else if (attrName) {
          functionCalls.push({
            id: `call_${Date.now()}_${functionCalls.length}`,
            name: attrName,
            args: parsed as Record<string, unknown>,
            status: 'pending',
            startedAt: Date.now(),
          });
        }
      } catch {
        // Malformed JSON — skip entirely (don't push empty args)
      }
    }

    // Fallback B: Bare JSON with {"name": "...", "arguments": {...}}
    if (functionCalls.length === 0 && fullText.includes('"name"')) {
    const marker = '{"name":';
    let searchFrom = 0;
    while (searchFrom < fullText.length) {
      const idx = fullText.indexOf(marker, searchFrom);
      if (idx === -1) break;
      let depth = 0, inStr = false, esc = false, jsonEnd = -1;
      for (let i = idx; i < fullText.length; i++) {
        const ch = fullText[i];
        if (esc) { esc = false; continue; }
        if (ch === '\\' && inStr) { esc = true; continue; }
        if (ch === '"') { inStr = !inStr; continue; }
        if (inStr) continue;
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) { jsonEnd = i + 1; break; } }
      }
      if (jsonEnd === -1) { searchFrom = idx + 1; continue; }
      try {
        const parsed = JSON.parse(fullText.slice(idx, jsonEnd));
        if (parsed.name && typeof parsed.name === 'string' && parsed.arguments && typeof parsed.arguments === 'object') {
          functionCalls.push({
            id: `call_${Date.now()}_${functionCalls.length}`,
            name: parsed.name,
            args: parsed.arguments as Record<string, unknown>,
            status: 'pending',
            startedAt: Date.now(),
          });
          searchFrom = jsonEnd;
          continue;
        }
      } catch { /* not valid JSON */ }
      searchFrom = idx + 1;
    }
    } // end Fallback B
  } // end outer fallback block

  // ── Synthesize rawModelParts in GeminiPart format ──
  if (fullText.trim()) {
    rawModelParts.push({ text: fullText });
  }
  for (const fc of functionCalls) {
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

  // Save diagnostics for debug dump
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
