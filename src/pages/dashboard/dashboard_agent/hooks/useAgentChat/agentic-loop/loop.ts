/**
 * Core agentic loop: think → act → think → act
 *
 * Shared between sendMessage and submitHumanAnswer — the only
 * difference is whether the AbortController signal is forwarded to
 * tool execution (controlled by `deps.passSignalToToolExec`).
 *
 * This file owns the orchestration only. Sanitization, stream
 * callbacks, normal-tool execution, and constants live in their
 * sibling modules.
 */

import { syncMessage, handleAskUser } from '../tool-handlers';
import { handleSpawnSubagent } from '../spawn-subagent-handler';
import type { LoopDeps } from '../types';
import type {
  AgentToolCall,
  ContentBlock,
  GeminiMessage,
  GeminiPart,
} from '../../../types';
import { AGENT_CONFIG } from '../../../types';
import { MAX_DEPTH, MAX_CONSECUTIVE_DUPLICATES } from './constants';
import { fingerprintToolCalls } from './fingerprint';
import { looksLikeAnnouncedToolCall } from './announce-detector';
import { resolveStreamClient } from './stream-resolver';
import { sanitizeFinalText } from './text-sanitizers';
import { createStreamSession } from './stream-callbacks';
import { executeNormalTools } from './execute-normal-tools';

/**
 * Run the core agentic loop: think → act → think → act
 *
 * Returns true if the loop completed normally, false if paused for
 * `ask_user` / tool approval.
 *
 * @param maxDepthOverride — optional lower depth limit (e.g. 10 for subagents)
 */
export async function runAgenticLoop(
  deps: LoopDeps,
  initialHistory: GeminiMessage[],
  initialParts: GeminiPart[],
  startDepth: number,
  maxDepthOverride?: number,
): Promise<boolean> {
  let isDone = false;
  let depth = startDepth;
  const currentHistory: GeminiMessage[] = [...initialHistory];
  let currentPartsForModel = initialParts;
  let emptyOutputRetried = false;
  let announceWithoutCallRetried = false;

  // ── Duplicate tool call tracker ──
  let prevToolFingerprint = '';
  let consecutiveDuplicateCount = 0;
  const effectiveMaxDepth = maxDepthOverride ?? MAX_DEPTH;

  const tLoopStart = performance.now();
  console.log(
    `[TIMING-LOOP] 🔄 Agentic loop started at depth ${startDepth} (maxDepth: ${effectiveMaxDepth})`,
  );

  while (!isDone) {
    depth++;
    const tIterStart = performance.now();
    console.log(`[TIMING-LOOP] 🔁 Iteration ${depth} started`);

    // ── CRITICAL: Check abort BEFORE any work this iteration. Without
    // this, a stop click between iterations (e.g. after a tool result
    // returns) would still fire the next stream request and produce a
    // final message.
    if (deps.controller.signal.aborted) {
      console.log(`[agenticLoop] ⏹️ Aborted at iteration ${depth} — unwinding`);
      throw new DOMException('Agentic loop aborted by user', 'AbortError');
    }

    // ── Guard: prevent infinite loops ──
    if (depth > effectiveMaxDepth) {
      console.error(`[agenticLoop] 🚨 Max depth (${effectiveMaxDepth}) reached.`, {
        depth,
        toolsUsed: deps.allToolsUsed,
      });
      deps.contentBlocks.push({
        type: 'text',
        text:
          "I'm sorry, I exceeded the maximum number of reasoning steps. Please try a simpler request or break it into smaller parts.",
      });
      syncMessage(deps, false);
      break;
    }

    // ── STREAM: build callbacks + run the model (with fallback) ──
    // `let` (not const) so the fallback path can fully swap the session
    // reference — every downstream getter must read the winning session.
    let session = createStreamSession({ deps, depth });

    const tStreamStart = performance.now();
    let streamResult: { fullText: string; functionCalls: any[]; rawModelParts: any[] };
    let activeModel = deps.model;

    try {
      const generateStream = resolveStreamClient(deps.model);
      streamResult = await generateStream({
        systemInstruction: deps.systemInstruction,
        history: currentHistory,
        currentParts: currentPartsForModel,
        tools: deps.tools.current,
        signal: deps.controller.signal,
        temperature: deps.temperature,
        model: deps.model,
        callbacks: session.callbacks,
      });
    } catch (streamErr) {
      // Never retry user-initiated aborts
      if (streamErr instanceof DOMException && streamErr.name === 'AbortError') throw streamErr;
      if (streamErr instanceof Error && streamErr.name === 'AbortError') throw streamErr;

      const fallbackModel = AGENT_CONFIG.fallbackModel;
      if (fallbackModel && fallbackModel !== deps.model) {
        console.warn(
          `[agenticLoop] ⚠️ Primary model "${deps.model}" failed at depth ${depth}:`,
          streamErr instanceof Error ? streamErr.message : streamErr,
          `— retrying with fallback model "${fallbackModel}"`,
        );

        // Rebuild stream session (the old one's callbacks are tainted)
        const fallbackSession = createStreamSession({ deps, depth });
        const fallbackStream = resolveStreamClient(fallbackModel);
        activeModel = fallbackModel;

        streamResult = await fallbackStream({
          systemInstruction: deps.systemInstruction,
          history: currentHistory,
          currentParts: currentPartsForModel,
          tools: deps.tools.current,
          signal: deps.controller.signal,
          temperature: deps.temperature,
          model: fallbackModel,
          callbacks: fallbackSession.callbacks,
        });

        // Fully swap the session reference so EVERY downstream getter
        // (getStreamingToolCards, getStreamingToolGroupBlock, getStreamReasoning,
        // etc.) reads the fallback session's state — a partial field copy left
        // some getters pointing at the tainted primary session.
        session = fallbackSession;

        console.log(
          `[agenticLoop] ✅ Fallback model "${fallbackModel}" succeeded at depth ${depth}`,
        );
      } else {
        // No fallback available — propagate the original error
        throw streamErr;
      }
    }

    const { fullText, functionCalls, rawModelParts } = streamResult;

    console.log(
      `[TIMING-LOOP] ✅ Stream (${activeModel}) in ${(performance.now() - tStreamStart).toFixed(2)}ms (depth ${depth})`,
    );

    // Stream resolved — paint the final coalesced snapshot now and cancel any
    // queued animation frame, so a late frame can't re-flag this finished turn
    // as streaming after the loop's final-commit logic runs below.
    session.flushSnapshot();

    // ── Commit final text ──
    // IMPORTANT: only commit the LAST text segment (anything after the
    // final committed offset). Earlier segments — text that arrived
    // BEFORE a tool call detection — were already finalised into their
    // own contentBlocks during streaming. If we commit `fullText` here
    // the post-tool block would be overwritten with the entire run
    // (pre-tool + post-tool) and the prose order would collapse.
    const currentStreamBlock = session.getStreamingTextBlock();
    const fullTextSegment = fullText.slice(session.getCommittedTextOffset());
    const cleanFullText = sanitizeFinalText(fullTextSegment);
    if (cleanFullText) {
      if (currentStreamBlock && currentStreamBlock.type === 'text') {
        currentStreamBlock.text = cleanFullText;
      } else {
        deps.contentBlocks.push({ type: 'text', text: cleanFullText });
      }
    } else if (currentStreamBlock) {
      // BUGFIX: Stream created a text block during streaming, but final
      // text is empty. Remove it to prevent rendering an empty bubble.
      const idx = deps.contentBlocks.indexOf(currentStreamBlock);
      if (idx !== -1) deps.contentBlocks.splice(idx, 1);
    }

    // ── Cleanup empty reasoning blocks ──
    const currentReasoningBlock = session.getStreamingReasoningBlock();
    if (
      currentReasoningBlock &&
      currentReasoningBlock.type === 'reasoning' &&
      !currentReasoningBlock.text?.trim()
    ) {
      const idx = deps.contentBlocks.indexOf(currentReasoningBlock);
      if (idx !== -1) deps.contentBlocks.splice(idx, 1);
    } else if (
      currentReasoningBlock &&
      currentReasoningBlock.type === 'reasoning' &&
      !currentReasoningBlock.completedAt
    ) {
      // Reasoning ran all the way to end-of-stream without a text
      // chunk after it — stamp the final completedAt now so the UI
      // shows the correct total duration instead of the last
      // per-chunk timestamp.
      currentReasoningBlock.completedAt = Date.now();
    }

    // ── Clean model parts for history (preserve thoughtSignature) ──
    const cleanedModelParts = (rawModelParts as GeminiPart[]).filter((p) => {
      const hasText = typeof p.text === 'string';
      const isEmptyText = hasText && p.text?.trim() === '';
      const hasOtherKeys = Object.keys(p).some((k) => k !== 'text');
      return !(isEmptyText && !hasOtherKeys);
    });
    const finalModelParts =
      cleanedModelParts.length > 0 ? cleanedModelParts : (rawModelParts as GeminiPart[]);

    if (functionCalls.length > 0) {
      // ── Duplicate tool call detection ──
      const currentFingerprint = fingerprintToolCalls(functionCalls);
      if (currentFingerprint && currentFingerprint === prevToolFingerprint) {
        consecutiveDuplicateCount++;
        console.warn(
          `[agenticLoop] ⚠️ Duplicate tool call detected (${consecutiveDuplicateCount}/${MAX_CONSECUTIVE_DUPLICATES}): ${functionCalls.map((fc) => fc.name).join(', ')}`,
        );

        if (consecutiveDuplicateCount >= MAX_CONSECUTIVE_DUPLICATES) {
          console.error(
            `[agenticLoop] 🚨 LOOP DETECTED: Same tool call(s) repeated ${MAX_CONSECUTIVE_DUPLICATES}x — breaking loop`,
          );
          deps.contentBlocks.push({
            type: 'text',
            text: `I detected a loop — the same tool call(s) (${functionCalls.map((fc) => fc.name).join(', ')}) were repeated ${MAX_CONSECUTIVE_DUPLICATES} times with identical arguments without progress. I'm stopping to avoid wasting resources. Please try rephrasing your request or breaking it into smaller steps.`,
          });
          syncMessage(deps, false);
          break;
        }
      } else {
        consecutiveDuplicateCount = 0;
      }
      prevToolFingerprint = currentFingerprint;

      // ── Dispatch to specialized tool handlers ──
      const askUserCall = functionCalls.find((fc) => fc.name === 'ask_user');
      if (askUserCall) {
        // Clean up any ghost ask_user/agent_wait tool cards that may
        // have slipped through timing races in onToolCallDetected
        // before the exclusion check.
        const virtualToolNames = new Set(['ask_user']);
        for (let i = deps.contentBlocks.length - 1; i >= 0; i--) {
          const block = deps.contentBlocks[i];
          if (block.type !== 'tool_group') continue;
          const toolCalls = (block as { type: 'tool_group'; toolCalls?: AgentToolCall[] }).toolCalls;
          if (!toolCalls || toolCalls.length === 0) continue;
          const filtered = toolCalls.filter((tc: AgentToolCall) => !virtualToolNames.has(tc.name));
          if (filtered.length === 0) {
            deps.contentBlocks.splice(i, 1);
          } else if (filtered.length < toolCalls.length) {
            (block as { type: 'tool_group'; toolCalls: AgentToolCall[] }).toolCalls = filtered;
          }
        }
        handleAskUser(deps, askUserCall, finalModelParts, currentHistory, currentPartsForModel, depth);
        break; // Pause — will resume in submitHumanAnswer
      }

      // ── spawn_subagent: BLOCKING parallel execution ──
      const spawnCalls = functionCalls.filter((fc) => fc.name === 'spawn_subagent');
      const nonSpawnCalls = functionCalls.filter((fc) => fc.name !== 'spawn_subagent');

      if (spawnCalls.length > 0) {
        // ── Clean up ALL spawn_subagent tool cards from EVERY tool_group block ──
        // The onToolCallDetected streaming callback creates tool_group
        // entries with "pending" ToolCallCards. handleSpawnSubagent
        // creates dedicated SubagentCard blocks instead. Without this
        // cleanup, ghost "Spawn Subagent" cards persist.
        const spawnCallIds = new Set(spawnCalls.map((c) => c.id));
        let removedCount = 0;

        // Scan ALL tool_group blocks (not just the streaming one) —
        // spawn_subagent entries can end up in any block due to
        // multi-iteration or timing races.
        for (let i = deps.contentBlocks.length - 1; i >= 0; i--) {
          const block = deps.contentBlocks[i];
          if (block.type !== 'tool_group') continue;
          const toolCalls = (block as { type: 'tool_group'; toolCalls?: AgentToolCall[] }).toolCalls;
          if (!toolCalls || toolCalls.length === 0) continue;

          const filtered = toolCalls.filter(
            (tc: AgentToolCall) => !spawnCallIds.has(tc.id) && tc.name !== 'spawn_subagent',
          );
          const removed = toolCalls.length - filtered.length;
          removedCount += removed;

          if (filtered.length === 0) {
            // Entire group was spawn_subagent calls → remove the block
            deps.contentBlocks.splice(i, 1);
          } else if (removed > 0) {
            (block as { type: 'tool_group'; toolCalls: AgentToolCall[] }).toolCalls = filtered;
          }
        }

        if (removedCount > 0) {
          console.log(
            `[agenticLoop] 🧹 Cleaned ${removedCount} spawn_subagent ToolCallCard(s) from contentBlocks`,
          );
        }

        // CRITICAL: flush the cleanup to React state BEFORE creating
        // SubagentCards. Without this, the stale "Spawn Subagent"
        // ToolCallCard persists in the UI.
        syncMessage(deps, true);

        // Run ALL subagents in parallel, AWAIT completion, get reports back
        console.log(`[agenticLoop] 🐣 spawn_subagent detected: ${spawnCalls.length} call(s)`);
        const spawnResults = await handleSpawnSubagent(
          deps,
          spawnCalls,
          finalModelParts,
          currentHistory,
          currentPartsForModel,
        );
        console.log(`[agenticLoop] ✅ spawn_subagent returned ${spawnResults.length} response part(s)`);

        if (nonSpawnCalls.length > 0) {
          // If there were also regular tool calls in the same turn, execute them too
          const normalResults = await executeNormalTools(
            deps,
            nonSpawnCalls,
            finalModelParts,
            currentHistory,
            currentPartsForModel,
            depth,
          );
          if (!normalResults) return false; // Paused for approval
          currentPartsForModel = [...spawnResults, ...normalResults];
        } else {
          currentPartsForModel = spawnResults;
        }

        continue;
      }

      // ── NORMAL TOOL PHASE: execute MCP tools, then loop for more thinking ──

      const streamingToolCards = session.getStreamingToolCards();
      const streamingToolGroupBlock = session.getStreamingToolGroupBlock();

      const nextParts = await executeNormalTools(
        deps,
        functionCalls,
        finalModelParts,
        currentHistory,
        currentPartsForModel,
        depth,
        streamingToolCards.length > 0 ? streamingToolCards : undefined,
        streamingToolGroupBlock || undefined,
      );

      if (!nextParts) {
        // Paused for tool approval
        return false;
      }
      currentPartsForModel = nextParts;

      deps.setStreamingState((prev) => ({ ...prev, status: 'thinking' }));
      console.log(
        `[TIMING-LOOP] ✅ Iteration ${depth} completed in ${(performance.now() - tIterStart).toFixed(2)}ms`,
      );
    } else {
      // No tools called — check if model actually produced output
      const hasContent = cleanFullText.length > 0;
      const streamReasoning = session.getStreamReasoning();

      if (!hasContent && !emptyOutputRetried) {
        // DeepSeek reasoner sometimes only emits reasoning tokens
        // without producing any content or tool calls. This is a known
        // behavior where the model "thinks" but the output phase gets
        // cut short. Auto-retry ONCE by nudging the model to produce
        // its response.
        emptyOutputRetried = true;
        console.warn(
          `[agenticLoop] ⚠️ Empty output detected (reasoning only, ${streamReasoning.length} reasoning chars). Auto-retrying with nudge...`,
        );

        // Push the model's empty turn + nudge into history
        currentHistory.push({ role: 'user', parts: currentPartsForModel });
        currentHistory.push({
          role: 'model',
          parts: finalModelParts.length > 0 ? finalModelParts : [{ text: '(thinking...)' }],
        });
        currentPartsForModel = [
          {
            text: '[System: Your reasoning was received but no response was produced. Please provide your actual response now — either text content or tool calls. Do NOT just think — you must OUTPUT something.]',
          },
        ];

        deps.setStreamingState((prev) => ({
          ...prev,
          status: 'thinking',
          currentText: '🔄 Retrying...',
        }));
        syncMessage(deps, true);

        console.log(
          `[TIMING-LOOP] ⏳ Iteration ${depth} empty — retrying (${(performance.now() - tIterStart).toFixed(2)}ms)`,
        );
        continue; // Re-enter the loop for one more attempt
      }

      // ── Announce-without-call detector ──
      // Kimi (and similar models) sometimes narrate "let me call X"
      // / "Allons-y" / "Parfait, j'ai trouvé Y" then exhale and end
      // the turn WITHOUT emitting the function call. The user sees
      // intent in prose, but the work never happens. Detect this and
      // retry once with an explicit "emit the call now" nudge.
      if (
        hasContent &&
        !announceWithoutCallRetried &&
        looksLikeAnnouncedToolCall(cleanFullText, deps.tools.current)
      ) {
        announceWithoutCallRetried = true;
        console.warn(
          `[agenticLoop] ⚠️ Announce-without-call detected (${cleanFullText.length} chars of prose, 0 tool calls). Auto-retrying with explicit nudge...`,
        );

        currentHistory.push({ role: 'user', parts: currentPartsForModel });
        currentHistory.push({
          role: 'model',
          parts: finalModelParts.length > 0 ? finalModelParts : [{ text: cleanFullText }],
        });
        currentPartsForModel = [
          {
            text: '[System: You announced a tool call in prose but never emitted the function call. Stop narrating and EMIT THE FUNCTION CALL NOW. No more announcements — just the tool invocation.]',
          },
        ];

        deps.setStreamingState((prev) => ({
          ...prev,
          status: 'thinking',
          currentText: '🔄 Forcing tool call...',
        }));
        syncMessage(deps, true);

        console.log(
          `[TIMING-LOOP] ⏳ Iteration ${depth} announce-without-call — retrying (${(performance.now() - tIterStart).toFixed(2)}ms)`,
        );
        continue;
      }

      isDone = true;
      console.log(
        `[TIMING-LOOP] ✅ Final iteration ${depth} in ${(performance.now() - tIterStart).toFixed(2)}ms (no tools)`,
      );

      // ── Sweep orphan pending cards left over from onToolCallDetected ──
      // The streaming detector creates a "pending" card the moment it
      // sees an open tag. If the close tag never arrives or the parse
      // fails, those cards never get matched in executeNormalTools (we
      // just landed in the no-tools branch). Without this sweep they
      // spin forever — exactly the "loading forever" symptom from the
      // screenshot.
      const now = Date.now();
      let sweptCount = 0;
      for (const block of deps.contentBlocks) {
        if (block.type !== 'tool_group') continue;
        const cards = (block as { type: 'tool_group'; toolCalls: AgentToolCall[] }).toolCalls;
        for (const card of cards) {
          if (card.status === 'pending' || card.status === 'running') {
            card.status = 'error';
            card.result = card.result ?? 'Tool call did not complete — stream ended.';
            card.completedAt = now;
            sweptCount++;
          }
        }
      }
      if (sweptCount > 0) {
        console.warn(
          `[agenticLoop] 🧹 End-of-stream swept ${sweptCount} orphan pending/running tool card(s)`,
        );
        syncMessage(deps, false);
      }
    }
  }

  console.log(`[TIMING-LOOP] 🏁 Loop finished in ${(performance.now() - tLoopStart).toFixed(2)}ms (${depth} iterations)`);
  return !deps.pendingQuestionRef.current;
}

// re-export for callers that want the helper directly
export { executeNormalTools };

// Hint to suppress "ContentBlock unused" — the type IS used implicitly
// through the `block.type === 'tool_group'` narrowing assertions.
export type { ContentBlock };
