/**
 * spawn_subagent handler — Client-side only, ZERO duplication
 *
 * Directly calls runAgenticLoop (the SAME loop the main agent uses).
 * Same model, same tools, same streaming, same everything.
 * Only difference: subagent gets its own system instruction + can't spawn recursion.
 *
 * Updates are pushed via a callback that patches the SubagentRun in React state.
 *
 * Error Handling Strategy:
 * - STARTUP_TIMEOUT_MS: kills subagent if it never begins streaming (API down, auth fail)
 * - Budget timeout: kills subagent after fixed runtime (prevents runaway)
 * - AUTO-RETRY: transient errors (network, rate limit, parse) trigger 1 automatic retry
 *   with exponential backoff before reporting failure to the parent agent
 * - All errors return structured MCP-style error responses to the parent agent
 */

import { runAgenticLoop } from './agentic-loop';
import { syncMessage } from './tool-handlers';
import type { LoopDeps } from './types';
import type { ContentBlock, GeminiPart, GeminiMessage, AgentMessage, StreamingState, McpToolDeclaration } from '../../types';
import type { SpawnSubagentPayload, SubagentRun, SubagentUpdateCallback } from '../../types/subagent';
// PoW imports removed — subagents now route through the zero-PoW Gemini proxy

// ── Prevent duplicate concurrent runs ──
const running = new Set<string>();

// ═══════════════════════════════════════════════════════════════
// SUBAGENT TOOL APPROVAL — Module-level resolver bridge
//
// When a subagent's agentic loop pauses for tool approval, the
// running async function creates a Promise and stores its resolver
// here. The UI calls approveSubagentTool/rejectSubagentTool which
// resolves the Promise, unblocking the async function to resume.
// ═══════════════════════════════════════════════════════════════

interface SubagentApprovalAction {
  approved: boolean;
}

const approvalResolvers = new Map<string, (action: SubagentApprovalAction) => void>();

/** Called from SubagentCard UI — approve the pending tool and resume the subagent */
export function approveSubagentTool(subagentId: string): void {
  const resolver = approvalResolvers.get(subagentId);
  if (resolver) {
    console.log(`[subagent:${subagentId}] ✅ Tool APPROVED by user`);
    resolver({ approved: true });
    approvalResolvers.delete(subagentId);
  } else {
    console.warn(`[subagent:${subagentId}] approveSubagentTool called but no pending resolver`);
  }
}

/** Called from SubagentCard UI — reject the pending tool and resume the subagent */
export function rejectSubagentTool(subagentId: string): void {
  const resolver = approvalResolvers.get(subagentId);
  if (resolver) {
    console.log(`[subagent:${subagentId}] ❌ Tool REJECTED by user`);
    resolver({ approved: false });
    approvalResolvers.delete(subagentId);
  } else {
    console.warn(`[subagent:${subagentId}] rejectSubagentTool called but no pending resolver`);
  }
}

/** Max time to wait for a subagent to produce its first streaming update (ms). */
const STARTUP_TIMEOUT_MS = 300_000; // 5 minutes — generous for complex API calls

/** No budget timeout — subagents run until they finish their task or hit MAX_DEPTH. */
// const DEFAULT_MAX_RUNTIME_MINUTES removed — unlimited runtime

/** Subagents use the same MAX_DEPTH (50) as the primary agent — no artificial limit. */
// const SUBAGENT_MAX_DEPTH removed — uses MAX_DEPTH from constants

/**
 * Max subagents that can run concurrently ACROSS ALL nesting levels (global cap).
 * Protects the NVIDIA NIM 40 RPM shared rate limit (each subagent is its own
 * request stream) and keeps the UI readable. The module-level `liveSubagentCount`
 * counter is checked by handleSpawnSubagent before launching any new subagent,
 * so nested fan-out cannot multiply past this budget.
 */
const MAX_CONCURRENT_SUBAGENTS = 5;

/**
 * Live count of subagents currently running across ALL nesting levels.
 * Incremented synchronously in handleSpawnSubagent (slot reservation) and
 * decremented in executeSubagentInBackground's finally block (slot release).
 * This prevents nested subagent spawning from bypassing the global cap.
 */
let liveSubagentCount = 0;

/**
 * Maximum nesting depth for subagent delegation.
 * 0 = main agent, 1 = subagent, 2 = sub-subagent.
 * Prevents unbounded recursive fan-out while still allowing multi-layer
 * parallel decomposition for complex tasks.
 */
const MAX_NESTING_DEPTH = 2;

// ═══════════════════════════════════════════════════════════════
// ERROR CLASSIFICATION — Determines retry eligibility
// ═══════════════════════════════════════════════════════════════

type ErrorType = 'network_error' | 'rate_limit' | 'parse_error' | 'api_error' | 'timeout/abort' | 'runtime_error';

/** Max automatic retries for transient errors. */
const MAX_RETRIES = 2;

/** Base backoff delay in ms. Actual delay = BASE_BACKOFF * 2^attempt (exponential). */
const BASE_BACKOFF_MS = 3_000; // 3s first retry, 6s second (if MAX_RETRIES > 1)

/** Errors that are safe to retry — transient by nature. */
const RETRYABLE_ERRORS: Set<ErrorType> = new Set([
  'network_error',
  'rate_limit',
  'parse_error',
  'api_error',
]);

/**
 * Classify an error message into a structured type.
 * Used by both the retry logic and the error report builder.
 */
function classifyError(err: unknown): { type: ErrorType; message: string; stack: string } {
  const message = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error ? err.stack ?? '' : '';
  const lower = message.toLowerCase();
  const isAbort = lower.includes('abort') || lower.includes('aborterror');

  const type: ErrorType = isAbort
    ? 'timeout/abort'
    : lower.includes('json') ? 'parse_error'
    : lower.includes('fetch') || lower.includes('network') || lower.includes('econnrefused') ? 'network_error'
    : lower.includes('rate') || lower.includes('429') || lower.includes('too many') ? 'rate_limit'
    : lower.includes('api error') || lower.includes('500') || lower.includes('502') || lower.includes('503') || lower.includes('server busy') ? 'api_error'
    : 'runtime_error';

  return { type, message, stack };
}

/**
 * Check if an error is transient and eligible for automatic retry.
 */
function isRetryable(errorType: ErrorType): boolean {
  return RETRYABLE_ERRORS.has(errorType);
}

/**
 * Calculate exponential backoff delay for a given attempt number.
 * attempt=0 → BASE_BACKOFF_MS, attempt=1 → BASE_BACKOFF_MS*2, etc.
 */
function getBackoffDelay(attempt: number): number {
  return BASE_BACKOFF_MS * Math.pow(2, attempt);
}

// ═══════════════════════════════════════════════════════════════
// CORE EXECUTION — Single attempt of the agentic loop
// ═══════════════════════════════════════════════════════════════

/**
 * Run a single attempt of the subagent's agentic loop.
 * Returns the final report text on success, throws on failure.
 */
async function runSubagentCore(
  run: SubagentRun,
  parentDeps: LoopDeps,
  onUpdate: SubagentUpdateCallback,
  contentBlocks: ContentBlock[],
  allToolsUsed: string[],
  messages: AgentMessage[],
  assistantId: string,
): Promise<string> {
  // Mark running
  onUpdate(run.id, {
    status: 'running',
    messages: [...messages],
    streamingState: { status: 'thinking', currentText: '', activeToolCalls: [], agenticDepth: 0 },
  });

  // Track whether the subagent ever starts producing output
  let hasStarted = false;
  let startupTimerId: ReturnType<typeof setTimeout> | null = null;

  // Build subagent system instruction
  const systemInstruction = [
    `You are a focused subagent named "${run.name}".`,
    run.system_instruction,
    `Work efficiently. When done, provide a clear summary of what you accomplished.`,
    `IMPORTANT: You are a fully autonomous worker. You CANNOT use ask_user — you must make your own decisions, never ask the user for clarification. If uncertain, use your best judgment and proceed. You CAN spawn_subagent if your task requires further parallel decomposition.`,
  ].join('\n');

  // Only block ask_user — subagents can't pause for user input (they're background workers).
  // spawn_subagent is ALLOWED so subagents can nest-delegate for complex multi-layer work.
  const SUBAGENT_BLOCKED_TOOLS = new Set(['ask_user']);
  const filteredTools = parentDeps.tools.current.filter(t => !SUBAGENT_BLOCKED_TOOLS.has(t.name));
  const toolsRef = { current: filteredTools } as React.MutableRefObject<McpToolDeclaration[]>;
  console.log(`[spawn_subagent] 🔧 Tools: ${parentDeps.tools.current.length} → ${filteredTools.length} (blocked: ${SUBAGENT_BLOCKED_TOOLS.size})`);

  const controller = new AbortController();

  // ── Propagate the parent's Stop into this subagent ──
  // Without this link the subagent keeps streaming on its own controller
  // after the user hits Stop, and its onUpdate callbacks flip the UI back
  // to "running" seconds later. Also unblocks a paused approval wait so
  // the async function can unwind instead of hanging forever.
  const parentSignal = parentDeps.controller.signal;
  const onParentAbort = () => {
    controller.abort();
    const resolver = approvalResolvers.get(run.id);
    if (resolver) {
      resolver({ approved: false });
      approvalResolvers.delete(run.id);
    }
  };
  if (parentSignal.aborted) onParentAbort();
  else parentSignal.addEventListener('abort', onParentAbort);

  let currentStreamingState: StreamingState = {
    status: 'idle',
    currentText: '',
    activeToolCalls: [],
    agenticDepth: 0,
  };

  // Adapter LoopDeps — same interface, different state targets
  const subDeps: LoopDeps = {
    assistantId,
    contentBlocks,
    allToolsUsed,
    systemInstruction,
    controller,
    profileId: parentDeps.profileId,
    tools: toolsRef,
    passSignalToToolExec: false,
    pageId: parentDeps.pageId,
    // ── Respect VITE_SUBAGENT_PROVIDER / VITE_SUBAGENT_MODEL ──
    // Defaults to vyxelflow + kimi-k2.6 (via /v1/playground/chat/completions).
    // Only uses gemini direct client when provider is explicitly "gemini".
    model: import.meta.env.VITE_SUBAGENT_PROVIDER === 'gemini'
      ? 'gemini-3.5-flash-lite'
      : (import.meta.env.VITE_SUBAGENT_MODEL || 'kimi-k2.6'),
    temperature: parentDeps.temperature,

    // Adapter: streaming state → push to React
    setStreamingState: (updater) => {
      const state = typeof updater === 'function'
        ? updater(currentStreamingState)
        : updater;
      currentStreamingState = state;

      // Mark subagent as alive on first real output
      if (!hasStarted && (state.status === 'streaming' || state.status === 'tool_calling' || state.currentText)) {
        hasStarted = true;
        if (startupTimerId) {
          clearTimeout(startupTimerId);
          startupTimerId = null;
        }
        console.log(`[subagent:${run.name}] 💚 First output received — startup timeout cleared`);
      }

      // Sync assistant message content
      const lastIdx = messages.length - 1;
      if (lastIdx < 0) {
        messages.push({
          id: `subagent-msg-${Date.now()}`,
          role: 'assistant',
          content: state.currentText || '',
          contentBlocks: [...contentBlocks],
          isStreaming: state.status !== 'idle',
          createdAt: new Date().toISOString(),
        });
      } else {
        messages[lastIdx] = {
          ...messages[lastIdx],
          content: state.currentText || messages[lastIdx].content,
          contentBlocks: [...contentBlocks],
          isStreaming: state.status !== 'idle',
        };
      }

      onUpdate(run.id, {
        messages: [...messages],
        tools_used: allToolsUsed.length,
        streamingState: { ...state },
      });
    },

    // Adapter: message updates
    setMessages: (updater) => {
      const last = messages[messages.length - 1];
      if (!last) return;
      const fakeMessages = updater([last]);
      if (Array.isArray(fakeMessages) && fakeMessages.length > 0) {
        messages[messages.length - 1] = fakeMessages[0];
        onUpdate(run.id, { messages: [...messages] });
      }
    },

    // Adapter: persist (just finalize the message)
    persistMessage: async (msg: AgentMessage) => {
      messages[messages.length - 1] = { ...msg, isStreaming: false };
      onUpdate(run.id, { messages: [...messages] });
    },

    // Subagents are autonomous EXCEPT for tool approval — no ask_user questions
    pendingQuestionRef: { current: null } as React.MutableRefObject<any>,
    // Real ref — the agentic loop writes pending approval data here
    pendingToolApprovalRef: { current: null } as React.MutableRefObject<any>,
    // ── Thread nesting depth so nested spawn_subagent calls can be gated ──
    // Each subagent is one level deeper than its parent.
    subagentNestingDepth: (parentDeps.subagentNestingDepth ?? 0) + 1,
  };

  // No budget timeout — subagents run until they complete or hit MAX_DEPTH (50 iterations).
  // The startup timeout still catches dead-on-arrival cases (API down, auth fail).

  // Startup timeout — catches: API down, auth failure, rate limit, network hang
  startupTimerId = setTimeout(() => {
    if (!hasStarted) {
      console.error(`[subagent:${run.name}] 🚨 STARTUP TIMEOUT — no output after ${STARTUP_TIMEOUT_MS / 1000}s, aborting`);
      controller.abort();
      onUpdate(run.id, {
        status: 'failed',
        report: `Subagent "${run.name}" failed to start within ${STARTUP_TIMEOUT_MS / 1000} seconds. ` +
          `This usually means the API endpoint is down, rate-limited, or the model failed to initialize. ` +
          `Try again or reduce the number of concurrent subagents.`,
        streamingState: { status: 'error', currentText: '', activeToolCalls: [], agenticDepth: 0 },
        completed_at: Date.now(),
      });
    }
  }, STARTUP_TIMEOUT_MS);

  try {
    // ═══ RUN THE AGENTIC LOOP — with approval pause/resume support ═══
    let currentHistory: GeminiMessage[] = [];
    let currentParts: GeminiPart[] = [{ text: run.initial_task }];
    let currentDepth = 0;

    console.log(`[subagent:${run.name}] 🧠 Starting agentic loop (model: ${subDeps.model}, tools: ${filteredTools.length})`);
    console.log(`[subagent:${run.name}] 📝 Task: ${run.initial_task.substring(0, 200)}${run.initial_task.length > 200 ? '...' : ''}`);

    // Approval loop — re-enters the agentic loop after each approval cycle
    let loopResult = await runAgenticLoop(subDeps, currentHistory, currentParts, currentDepth);

    while ((loopResult === null || loopResult === false) && subDeps.pendingToolApprovalRef.current) {
      // ── Loop paused for tool approval ──
      const pendingApproval = subDeps.pendingToolApprovalRef.current;
      const pendingTool = pendingApproval.resultsList.find((r: any) => r.isPendingAuth);

      console.log(`[subagent:${run.name}] ⏸️ Paused — tool approval required for "${pendingTool?.name}"`);

      // Update UI with approval metadata
      onUpdate(run.id, {
        status: 'requires_approval',
        pendingApproval: pendingTool ? {
          toolName: pendingTool.name,
          toolArgs: pendingTool.args as Record<string, unknown>,
          toolCallId: pendingTool.id,
        } : undefined,
        streamingState: {
          status: 'requires_approval',
          currentText: `⚠️ Approval needed for tool: ${pendingTool?.name || 'unknown'}`,
          activeToolCalls: [],
          agenticDepth: pendingApproval.depth,
        },
      });

      // ── Create deferred Promise — pauses this async function ──
      const userAction = await new Promise<SubagentApprovalAction>((resolve) => {
        approvalResolvers.set(run.id, resolve);
      });

      console.log(`[subagent:${run.name}] 🔄 User action received: ${userAction.approved ? 'APPROVED' : 'REJECTED'}`);

      // ── Process the approval/rejection ──
      const MAX_TOOL_RESULT_CHARS = 8000;

      for (const toolResult of pendingApproval.resultsList) {
        if (!toolResult.isPendingAuth) continue;

        if (userAction.approved) {
          try {
            const { executeToolCall } = await import('../../services/mcp-bridge');
            const result = await executeToolCall(
              toolResult.name,
              toolResult.args,
              subDeps.profileId,
              controller.signal,
              true, // forceExecute — user approved
              subDeps.pageId || undefined, // page-scope isolation — never fall back to the wrong page
            );
            toolResult.isPendingAuth = false;
            toolResult.result = result;
            toolResult.error = result.success ? null : result.content;
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            toolResult.isPendingAuth = false;
            toolResult.error = errMsg;
          }
        } else {
          toolResult.isPendingAuth = false;
          toolResult.error = 'Rejected by user';
        }
      }

      // Build functionResponse parts from the completed results
      const toolResponseParts: GeminiPart[] = pendingApproval.resultsList.map((settled: any) => {
        let rawContent = '';
        let isErr = false;
        if (settled.error) {
          rawContent = settled.error;
          isErr = true;
        } else if (settled.result) {
          rawContent = settled.result.content ?? '';
          isErr = settled.result.isError ?? false;
        }
        const truncated = rawContent.length > MAX_TOOL_RESULT_CHARS
          ? rawContent.slice(0, MAX_TOOL_RESULT_CHARS) + `\n[...truncated, ${rawContent.length - MAX_TOOL_RESULT_CHARS} chars omitted]`
          : rawContent;
        const responseBody = isErr ? { error: truncated } : { result: truncated };
        return { functionResponse: { id: settled.id, name: settled.name, response: responseBody } as any };
      });

      // Clear the pending ref and update UI back to running
      subDeps.pendingToolApprovalRef.current = null;
      onUpdate(run.id, {
        status: 'running',
        pendingApproval: undefined,
        streamingState: { status: 'thinking', currentText: '', activeToolCalls: [], agenticDepth: pendingApproval.depth },
      });

      // ── Re-enter the agentic loop with the tool results ──
      loopResult = await runAgenticLoop(subDeps, pendingApproval.currentHistory, toolResponseParts, pendingApproval.depth);
    }

    console.log(`[subagent:${run.name}] ✅ Agentic loop completed successfully`);
  } finally {
    if (startupTimerId) clearTimeout(startupTimerId);
    parentSignal.removeEventListener('abort', onParentAbort);
    // Cleanup any dangling resolver
    approvalResolvers.delete(run.id);
  }

  // Extract final report — prefer text blocks, fall back to tool summary
  const textBlocks = contentBlocks
    .filter((b): b is ContentBlock & { type: 'text'; text: string } => b.type === 'text' && !!b.text?.trim());

  if (textBlocks.length > 0) {
    return textBlocks.map(b => b.text).join('\n');
  }

  // No text output — build a structured report from tool calls and reasoning
  const reportLines: string[] = [];

  // Include reasoning summary if available
  const reasoningBlocks = contentBlocks.filter(b => b.type === 'reasoning' && (b as any).text?.trim());
  if (reasoningBlocks.length > 0) {
    const reasoningText = reasoningBlocks.map(b => (b as any).text).join('\n');
    reportLines.push(`**Reasoning**: ${reasoningText.substring(0, 500)}${reasoningText.length > 500 ? '...' : ''}`);
  }

  // Summarize tool calls with their results
  const toolGroups = contentBlocks.filter(b => b.type === 'tool_group');
  if (toolGroups.length > 0) {
    reportLines.push('**Tools executed:**');
    for (const group of toolGroups) {
      const calls = (group as any).toolCalls as Array<{ name: string; status: string; result?: string }> | undefined;
      if (!calls) continue;
      for (const tc of calls) {
        const statusIcon = tc.status === 'success' ? '✅' : tc.status === 'error' ? '❌' : '⏳';
        const preview = tc.result ? ` — ${tc.result.substring(0, 150)}${tc.result.length > 150 ? '...' : ''}` : '';
        reportLines.push(`  ${statusIcon} ${tc.name}: ${tc.status}${preview}`);
      }
    }
  }

  // Summarize subagent results if any
  const subagentBlocks = contentBlocks.filter(b => b.type === 'subagent');
  if (subagentBlocks.length > 0) {
    reportLines.push('**Subagent results:**');
    for (const block of subagentBlocks) {
      const sub = (block as any).subagent;
      if (sub) {
        reportLines.push(`  • ${sub.name}: ${sub.status}${sub.report ? ` — ${sub.report.substring(0, 200)}` : ''}`);
      }
    }
  }

  if (reportLines.length === 0) {
    return `Subagent "${run.name}" completed but produced no text output or tool results. ${allToolsUsed.length} tool call(s) were attempted: ${allToolsUsed.join(', ') || 'none'}.`;
  }

  return reportLines.join('\n');
}

// ═══════════════════════════════════════════════════════════════
// EXECUTOR — Wraps core with auto-retry for transient failures
// ═══════════════════════════════════════════════════════════════

/**
 * Execute a subagent with automatic retry on transient failures.
 *
 * Retry strategy:
 * - Classifies errors into types (network, rate_limit, parse, api, abort, runtime)
 * - Only retries transient errors (network, rate_limit, parse, api)
 * - Never retries abort/timeout or runtime errors (those are permanent)
 * - Uses exponential backoff: 3s, 6s, 12s...
 * - Max 1 retry by default (configurable via MAX_RETRIES)
 * - On retry: resets content blocks, messages, and tools — fresh start
 * - Updates the SubagentCard with "Retrying..." status during backoff
 */
async function executeSubagentInBackground(
  run: SubagentRun,
  parentDeps: LoopDeps,
  onUpdate: SubagentUpdateCallback,
): Promise<void> {
  if (running.has(run.id)) {
    // Duplicate call — release the slot reserved by handleSpawnSubagent
    // since the finally block below won't run for this early return.
    liveSubagentCount = Math.max(0, liveSubagentCount - 1);
    return;
  }
  running.add(run.id);

  let lastError: { type: ErrorType; message: string; stack: string } | null = null;

  try {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      // ── Fresh state for each attempt ──
      const contentBlocks: ContentBlock[] = [];
      const allToolsUsed: string[] = [];
      const assistantId = `subagent-${run.id}-${Date.now()}-a${attempt}`;

      const messages: AgentMessage[] = [
        {
          id: `${run.id}-user`,
          role: 'user',
          content: run.initial_task,
          createdAt: new Date().toISOString(),
        },
        {
          id: assistantId,
          role: 'assistant',
          content: '',
          contentBlocks: [],
          isStreaming: true,
          createdAt: new Date().toISOString(),
        },
      ];

      try {
        const report = await runSubagentCore(
          run, parentDeps, onUpdate,
          contentBlocks, allToolsUsed, messages, assistantId,
        );

        // ── SUCCESS — finalize and return ──
        messages[messages.length - 1] = {
          ...messages[messages.length - 1],
          isStreaming: false,
          content: report,
          contentBlocks: [...contentBlocks],
        };

        onUpdate(run.id, {
          status: 'completed',
          report,
          messages: [...messages],
          tools_used: allToolsUsed.length,
          retryCount: attempt,
          streamingState: { status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 },
          completed_at: Date.now(),
        });

        if (attempt > 0) {
          console.log(`[subagent:${run.name}] 🔄 Succeeded on retry attempt ${attempt}`);
        }
        return; // Done — exit the retry loop

      } catch (err) {
        // ── User hit Stop — not a failure, don't retry, don't alarm ──
        if (parentDeps.controller.signal.aborted) {
          console.log(`[subagent:${run.name}] ⏹️ Stopped by user`);
          onUpdate(run.id, {
            status: 'failed',
            report: `Subagent "${run.name}" was stopped by the user.`,
            streamingState: { status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 },
            completed_at: Date.now(),
          });
          return;
        }

        lastError = classifyError(err);
        console.error(`[subagent:${run.name}] ❌ Attempt ${attempt + 1}/${MAX_RETRIES + 1} failed (${lastError.type}):`, lastError.message);

        // ── Check if we should retry ──
        const hasRetriesLeft = attempt < MAX_RETRIES;
        const canRetry = isRetryable(lastError.type) && hasRetriesLeft;

        if (canRetry) {
          const delay = getBackoffDelay(attempt);
          console.log(`[subagent:${run.name}] 🔄 Transient error (${lastError.type}) — retrying in ${delay / 1000}s...`);

          // Update UI to show retry status
          onUpdate(run.id, {
            retryCount: attempt + 1,
            streamingState: {
              status: 'thinking',
              currentText: `⚡ Transient error (${lastError.type}) — auto-retrying in ${delay / 1000}s...`,
              activeToolCalls: [],
              agenticDepth: 0,
            },
          });

          // Wait with exponential backoff
          await new Promise(resolve => setTimeout(resolve, delay));
          continue; // Next attempt
        }

        // ── No more retries — report failure ──
        break;
      }
    }

    // ── All attempts exhausted — build structured error report ──
    if (lastError) {
      const retryNote = MAX_RETRIES > 0
        ? `\nAuto-Retry: Exhausted ${MAX_RETRIES} retry attempt(s) — error persisted.`
        : '';

      const structuredReport = [
        `❌ Subagent "${run.name}" FAILED`,
        `Error Type: ${lastError.type}`,
        `Message: ${lastError.message}`,
        retryNote,
        `Elapsed: ${((Date.now() - run.created_at) / 1000).toFixed(1)}s`,
        '',
        'Suggested Actions:',
        lastError.type === 'network_error' ? '- Check network connectivity and retry' : '',
        lastError.type === 'rate_limit' ? '- Wait 30-60 seconds before retrying' : '',
        lastError.type === 'timeout/abort' ? '- The subagent was killed (budget or startup timeout). Consider a simpler task.' : '',
        lastError.type === 'api_error' ? '- The API returned an error. Check model availability.' : '',
        lastError.type === 'parse_error' ? '- Malformed response from the API. Retry may fix this.' : '',
      ].filter(Boolean).join('\n');

      console.error(`[subagent:${run.name}] ❌ Final failure (${lastError.type}):`, lastError.message);
      if (lastError.stack) console.error(`[subagent:${run.name}] Stack:`, lastError.stack.substring(0, 500));

      onUpdate(run.id, {
        status: 'failed',
        report: structuredReport,
        streamingState: { status: 'error', currentText: '', activeToolCalls: [], agenticDepth: 0 },
        completed_at: Date.now(),
      });
    }

  } finally {
    running.delete(run.id);
    // ── Release the global slot reserved by handleSpawnSubagent ──
    liveSubagentCount = Math.max(0, liveSubagentCount - 1);
  }
}

// ═══════════════════════════════════════════════════════════════
// MAIN HANDLER — BLOCKING + PARALLEL (called from agentic-loop.ts)
//
// Accepts ALL spawn_subagent calls from a single model turn.
// Runs them in parallel, AWAITS ALL completions, then returns
// the reports as functionResponse parts — enabling sequential thinking.
// ═══════════════════════════════════════════════════════════════

export async function handleSpawnSubagent(
  deps: LoopDeps,
  spawnCalls: Array<{ id?: string; name: string; args: unknown }>,
  finalModelParts: GeminiPart[],
  currentHistory: GeminiMessage[],
  currentPartsForModel: GeminiPart[],
): Promise<GeminiPart[]> {
  // Push history entries for continuity (once, before any work)
  currentHistory.push({ role: 'user', parts: currentPartsForModel });
  currentHistory.push({ role: 'model', parts: finalModelParts });

  // ── Validate & build runs in parallel ──
  const tasks: Array<{
    call: (typeof spawnCalls)[0];
    run: SubagentRun;
    onUpdate: SubagentUpdateCallback;
  }> = [];

  const validationErrors: GeminiPart[] = [];

  // ── Nesting depth guard — prevent unbounded recursive fan-out ──
  const currentNestingDepth = deps.subagentNestingDepth ?? 0;

  if (currentNestingDepth >= MAX_NESTING_DEPTH) {
    console.warn(`[spawn_subagent] ⛔ Max nesting depth (${MAX_NESTING_DEPTH}) reached — rejecting all ${spawnCalls.length} spawn call(s)`);
    for (const call of spawnCalls) {
      validationErrors.push({
        functionResponse: {
          id: call.id,
          name: 'spawn_subagent',
          response: {
            error: `Maximum subagent nesting depth (${MAX_NESTING_DEPTH}) reached. You cannot spawn further subagents. ` +
              `Complete the task yourself using your own tools.`,
          },
        } as any,
      });
    }
    return validationErrors;
  }

  // ── Global concurrency guard — shared across ALL nesting levels ──
  // The module-level `liveSubagentCount` tracks every subagent currently
  // running. This prevents nested fan-out from multiplying past the budget
  // (e.g., 5 subagents each spawning 5 = 25 concurrent streams).
  const availableSlots = MAX_CONCURRENT_SUBAGENTS - liveSubagentCount;

  if (availableSlots <= 0) {
    console.warn(`[spawn_subagent] ⛔ Global subagent cap reached (${liveSubagentCount}/${MAX_CONCURRENT_SUBAGENTS}) — rejecting all ${spawnCalls.length} spawn call(s)`);
    for (const call of spawnCalls) {
      validationErrors.push({
        functionResponse: {
          id: call.id,
          name: 'spawn_subagent',
          response: {
            error: `Global subagent limit reached: ${liveSubagentCount} of ${MAX_CONCURRENT_SUBAGENTS} slots are in use across all nesting levels. ` +
              `Wait for running subagents to finish, then try again.`,
          },
        } as any,
      });
    }
    return validationErrors;
  }

  const allowedCalls = spawnCalls.slice(0, availableSlots);
  const rejectedCalls = spawnCalls.slice(availableSlots);

  for (const call of rejectedCalls) {
    console.warn(`[spawn_subagent] ⛔ Over global cap (${liveSubagentCount}/${MAX_CONCURRENT_SUBAGENTS}) — rejecting extra call ${call.id}`);
    validationErrors.push({
      functionResponse: {
        id: call.id,
        name: 'spawn_subagent',
        response: {
          error: `Subagent limit reached: only ${availableSlots} slot(s) available (${liveSubagentCount} already running globally). ` +
            `This call was NOT started. Consolidate related work into the available subagents, ` +
            `or wait for them to finish and spawn again.`,
        },
      } as any,
    });
  }

  for (const call of allowedCalls) {
    const args = call.args as SpawnSubagentPayload;

    // Detailed MCP-style validation with field-by-field feedback
    const missingFields: string[] = [];
    if (!args.subagent_name) missingFields.push('subagent_name (a short descriptive name like "Log-Analyzer")');
    if (!args.system_instruction) missingFields.push('system_instruction (the system prompt defining the subagent role)');
    if (!args.initial_task) missingFields.push('initial_task (the concrete, actionable task to execute)');

    if (missingFields.length > 0) {
      const errorMsg = `spawn_subagent VALIDATION ERROR: Missing ${missingFields.length} required field(s):\n` +
        missingFields.map(f => `  • ${f}`).join('\n') + '\n\n' +
        'All 3 fields are REQUIRED. Provide them and retry.\n\n' +
        'You MUST pass ALL arguments inside the function call arguments object.\n' +
        'Example: spawn_subagent({"subagent_name": "Researcher", "system_instruction": "You are a research assistant.", "initial_task": "Research AI trends"})\n\n' +
        'Do NOT leave the arguments empty or null.\n' +
        'Received args: ' + JSON.stringify(args, null, 2).substring(0, 500);

      console.warn(`[spawn_subagent] ❌ Validation failed for call ${call.id}:`, errorMsg);
      validationErrors.push({
        functionResponse: {
          id: call.id,
          name: 'spawn_subagent',
          response: { error: errorMsg },
        } as any,
      });
      continue;
    }

    const runId = `subagent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const subagentRun: SubagentRun = {
      id: runId,
      name: args.subagent_name,
      status: 'pending',
      system_instruction: args.system_instruction,
      initial_task: args.initial_task,
      tool_access: args.tool_access ?? [],
      tools_used: 0,
      messages: [],
      streamingState: { status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 },
      report: null,
      debugLogs: [],
      retryCount: 0,
      created_at: Date.now(),
      completed_at: null,
    };

    // Push subagent ContentBlock into the message stream (shows as inline card)
    deps.contentBlocks.push({ type: 'subagent', subagent: subagentRun });

    // Create update callback — patches the subagent in the contentBlocks array
    const onUpdate: SubagentUpdateCallback = (id, patch) => {
      const block = deps.contentBlocks.find(
        (b): b is ContentBlock & { type: 'subagent' } =>
          b.type === 'subagent' && b.subagent.id === id,
      );
      if (block) {
        block.subagent = { ...block.subagent, ...patch };
        // Keep parent message flagged as streaming regardless of individual
        // subagent status. The parent agentic loop is still running until
        // useSendMessage finalizes everything — flipping isStreaming=false
        // here prematurely exposes footer UI (skill badges, timestamp)
        // while other subagents are still working.
        syncMessage(deps, true);
      }
    };

    tasks.push({ call, run: subagentRun, onUpdate });
  }

  // ── Reserve global slots NOW (synchronously) for every task that passed ──
  // validation. This prevents a concurrent nested handleSpawnSubagent call
  // (from another subagent) from seeing stale availability and over-booking.
  // Slots are released in executeSubagentInBackground's finally block.
  liveSubagentCount += tasks.length;
  console.log(`[spawn_subagent] 🎫 Reserved ${tasks.length} global slot(s) — ${liveSubagentCount}/${MAX_CONCURRENT_SUBAGENTS} now in use (depth ${currentNestingDepth})`);

  // Sync all pending cards into the UI at once
  syncMessage(deps, tasks.length > 0);

  if (tasks.length === 0) {
    return validationErrors; // All calls had validation errors
  }

  const plural = tasks.length > 1;
  const totalSubagents = tasks.length;

  // ── PHASE 1: Hiring — setting up subagent runs before they start ──
  // Start at 0/total and increment as each subagent is queued for launch.
  // We hold this phase visible for a short beat before the first launch so
  // the user actually sees the "Hiring subagents" status — otherwise with a
  // tiny stagger it flickers past too fast to read.
  deps.setStreamingState((prev) => ({
    ...prev,
    status: 'hiring_subagents',
    subagentProgress: { completed: 0, total: totalSubagents },
  }));
  syncMessage(deps, true);

  // Minimum time the hiring phase is shown before the first launch fires.
  // Gives the UI at least one render frame + a readable pause.
  const HIRING_PHASE_MIN_MS = 600;
  await new Promise(resolve => setTimeout(resolve, HIRING_PHASE_MIN_MS));

  // ── Zero-PoW Gemini proxy — no warming, no throttling needed ──
  // Subagents route through /api/dashboard_agent/generate (Vercel serverless)
  // with key rotation. Stagger launches so the hiring counter is readable:
  // with 5 subagents at 700ms stagger, hiring phase is visible for ~4s total.
  const STAGGER_DELAY_MS = 700;
  console.log(`[spawn_subagent] 🚀 Launching ${tasks.length} subagent${plural ? 's' : ''} — staggered ${STAGGER_DELAY_MS}ms apart`);

  // ── PHASE 2: Awaiting — once all are dispatched, track completion count ──
  // Counters mutate across the Promise.allSettled callbacks.
  let hiredCount = 0;
  let completedCount = 0;

  // ── Stagger subagent launches ──
  const settled = await Promise.allSettled(
    tasks.map(({ run, onUpdate }, index) =>
      new Promise<void>((resolve) => {
        const launchDelay = index * STAGGER_DELAY_MS;
        if (launchDelay > 0) {
          onUpdate(run.id, {
            streamingState: { status: 'thinking', currentText: `⏳ Queued — launching in ${(launchDelay / 1000).toFixed(1)}s...`, activeToolCalls: [], agenticDepth: 0 },
          });
        }
        setTimeout(() => {
          // ── User hit Stop during the hiring/stagger window — never launch.
          // Release the slot reserved by the pre-launch bulk reservation
          // (normally released in executeSubagentInBackground's finally).
          if (deps.controller.signal.aborted) {
            liveSubagentCount = Math.max(0, liveSubagentCount - 1);
            onUpdate(run.id, {
              status: 'failed',
              report: `Subagent "${run.name}" was stopped by the user before launch.`,
              streamingState: { status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 },
              completed_at: Date.now(),
            });
            resolve();
            return;
          }
          hiredCount += 1;
          // This callback fires once per subagent (staggered by launchDelay).
          // Each time it runs, it increments hiredCount and updates the hiring
          // progress counter. Only when hiredCount === totalSubagents (i.e. the
          // last subagent has been queued) do we flip the status from
          // 'hiring_subagents' to 'awaiting_subagents' so the UI transitions
          // from the hiring phase to the waiting-for-results phase.
          if (hiredCount < totalSubagents) {
            deps.setStreamingState((prev) => ({
              ...prev,
              status: 'hiring_subagents',
              subagentProgress: { completed: hiredCount, total: totalSubagents },
            }));
          } else {
            deps.setStreamingState((prev) => ({
              ...prev,
              status: 'awaiting_subagents',
              subagentProgress: { completed: completedCount, total: totalSubagents },
            }));
          }

          executeSubagentInBackground(run, deps, onUpdate)
            .catch(() => {/* errors already reported via onUpdate */ })
            .finally(() => {
              completedCount += 1;
              // Only bump the counter if we're still awaiting — the parent loop
              // may have already moved on to 'thinking' via another path.
              deps.setStreamingState((prev) => {
                if (prev.status !== 'awaiting_subagents') return prev;
                return {
                  ...prev,
                  subagentProgress: { completed: completedCount, total: totalSubagents },
                };
              });
              resolve();
            });
        }, launchDelay);
      })
    ),
  );

  console.log(`[spawn_subagent] ✅ All ${tasks.length} subagent${plural ? 's' : ''} finished`);

  // ── All subagents are done — clear progress meta so the parent loop can
  //    transition to its next status (thinking) cleanly.
  deps.setStreamingState((prev) => ({
    ...prev,
    subagentProgress: undefined,
  }));

  // ── Build function response parts from the completed runs ──
  const responseParts: GeminiPart[] = tasks.map(({ call, run }, i) => {
    // Re-read the latest state from contentBlocks (patched by onUpdate)
    const block = deps.contentBlocks.find(
      (b): b is ContentBlock & { type: 'subagent' } =>
        b.type === 'subagent' && b.subagent.id === run.id,
    );
    const finalRun = block?.subagent ?? run;

    const status = settled[i];
    const isError = status.status === 'rejected' || finalRun.status === 'failed' || finalRun.status === 'timeout';
    const report = finalRun.report ?? (isError ? `Subagent "${finalRun.name}" failed or timed out.` : 'Task completed (no report).');

    const MAX_REPORT_CHARS = 6_000;
    const truncatedReport = report.length > MAX_REPORT_CHARS
      ? report.slice(0, MAX_REPORT_CHARS) + `\n[...truncated, ${report.length - MAX_REPORT_CHARS} chars omitted]`
      : report;

    return {
      functionResponse: {
        id: call.id,
        name: 'spawn_subagent',
        response: isError
          ? { error: truncatedReport }
          : {
            result: `[Subagent "${finalRun.name}" completed — ${finalRun.tools_used} tools used${finalRun.retryCount > 0 ? `, recovered after ${finalRun.retryCount} retry` : ''}]\n\n${truncatedReport}`,
          },
      } as any,
    };
  });

  return [...validationErrors, ...responseParts];
}
