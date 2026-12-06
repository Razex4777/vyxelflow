/**
 * ContentBlocksRenderer — Interleaved block renderer with Codex-style folding.
 *
 * Owns the assistant message's block rendering (extracted from MessageBubble)
 * and the WORK-FOLDING partition:
 *
 *   ┌ WorkSession strip ("Working… / Worked for 5m 58s") ─ folded blocks:
 *   │   reasoning, tool groups, subagent workers, waits, and any
 *   │   INTERMEDIATE narration text — the full timeline, expandable.
 *   ├ Popped interactive blocks — unanswered questions & tool approvals
 *   │   stay OUTSIDE the fold so they're impossible to miss; once
 *   │   answered they're absorbed back into the timeline.
 *   └ Tail — the trailing text run (the final report) renders flat in
 *       the chat, streaming live as it's written.
 *
 * Partition rule: walk from the end collecting text / question blocks —
 * that's the visible tail. Everything before it folds. While the turn is
 * LIVE the tail stays empty: a streaming text block is ambiguous (it may
 * be narration about the next tool call, not the final report), and
 * promoting it out of the fold only to yank it back in when a tool call
 * lands reads as glitching. So live turns fold ALL text inside the strip
 * and the trailing run pops out as the final report on completion.
 * Messages with no work blocks (plain answers) render flat, untouched.
 */

import { useMemo, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import type { AgentMessage, ContentBlock } from '../../types';
import type { SubagentRun } from '../../types/subagent';
import { TextBlock } from './TextBlock';
import { ReasoningBlock } from './ReasoningBlock';
import { ToolGroup } from './ToolGroup';
import { InteractiveQuestionCard } from '../InteractiveQuestionCard';
import { WaitIndicator } from '../WaitIndicator';
import { SubagentCard } from '../SubagentCard';
import { WorkSession } from './WorkSession';

// ═══════════════════════════════════════════════════════════════
// PARTITION HELPERS
// ═══════════════════════════════════════════════════════════════

/** Block types that represent WORK (foldable activity, never final output) */
function isWorkBlock(block: ContentBlock): boolean {
  return (
    block.type === 'reasoning' ||
    block.type === 'tool_group' ||
    block.type === 'subagent' ||
    block.type === 'wait'
  );
}

/** Question still waiting on the user — must stay visible outside the fold */
function isPendingQuestion(block: ContentBlock): boolean {
  return block.type === 'question' && !block.question.answer;
}

/** Tool group containing a call awaiting user approval — must stay visible */
function isPendingApproval(block: ContentBlock): boolean {
  return (
    block.type === 'tool_group' &&
    block.toolCalls.some((tc) => tc.status === 'requires_approval')
  );
}

interface BlockPartition {
  /** Indices folded inside the WorkSession (chronological) */
  folded: number[];
  /** Indices popped out below the strip (pending questions / approvals) */
  popped: number[];
  /** Indices of the trailing visible run (final report text + trailing questions) */
  tail: number[];
  /** False → no work happened, render everything flat with no strip */
  foldActive: boolean;
}

function partitionBlocks(blocks: ContentBlock[], isLive: boolean): BlockPartition {
  // Tail = trailing run of text/question blocks (the final report zone).
  // While live the tail stays EMPTY — mid-turn narration must not flash
  // outside the strip and fold back in when the next tool call arrives.
  let tailStart = blocks.length;
  if (!isLive) {
    while (tailStart > 0) {
      const b = blocks[tailStart - 1];
      if (b.type === 'text' || b.type === 'question') tailStart--;
      else break;
    }
  }

  const head = blocks.slice(0, tailStart);
  if (!head.some(isWorkBlock)) {
    return { folded: [], popped: [], tail: [], foldActive: false };
  }

  const folded: number[] = [];
  const popped: number[] = [];
  for (let i = 0; i < tailStart; i++) {
    const b = blocks[i];
    if (isPendingQuestion(b) || isPendingApproval(b)) popped.push(i);
    else folded.push(i);
  }
  const tail: number[] = [];
  for (let i = tailStart; i < blocks.length; i++) tail.push(i);

  return { folded, popped, tail, foldActive: true };
}

// ═══════════════════════════════════════════════════════════════
// WORK STATS (strip header data)
// ═══════════════════════════════════════════════════════════════

interface WorkStats {
  workerCount: number;
  toolCount: number;
  activityLabel: string;
  /** Best-effort completed duration when responseDurationMs is missing */
  fallbackEndAt: number;
}

function computeWorkStats(blocks: ContentBlock[], isLive: boolean): WorkStats {
  let workerCount = 0;
  let toolCount = 0;
  let fallbackEndAt = 0;

  for (const b of blocks) {
    if (b.type === 'subagent') {
      workerCount++;
      toolCount += b.subagent.tools_used || 0;
      if (b.subagent.completed_at) fallbackEndAt = Math.max(fallbackEndAt, b.subagent.completed_at);
    } else if (b.type === 'tool_group') {
      toolCount += b.toolCalls.length;
      for (const tc of b.toolCalls) {
        if (tc.completedAt) fallbackEndAt = Math.max(fallbackEndAt, tc.completedAt);
      }
    } else if (b.type === 'reasoning' && b.completedAt) {
      fallbackEndAt = Math.max(fallbackEndAt, b.completedAt);
    }
  }

  // Current activity — scan from the END for the first still-active thing.
  let activityLabel = 'Working on it…';
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (isLive && b.type === 'text' && b.text?.trim()) {
      // Trailing text while live = the model is narrating/writing right now.
      activityLabel = 'Writing…';
      break;
    }
    if (b.type === 'subagent' && (b.subagent.status === 'running' || b.subagent.status === 'pending')) {
      activityLabel = `Running ${b.subagent.name}…`;
      break;
    }
    if (b.type === 'tool_group') {
      const active = b.toolCalls.find((tc) => tc.status === 'running' || tc.status === 'pending');
      if (active) {
        activityLabel = `${active.name.replace(/_/g, ' ')}…`;
        break;
      }
    }
    if (b.type === 'wait' && !b.completed) {
      activityLabel = 'Waiting…';
      break;
    }
    if (b.type === 'reasoning' && !b.completedAt) {
      activityLabel = 'Thinking…';
      break;
    }
  }

  return { workerCount, toolCount, activityLabel, fallbackEndAt };
}

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

interface ContentBlocksRendererProps {
  message: AgentMessage;
  blocks: ContentBlock[];
  blockKeys: string[];
  isStreaming: boolean;
  /** True while this is the last message AND the agent is still busy this turn */
  agentBusy: boolean;
  submitHumanAnswer?: (toolCallId: string, answer: string) => Promise<void>;
  onApproveTool?: (toolCallId: string, args: Record<string, unknown>) => void;
  onRejectTool?: (toolCallId: string) => void;
}

export const ContentBlocksRenderer = ({
  message,
  blocks,
  blockKeys,
  isStreaming,
  agentBusy,
  submitHumanAnswer,
  onApproveTool,
  onRejectTool,
}: ContentBlocksRendererProps) => {
  const isLive = isStreaming || agentBusy;

  const { folded, popped, tail, foldActive } = useMemo(
    () => partitionBlocks(blocks, isLive),
    [blocks, isLive]
  );

  const stats = useMemo(() => computeWorkStats(blocks, isLive), [blocks, isLive]);

  // ── Turn timing ──
  const startedAt = useMemo(() => new Date(message.createdAt).getTime(), [message.createdAt]);
  const durationMs =
    message.responseDurationMs && message.responseDurationMs > 0
      ? message.responseDurationMs
      : stats.fallbackEndAt > startedAt
        ? stats.fallbackEndAt - startedAt
        : null;

  // ── Single block renderer (identical visuals to the pre-fold layout) ──
  const renderBlock = (block: ContentBlock, i: number): ReactNode => {
    const isLastBlock = i === blocks.length - 1;
    if (block.type === 'text' && block.text?.trim()) {
      return (
        <TextBlock
          key={blockKeys[i]}
          text={block.text}
          isStreaming={isStreaming}
          isLast={isLastBlock}
        />
      );
    }
    if (block.type === 'reasoning' && block.text) {
      // "Live" detection — Kimi flips between reasoning and text channels
      // mid-stream, so a reasoning block can become "not last" then keep
      // receiving chunks. Use its own completedAt recency instead.
      const RECENT_MS = 1200;
      const isReasoningLive =
        isStreaming &&
        typeof block.completedAt === 'number' &&
        Date.now() - block.completedAt < RECENT_MS;
      return (
        <ReasoningBlock
          key={blockKeys[i]}
          text={block.text}
          isStreaming={isReasoningLive || (isStreaming && isLastBlock)}
          startedAt={block.startedAt}
          completedAt={block.completedAt}
          chunkCount={block.chunkCount}
        />
      );
    }
    if (block.type === 'tool_group') {
      return (
        <motion.div
          key={blockKeys[i]}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          <ToolGroup
            toolCalls={block}
            onApproveTool={onApproveTool}
            onRejectTool={onRejectTool}
          />
        </motion.div>
      );
    }
    if (block.type === 'question') {
      return (
        <motion.div
          key={blockKeys[i]}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          <InteractiveQuestionCard
            question={block.question}
            onAnswer={submitHumanAnswer || (() => { })}
            disabled={false}
          />
        </motion.div>
      );
    }
    if (block.type === 'wait') {
      return (
        <motion.div
          key={blockKeys[i]}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          <WaitIndicator
            delaySeconds={block.delaySeconds}
            reason={block.reason}
            startedAt={block.startedAt}
            completed={block.completed}
          />
        </motion.div>
      );
    }
    if (block.type === 'subagent') {
      return (
        <motion.div
          key={blockKeys[i]}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          <SubagentCard
            subagent={block.subagent}
            onClick={(sa: SubagentRun) => {
              window.dispatchEvent(
                new CustomEvent('agent:view-subagent', { detail: sa })
              );
            }}
          />
        </motion.div>
      );
    }
    return null;
  };

  // ── Flat layout — no work happened this turn ──
  if (!foldActive) {
    return (
      <div className="space-y-2 w-full">
        <AnimatePresence initial={false} mode="sync">
          {blocks.map((block, i) => renderBlock(block, i))}
        </AnimatePresence>
      </div>
    );
  }

  // ── Folded layout: strip → popped interactive → final report tail ──
  return (
    <div className="space-y-2 w-full">
      <WorkSession
        isLive={isLive}
        startedAt={startedAt}
        durationMs={durationMs}
        workerCount={stats.workerCount}
        toolCount={stats.toolCount}
        activityLabel={stats.activityLabel}
      >
        <AnimatePresence initial={false} mode="sync">
          {folded.map((i) => renderBlock(blocks[i], i))}
        </AnimatePresence>
      </WorkSession>

      <AnimatePresence initial={false} mode="sync">
        {popped.map((i) => renderBlock(blocks[i], i))}
        {tail.map((i) => renderBlock(blocks[i], i))}
      </AnimatePresence>
    </div>
  );
};
