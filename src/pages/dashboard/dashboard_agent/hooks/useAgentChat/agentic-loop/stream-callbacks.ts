/**
 * Stream callback builder
 *
 * The agentic loop subscribes to three streaming events: text chunks,
 * reasoning chunks, and tool-call detections. The callbacks need to:
 *
 *  1. Sanitize incoming tokens before render (stripping leaked tool
 *     syntax that the worker / model occasionally emits).
 *  2. Maintain segment offsets so a tool call that lands mid-stream
 *     splits the message into ordered blocks (text → tools → text).
 *     Without this, late text chunks mutate the block ABOVE the tools
 *     and the user perceives "parallel" streaming.
 *  3. Push live snapshots into React state, the streaming UI status,
 *     and the crash-safe draft persister.
 *
 * Returning a `StreamSession` object lets the loop access the running
 * accumulators (text + reasoning), the active blocks, and the segment
 * offsets after the stream completes for final-commit logic.
 */

import { syncMessage } from '../tool-handlers';
import type { LoopDeps } from '../types';
import type { ContentBlock, AgentToolCall } from '../../../types';
import { sanitizeReasoning, sanitizeStreamingText } from './text-sanitizers';

export interface StreamSession {
  /** Accumulated raw text from the stream (pre-sanitization). */
  getStreamText: () => string;
  /** Accumulated raw reasoning from the stream (pre-sanitization). */
  getStreamReasoning: () => string;
  /** Pointer to the active text block being mutated (null after a seal). */
  getStreamingTextBlock: () => ContentBlock | null;
  /** Pointer to the active reasoning block (null after a seal). */
  getStreamingReasoningBlock: () => ContentBlock | null;
  /** Pointer to the active tool group block (null until first tool call). */
  getStreamingToolGroupBlock: () => ContentBlock | null;
  /** Tool cards detected during the stream (matched by id later). */
  getStreamingToolCards: () => AgentToolCall[];
  /** Byte offset in `streamText` after the last tool-detection seal. */
  getCommittedTextOffset: () => number;
  /** Cancel any queued animation-frame snapshot and paint the latest state
   *  synchronously. The loop calls this once the stream resolves so a late
   *  frame can't re-flag the finished message as streaming. */
  flushSnapshot: () => void;
  /** Callbacks object to pass straight into `generateStream`. */
  callbacks: {
    onChunk: (chunk: string, type?: 'text' | 'reasoning') => void;
    onToolCallDetected: (tc: { id: string; name: string }) => void;
    onError: (err: Error) => void;
  };
}

interface CreateStreamSessionOptions {
  deps: LoopDeps;
  depth: number;
}

/**
 * Build the stream callback set for a single iteration of the loop.
 *
 * The returned `StreamSession` exposes the live accumulators / blocks
 * by reference so the loop can run finalization logic after the stream
 * resolves (committing the last text segment, sweeping orphan reasoning
 * blocks, etc.).
 */
export function createStreamSession(
  options: CreateStreamSessionOptions,
): StreamSession {
  const { deps, depth } = options;

  // ── Running accumulators ──
  let streamText = '';
  let streamReasoning = '';
  let streamingTextBlock: ContentBlock | null = null;
  let streamingReasoningBlock: ContentBlock | null = null;
  // Track which channel produced the most recent chunk so the
  // streaming-status indicator can show "Thinking…" vs "Crafting…"
  // accurately. Without this, reasoning chunks were rendered under
  // status 'streaming' which is meant for prose only.
  let lastChunkType: 'text' | 'reasoning' = 'text';

  // Tool calls detected during streaming (for instant "pending" cards)
  const streamingToolCards: AgentToolCall[] = [];
  let streamingToolGroupBlock: ContentBlock | null = null;

  // ── Segment boundaries — tools split the stream into ordered chunks ──
  // When a tool call is detected mid-stream, we lock the current text /
  // reasoning block and start a fresh one AFTER the tool group. Without
  // this, late-arriving text chunks mutate the block ABOVE the tools
  // and prose appears to "stream in parallel" with running tool cards.
  //
  // committedTextOffset / committedReasoningOffset are byte boundaries
  // in the running accumulators. Anything before the boundary belongs
  // to a finalised earlier block; anything after belongs to the
  // currently-streaming block.
  let committedTextOffset = 0;
  let committedReasoningOffset = 0;

  function handleReasoningChunk(cleanChunk: string): void {
    streamReasoning += cleanChunk;

    // Slice from committedReasoningOffset so any reasoning that arrives
    // after a tool group goes into a fresh block AFTER it, not into
    // the block above the tools.
    const reasoningSegment = streamReasoning.slice(committedReasoningOffset);
    const renderedReasoning = sanitizeReasoning(reasoningSegment);

    if (streamingReasoningBlock && streamingReasoningBlock.type === 'reasoning') {
      streamingReasoningBlock.text = renderedReasoning;
      // Live metrics — increment every chunk and stamp completedAt
      // tentatively; the finalization pass resets it to the true end
      // when the reasoning channel actually closes.
      streamingReasoningBlock.chunkCount = (streamingReasoningBlock.chunkCount ?? 0) + 1;
      streamingReasoningBlock.completedAt = Date.now();
    } else {
      const newBlock: ContentBlock = {
        type: 'reasoning',
        text: renderedReasoning,
        startedAt: Date.now(),
        completedAt: Date.now(),
        chunkCount: 1,
      };
      deps.contentBlocks.push(newBlock);
      streamingReasoningBlock = newBlock;
    }
  }

  function handleTextChunk(cleanChunk: string): void {
    // First non-reasoning chunk after a reasoning run = reasoning is
    // done. Freeze its completedAt so the UI can render the total
    // thinking time even though the message keeps streaming.
    if (streamingReasoningBlock && streamingReasoningBlock.type === 'reasoning') {
      streamingReasoningBlock.completedAt = Date.now();
    }
    streamText += cleanChunk;

    // Slice from committedTextOffset so any text that arrives after a
    // tool group lands in a fresh block AFTER the tools, not mutating
    // the block above. Without this slice, late text chunks visually
    // appear to stream "in parallel" with running tool cards because
    // they keep growing the block ABOVE.
    const textSegment = streamText.slice(committedTextOffset);
    const renderedText = sanitizeStreamingText(textSegment);

    if (streamingTextBlock && streamingTextBlock.type === 'text') {
      streamingTextBlock.text = renderedText;
    } else {
      const newBlock: ContentBlock = { type: 'text', text: renderedText };
      deps.contentBlocks.push(newBlock);
      streamingTextBlock = newBlock;
    }
  }

  function pushSnapshot(): void {
    const flatContent = deps.contentBlocks
      .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
      .map((b) => b.text)
      .join('\n\n');

    deps.setStreamingState((prev) => ({
      ...prev,
      // 'thinking' while reasoning chunks flow, 'streaming' while
      // visible text flows. Without this branch the indicator stayed
      // on 'streaming' even when the model was still in its reasoning
      // channel, which made the UI claim "Crafting the response…"
      // for content the user wasn't yet seeing.
      status: lastChunkType === 'reasoning' ? 'thinking' : 'streaming',
      currentText: flatContent,
      agenticDepth: depth,
    }));

    deps.setMessages((prev) =>
      prev.map((m) =>
        m.id === deps.assistantId
          ? {
              ...m,
              content: flatContent,
              contentBlocks: [...deps.contentBlocks],
              isStreaming: true,
            }
          : m,
      ),
    );

    // ── Mid-stream crash safety ──
    // Mirror the running text + reasoning to localStorage + Supabase
    // so a refresh / tab close / network drop preserves what's been
    // generated so far. The draft persister handles its own debouncing.
    if (deps.draftUpdate) {
      deps.draftUpdate({
        id: deps.assistantId,
        role: 'assistant',
        content: flatContent,
        contentBlocks: [...deps.contentBlocks],
        isStreaming: true,
        toolsUsed: deps.allToolsUsed.length > 0 ? deps.allToolsUsed : undefined,
        createdAt: new Date().toISOString(),
      });
    }
  }

  // ── rAF-coalesced snapshots ──
  // pushSnapshot() does two full-tree setState calls + clones contentBlocks +
  // re-joins all text. Firing it on EVERY token (onChunk) produced dozens of
  // full message-list re-renders per second during streaming — the main engine
  // behind streaming jank and a heavy amplifier of the scroll wobble. The block
  // refs are mutated synchronously in handleTextChunk/handleReasoningChunk
  // either way, so coalescing the *paint* to at most one per animation frame
  // loses no text — we just render once per frame instead of once per token.
  let rafId: number | null = null;
  const hasRaf = typeof requestAnimationFrame === 'function';

  function scheduleSnapshot(): void {
    if (!hasRaf) {
      pushSnapshot(); // non-DOM / SSR fallback — paint immediately
      return;
    }
    if (rafId !== null) return; // a frame is already queued — fold into it
    rafId = requestAnimationFrame(() => {
      rafId = null;
      pushSnapshot();
    });
  }

  function flushSnapshot(): void {
    if (rafId !== null && hasRaf) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    pushSnapshot();
  }

  return {
    flushSnapshot,
    getStreamText: () => streamText,
    getStreamReasoning: () => streamReasoning,
    getStreamingTextBlock: () => streamingTextBlock,
    getStreamingReasoningBlock: () => streamingReasoningBlock,
    getStreamingToolGroupBlock: () => streamingToolGroupBlock,
    getStreamingToolCards: () => streamingToolCards,
    getCommittedTextOffset: () => committedTextOffset,

    callbacks: {
      onChunk: (chunk, chunkType = 'text') => {
        const cleanChunk = chunk
          .replace(/\[🔊 VOICE\]/gi, '')
          .replace(/\[VOICE\]/gi, '');
        lastChunkType = chunkType;
        if (chunkType === 'reasoning') {
          handleReasoningChunk(cleanChunk);
        } else {
          handleTextChunk(cleanChunk);
        }
        scheduleSnapshot();
      },

      onToolCallDetected: (tc) => {
        // Virtual tools get their own dedicated UI blocks (question,
        // wait, subagent). Skip creating a ToolCallCard here to
        // prevent ghost cards.
        if (tc.name === 'spawn_subagent' || tc.name === 'ask_user') return;

        // ── Seal the active text + reasoning blocks ──
        // Anything streamed before this tool detection belongs to the
        // block ABOVE the tool group. Anything after must land in a
        // fresh block BELOW it.
        if (streamingTextBlock) {
          committedTextOffset = streamText.length;
          streamingTextBlock = null;
        }
        if (streamingReasoningBlock && streamingReasoningBlock.type === 'reasoning') {
          // Lock its completedAt so the duration freezes at this moment.
          streamingReasoningBlock.completedAt = Date.now();
          committedReasoningOffset = streamReasoning.length;
          streamingReasoningBlock = null;
        }

        // Immediately create a "pending" tool card in the UI
        const pendingCard: AgentToolCall = {
          id: tc.id,
          name: tc.name,
          args: {},
          status: 'pending',
          startedAt: Date.now(),
        };
        streamingToolCards.push(pendingCard);

        if (!streamingToolGroupBlock) {
          streamingToolGroupBlock = {
            type: 'tool_group',
            toolCalls: streamingToolCards,
          };
          deps.contentBlocks.push(streamingToolGroupBlock);
        } else {
          // Update in-place so the ref stays valid
          (streamingToolGroupBlock as { type: 'tool_group'; toolCalls: AgentToolCall[] }).toolCalls = streamingToolCards;
        }

        deps.setStreamingState((prev) => ({
          ...prev,
          status: 'tool_calling',
          activeToolCalls: [...streamingToolCards],
          agenticDepth: depth,
        }));

        syncMessage(deps, true);
      },

      onError: (err) => console.error('[agenticLoop] Stream chunk error:', err),
    },
  };
}
