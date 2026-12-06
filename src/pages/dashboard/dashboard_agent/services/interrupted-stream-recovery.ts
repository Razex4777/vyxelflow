/**
 * Interrupted-Stream Recovery — Sanitize messages restored after a refresh
 * ========================================================================
 * Problem this solves (the "spinners spin forever" bug):
 *
 *   When the user refreshes / closes the tab while the agent is mid-flight,
 *   the draft persister (draft-persister.ts) has already saved the in-progress
 *   assistant message to localStorage + Supabase — INCLUDING tool calls frozen
 *   in `status: 'running'` and `isStreaming: true`. On the next mount those are
 *   restored verbatim, but the agentic loop that would have completed them is
 *   gone (its JS context died with the old page). Nothing flips the orphaned
 *   tool/subagent cards to a terminal state, so they render a spinner forever
 *   (the 84.7s "Read Page" loaders in the bug report).
 *
 * Fix: a single pure, idempotent reconciler run at load time. It detects any
 * message that was left mid-stream by a now-dead loop and:
 *   - flips non-terminal tool calls (`pending`/`running`/`requires_approval`)
 *     to `error` with an "interrupted" note,
 *   - flips non-terminal subagent runs to `failed` likewise,
 *   - marks unfinished `wait` blocks as completed,
 *   - clears `isStreaming`,
 *   - tags `metadata.__interrupted = true` so the UI can offer a one-click
 *     "Resume" (re-ask) affordance instead of a dead spinner.
 *
 * It is provider-agnostic and owns NO loop state — it only rewrites the shape
 * of already-persisted messages. Safe to call on every load (idempotent: a
 * message with no non-terminal blocks and no `isStreaming` is returned as-is
 * by reference, so React bail-outs still work).
 */

import type { AgentMessage, AgentToolCall, ContentBlock } from '../types';
import type { SubagentRun } from '../types/subagent';

/** Human-readable note stamped onto tools/subagents killed by a refresh. */
const INTERRUPT_NOTE = 'Interrupted — the page was refreshed before this finished.';

/** Tool-call statuses that mean "still in flight" (no terminal result yet). */
const NON_TERMINAL_TOOL = new Set<AgentToolCall['status']>([
  'pending',
  'running',
  'requires_approval',
]);

/**
 * A message is deliberately paused (not crashed) if:
 * - It has non-terminal tool calls, BUT
 * - ALL of them are `requires_approval` (intentional human-in-the-loop pause)
 * - AND the message is NOT flagged as isStreaming (the loop returned normally)
 *
 * These messages should NOT be marked as __interrupted — the approval UI
 * (Approve/Reject buttons) is still functional and the loop can resume.
 */
function isDeliberatelyPaused(msg: AgentMessage): boolean {
  if (msg.isStreaming) return false; // Still actively streaming = not paused
  const allToolCalls = [
    ...(msg.toolCalls ?? []),
    ...(msg.contentBlocks?.flatMap(b => b.type === 'tool_group' ? b.toolCalls : []) ?? []),
  ];
  if (allToolCalls.length === 0) return false;
  const nonTerminal = allToolCalls.filter(tc => NON_TERMINAL_TOOL.has(tc.status));
  // If ALL non-terminal tools are requires_approval (no pending/running), it's deliberate
  return nonTerminal.length > 0 && nonTerminal.every(tc => tc.status === 'requires_approval');
}

/** Subagent statuses that mean "still in flight". */
const NON_TERMINAL_SUBAGENT = new Set<SubagentRun['status']>([
  'pending',
  'running',
  'requires_approval',
]);

/** True if this tool call was abandoned by a dead loop. */
function isOrphanedTool(tc: AgentToolCall): boolean {
  return NON_TERMINAL_TOOL.has(tc.status);
}

/** True if this subagent run was abandoned by a dead loop. */
function isOrphanedSubagent(run: SubagentRun): boolean {
  return NON_TERMINAL_SUBAGENT.has(run.status);
}

/**
 * Does this message look like it was caught mid-stream by a refresh?
 * Either it's flagged streaming, or it carries a still-in-flight block.
 */
function looksInterrupted(msg: AgentMessage): boolean {
  // Deliberately paused for approval — NOT interrupted
  if (isDeliberatelyPaused(msg)) return false;
  if (msg.isStreaming) return true;
  if (msg.toolCalls?.some(isOrphanedTool)) return true;
  return (
    msg.contentBlocks?.some((b) => {
      if (b.type === 'tool_group') return b.toolCalls.some(isOrphanedTool);
      if (b.type === 'subagent') return isOrphanedSubagent(b.subagent);
      if (b.type === 'wait') return b.completed !== true;
      return false;
    }) ?? false
  );
}

/** Settle one orphaned tool call into an `error` terminal state. */
function settleTool(tc: AgentToolCall): AgentToolCall {
  if (!isOrphanedTool(tc)) return tc;
  return {
    ...tc,
    status: 'error',
    result: tc.result || INTERRUPT_NOTE,
    completedAt: tc.completedAt ?? Date.now(),
  };
}

/** Settle one orphaned subagent run into a `failed` terminal state. */
function settleSubagent(run: SubagentRun): SubagentRun {
  if (!isOrphanedSubagent(run)) return run;
  return {
    ...run,
    status: 'failed',
    report: run.report || INTERRUPT_NOTE,
    completed_at: run.completed_at ?? Date.now(),
    // Drop any "waiting for approval" pointer — there's no live loop to resume it.
    pendingApproval: undefined,
  };
}

/** Settle every orphaned block inside a message's contentBlocks. */
function settleBlocks(blocks: ContentBlock[]): ContentBlock[] {
  return blocks.map((b) => {
    switch (b.type) {
      case 'tool_group':
        return { ...b, toolCalls: b.toolCalls.map(settleTool) };
      case 'subagent':
        return { ...b, subagent: settleSubagent(b.subagent) };
      case 'wait':
        return b.completed === true ? b : { ...b, completed: true };
      default:
        return b;
    }
  });
}

/**
 * Reconcile a single message. Returns the SAME reference when nothing needs
 * fixing (so React/`setMessages` can bail out), or a new sanitized object.
 */
export function reconcileInterruptedMessage(msg: AgentMessage): AgentMessage {
  if (msg.role !== 'assistant' || !looksInterrupted(msg)) return msg;

  const next: AgentMessage = {
    ...msg,
    isStreaming: false,
    toolCalls: msg.toolCalls?.map(settleTool),
    contentBlocks: msg.contentBlocks ? settleBlocks(msg.contentBlocks) : msg.contentBlocks,
    metadata: { ...(msg.metadata ?? {}), __interrupted: true },
  };
  return next;
}

/**
 * Reconcile a whole message list. Returns the SAME array reference when no
 * message changed, so callers can cheaply skip a state update.
 */
export function reconcileInterruptedMessages(messages: AgentMessage[]): AgentMessage[] {
  let changed = false;
  const out = messages.map((m) => {
    const fixed = reconcileInterruptedMessage(m);
    if (fixed !== m) changed = true;
    return fixed;
  });
  return changed ? out : messages;
}

/** True if a message was flagged interrupted by the reconciler. */
export function isInterrupted(msg: AgentMessage): boolean {
  return msg.metadata?.__interrupted === true;
}
