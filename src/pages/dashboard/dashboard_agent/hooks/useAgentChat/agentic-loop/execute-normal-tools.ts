/**
 * executeNormalTools — non-virtual MCP tool execution
 *
 * Runs MCP tool calls via the bridge, manages the lifecycle of tool
 * cards in the UI (pending → running → success/error), reconciles
 * pending streaming cards with parsed function calls, and surfaces
 * approval / setup pauses to the loop.
 *
 * Returns the next `currentPartsForModel` for the loop, or `null`
 * when execution is paused for tool approval / provider OAuth.
 */

import { executeToolCall } from '../../../services/mcp-bridge';
import { hasSetupSignal } from '../../useProviderConnect';
import { generateId } from '../helpers';
import { syncMessage } from '../tool-handlers';
import type { LoopDeps } from '../types';
import type {
  AgentToolCall,
  ContentBlock,
  GeminiMessage,
  GeminiPart,
} from '../../../types';
import { MAX_TOOL_RESULT_CHARS, TOOL_CARD_RESULT_PREVIEW_CHARS } from './constants';
import { fingerprintSingleCall } from './fingerprint';

export async function executeNormalTools(
  deps: LoopDeps,
  functionCalls: Array<{ id?: string; name: string; args: unknown }>,
  finalModelParts: GeminiPart[],
  currentHistory: GeminiMessage[],
  currentPartsForModel: GeminiPart[],
  depth: number,
  pendingCards?: AgentToolCall[],
  pendingGroupBlock?: ContentBlock,
): Promise<GeminiPart[] | null> {
  currentHistory.push({ role: 'user', parts: currentPartsForModel });
  currentHistory.push({ role: 'model', parts: finalModelParts });

  // Reuse pending streaming cards if available, or create new ones
  let toolCards: AgentToolCall[];

  if (pendingCards && pendingCards.length > 0) {
    // Match pending streaming cards to actual function calls by id (set
    // by onToolCallDetected) or by name as a fallback. The OLD logic
    // matched by array index, which broke when:
    //   - the model's open-tag count > closed/parsed function-call count
    //     (e.g. a tool_call leaked into text and never closed properly)
    //   - the streaming detector's name-attribute parse missed one tag
    // In both cases, pending cards with no match used to spin forever.
    // Now: match → upgrade; no match → drop the orphan.
    const consumed = new Set<string>();
    toolCards = functionCalls.map((call, i) => {
      // 1. Prefer exact id match (the streaming detector stamps the same
      //    id Kimi emits, which is also passed back as `call.id`).
      let existing = call.id
        ? pendingCards.find((c) => !consumed.has(c.id) && c.id === call.id)
        : undefined;
      // 2. Fallback: first un-consumed card with the same name.
      if (!existing) {
        existing = pendingCards.find((c) => !consumed.has(c.id) && c.name === call.name);
      }
      // 3. Last resort: positional fallback (preserves old behavior for
      //    the common case where everything lined up).
      if (!existing && i < pendingCards.length) {
        existing = pendingCards.find((c) => !consumed.has(c.id));
      }

      if (existing) {
        consumed.add(existing.id);
        existing.args = (call.args || {}) as Record<string, unknown>;
        existing.status = 'running';
        existing.startedAt = existing.startedAt || Date.now();
        return existing;
      }

      // More function calls than pending cards (edge case)
      return {
        id: generateId(),
        name: call.name,
        args: (call.args || {}) as Record<string, unknown>,
        status: 'running' as const,
        startedAt: Date.now(),
      };
    });

    // ── Drop orphan pending cards that never matched a function call ──
    // Without this, they sit in `pending` state with no execution behind
    // them and the spinner runs until the conversation ends. We finalise
    // them as `error` with a clear message so the UI shows the truth.
    const now = Date.now();
    for (const orphan of pendingCards) {
      if (consumed.has(orphan.id)) continue;
      orphan.status = 'error';
      orphan.result = orphan.result ?? 'Tool call did not parse — no execution attempted.';
      orphan.completedAt = now;
      console.warn(`[agenticLoop] 🧹 Dropped orphan pending card: ${orphan.name} (${orphan.id})`);
    }

    // The group block is already in contentBlocks. Replace its toolCalls
    // with the reconciled set so finalised orphans render alongside the
    // running ones (their `error` status will surface).
    if (pendingGroupBlock && pendingGroupBlock.type === 'tool_group') {
      const orphansFinalised = pendingCards.filter((c) => !consumed.has(c.id));
      (pendingGroupBlock as { type: 'tool_group'; toolCalls: AgentToolCall[] }).toolCalls = [
        ...toolCards,
        ...orphansFinalised,
      ];
    }
    syncMessage(deps, true);
  } else {
    // No pending cards — create fresh ones
    toolCards = functionCalls.map((call) => ({
      id: generateId(),
      name: call.name,
      args: (call.args || {}) as Record<string, unknown>,
      status: 'running' as const,
      startedAt: Date.now(),
    }));

    const toolGroupBlock: ContentBlock = { type: 'tool_group', toolCalls: toolCards };
    deps.contentBlocks.push(toolGroupBlock);
    syncMessage(deps, true);
  }

  deps.setStreamingState((prev) => ({
    ...prev,
    status: 'tool_calling',
    activeToolCalls: toolCards,
    agenticDepth: depth,
  }));

  // Live-update individual tool cards
  const updateToolCard = (toolId: string, patch: Partial<AgentToolCall>) => {
    const card = toolCards.find((tc) => tc.id === toolId);
    if (card) Object.assign(card, patch);
    syncMessage(deps, true);
  };

  const tToolsStart = performance.now();
  console.log(
    `[TIMING-LOOP] 🔧 Executing ${functionCalls.length} tool(s): ${functionCalls.map((fc) => fc.name).join(', ')}`,
  );

  // ── Pre-flight validation: catch hallucinated tool names client-side ──
  // Build a set of known tool names from the loaded declarations to avoid
  // wasting a network round-trip on tools that don't exist.
  const knownToolNames = new Set(deps.tools.current.map((t) => t.name));
  const knownToolNamesLower = new Set(deps.tools.current.map((t) => t.name.toLowerCase()));

  // ── Intra-batch deduplication ──
  // Kimi sometimes emits the same function call N times in a single
  // streaming response when it stalls mid-decision. Without this, we'd
  // fire N identical network requests in parallel and pollute the UI
  // with duplicate cards. Group by (name + args) fingerprint, run ONE
  // request per unique call, share the result across all duplicates.
  const fingerprintToFirstIdx = new Map<string, number>();
  const duplicateMap = new Map<number, number>(); // dupIdx → primaryIdx
  for (let i = 0; i < functionCalls.length; i++) {
    const fp = fingerprintSingleCall(functionCalls[i]);
    if (fingerprintToFirstIdx.has(fp)) {
      duplicateMap.set(i, fingerprintToFirstIdx.get(fp)!);
    } else {
      fingerprintToFirstIdx.set(fp, i);
    }
  }
  if (duplicateMap.size > 0) {
    console.warn(
      `[agenticLoop] 🪞 Intra-batch dedup: ${duplicateMap.size} duplicate call(s) collapsed onto primaries. Names: ${[...duplicateMap.keys()].map(i => functionCalls[i].name).join(', ')}`,
    );
  }

  const results = await Promise.allSettled(
    functionCalls.map(async (fc, i) => {
      const card = toolCards[i];

      // ── Duplicate fast path: reuse the primary's result (set after the
      //    primary finishes). The primary is guaranteed to terminate
      //    because its underlying tool call has its own timeout
      //    (TOOL_CALL_TIMEOUT_MS = 300s in mcp-bridge), but we still
      //    bound our wait independently in case the card never gets a
      //    terminal status (network glitch, parent abort race, etc.).
      const primaryIdx = duplicateMap.get(i);
      if (primaryIdx !== undefined) {
        const primaryCard = toolCards[primaryIdx];
        // Mark the duplicate card so the UI shows what happened.
        updateToolCard(card.id, {
          status: 'running',
          result: `(duplicate of #${primaryIdx + 1} — sharing result)`,
        });

        // Poll until the primary terminates, the user aborts, or the
        // hard timeout trips (slightly longer than the primary's own
        // network timeout so we don't time out before it does).
        const DUPLICATE_WAIT_TIMEOUT_MS = 310_000; // 310s ≈ primary 300s + 10s buffer
        const POLL_INTERVAL_MS = 50;
        const startedAt = Date.now();
        let timedOut = false;

        while (
          primaryCard.status === 'running' ||
          primaryCard.status === 'pending'
        ) {
          if (deps.controller.signal.aborted) {
            break; // unwound by the loop's abort handling
          }
          if (Date.now() - startedAt > DUPLICATE_WAIT_TIMEOUT_MS) {
            timedOut = true;
            break;
          }
          await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
        }

        if (timedOut) {
          const errContent = `Duplicate of #${primaryIdx + 1} timed out after ${Math.round(DUPLICATE_WAIT_TIMEOUT_MS / 1000)}s waiting for the primary to finish.`;
          console.warn(`[agenticLoop] ⏱️ Duplicate wait timeout for ${fc.name} (primary #${primaryIdx})`);
          updateToolCard(card.id, {
            status: 'error',
            result: errContent,
            completedAt: Date.now(),
          });
          return {
            id: card.id,
            name: fc.name,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            result: { success: false, content: errContent, isError: true } as any,
            isPendingAuth: false,
            args: fc.args,
            error: errContent,
            isDuplicate: true,
          };
        }

        // Mirror the primary's final state.
        updateToolCard(card.id, {
          status: primaryCard.status,
          result: primaryCard.result,
          completedAt: primaryCard.completedAt,
        });
        return {
          id: card.id,
          name: fc.name,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          result: { success: primaryCard.status === 'success', content: primaryCard.result ?? '', isError: primaryCard.status === 'error' } as any,
          isPendingAuth: primaryCard.status === 'requires_approval',
          args: fc.args,
          error: null,
          isDuplicate: true,
        };
      }

      // ── Client-side hallucination guard ──
      // If the tool name doesn't match any loaded declaration, return an
      // immediate error with the available tool list instead of hitting
      // the network.
      if (!knownToolNames.has(fc.name) && !knownToolNamesLower.has(fc.name.toLowerCase())) {
        const lowerName = fc.name.toLowerCase();
        const suggestions = deps.tools.current
          .filter((t) => {
            const lowerT = t.name.toLowerCase();
            return lowerT.includes(lowerName) || lowerName.includes(lowerT);
          })
          .map((t) => t.name)
          .slice(0, 5);

        const hint = suggestions.length > 0
          ? ` Did you mean: ${suggestions.join(', ')}?`
          : ' Check available tool declarations and use the exact tool name.';
        const errContent = `Error: Tool '${fc.name}' does not exist.${hint}`;

        console.warn(`[agenticLoop] 🚫 Hallucinated tool name: "${fc.name}" — rejected client-side`);
        updateToolCard(card.id, {
          status: 'error',
          result: errContent.substring(0, TOOL_CARD_RESULT_PREVIEW_CHARS),
          completedAt: Date.now(),
        });
        return {
          id: card.id,
          name: fc.name,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          result: { success: false, content: errContent, isError: true } as any,
          isPendingAuth: false,
          args: fc.args,
          error: null,
        };
      }

      try {
        const typedArgs = (fc.args || {}) as Record<string, unknown>;
        const result = deps.passSignalToToolExec
          ? await executeToolCall(fc.name, typedArgs, deps.profileId, deps.controller.signal, false, deps.pageId || undefined)
          : await executeToolCall(fc.name, typedArgs, deps.profileId, undefined, false, deps.pageId || undefined);
        deps.allToolsUsed.push(fc.name);

        const isPendingAuth = result.status === 'requires_approval';
        updateToolCard(card.id, {
          status: isPendingAuth ? 'requires_approval' : result.success ? 'success' : 'error',
          result: result.content?.substring(0, TOOL_CARD_RESULT_PREVIEW_CHARS),
          ...(isPendingAuth
            ? {
                approvalArgs: (fc.args || {}) as Record<string, unknown>,
                approvalProvider: fc.name,
              }
            : {}),
          completedAt: Date.now(),
        });
        return { id: card.id, name: fc.name, result, isPendingAuth, args: fc.args, error: null };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        updateToolCard(card.id, {
          status: 'error',
          result: errMsg.substring(0, TOOL_CARD_RESULT_PREVIEW_CHARS),
          completedAt: Date.now(),
        });
        return { id: card.id, name: fc.name, result: null, isPendingAuth: false, args: fc.args, error: errMsg };
      }
    }),
  );

  // ── Check for pending tool approvals ──
  // Use flatMap with inline fulfilled-check (same style as the .some() below
  // at line 350 and the .map() at line 378) — avoids a type predicate that
  // references r.value before narrowing.
  const pendingApprovalTools = results.flatMap((r) =>
    r.status === 'fulfilled' && r.value.isPendingAuth ? [r.value.name] : [],
  );
  if (pendingApprovalTools.length > 0) {
    console.warn(`[agenticLoop] 🛡️ Tools requiring approval: ${pendingApprovalTools.join(', ')} — click Approve in the tool cards to proceed`);

    deps.pendingToolApprovalRef.current = {
      assistantId: deps.assistantId,
      contentBlocks: deps.contentBlocks,
      allToolsUsed: deps.allToolsUsed,
      currentHistory,
      depth,
      systemInstruction: deps.systemInstruction,
      rawModelParts: finalModelParts,
      currentPartsForModel,
      controller: deps.controller,
      resultsList: results.map((r) =>
        r.status === 'fulfilled'
          ? r.value
          : { id: '', name: '', result: null, isPendingAuth: false, args: {}, error: String(r.reason) },
      ),
    };

    deps.setStreamingState((prev) => ({ ...prev, status: 'requires_approval' }));
    console.log(`[TIMING-LOOP] ⏸️ Pausing — waiting for approval on: ${pendingApprovalTools.join(', ')}`);
    return null;
  }

  // ── Check for needs_setup signal (provider enabled but not connected) ──
  const hasPendingSetup = results.some(
    (r) => r.status === 'fulfilled' && r.value.result?.content && hasSetupSignal(r.value.result.content),
  );
  if (hasPendingSetup) {
    deps.pendingToolApprovalRef.current = {
      assistantId: deps.assistantId,
      contentBlocks: deps.contentBlocks,
      allToolsUsed: deps.allToolsUsed,
      currentHistory,
      depth,
      systemInstruction: deps.systemInstruction,
      rawModelParts: finalModelParts,
      currentPartsForModel,
      controller: deps.controller,
      resultsList: results.map((r) =>
        r.status === 'fulfilled'
          ? r.value
          : { id: '', name: '', result: null, isPendingAuth: false, args: {}, error: String(r.reason) },
      ),
      isSetupPause: true,
    };

    deps.setStreamingState((prev) => ({ ...prev, status: 'requires_setup' }));
    console.log('[TIMING-LOOP] ⏸️ Pausing — waiting for provider setup (OAuth connection)');
    return null;
  }

  // ── Build tool response parts ──
  const toolResponseParts: GeminiPart[] = results.map((settled, i) => {
    const call = functionCalls[i];
    let rawContent = '';
    let isErr = false;

    if (settled.status === 'fulfilled') {
      if (settled.value.error) {
        rawContent = settled.value.error;
        isErr = true;
      } else {
        rawContent = settled.value.result?.content ?? '';
        isErr = settled.value.result?.isError ?? false;
      }
    } else {
      rawContent = String(settled.reason);
      isErr = true;
    }

    const truncated =
      rawContent.length > MAX_TOOL_RESULT_CHARS
        ? rawContent.slice(0, MAX_TOOL_RESULT_CHARS) +
          `\n[...truncated, ${rawContent.length - MAX_TOOL_RESULT_CHARS} chars omitted]`
        : rawContent;
    return {
      functionResponse: {
        id: call.id,
        name: call.name,
        response: isErr ? { error: truncated } : { result: truncated },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
    };
  });

  console.log(`[TIMING-LOOP] ✅ All tools completed in ${(performance.now() - tToolsStart).toFixed(2)}ms`);

  return toolResponseParts;
}
