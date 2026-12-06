/**
 * AgentMessages — Message list with streaming, tool calls, and smart auto-scroll
 *
 * Renders the full conversation: MessageBubbles for each message,
 * StreamingIndicator during active generation, and WelcomeScreen when empty.
 * Passes user profile data (avatar, name) to each MessageBubble.
 *
 * Smart scroll: auto-scrolls only when user is near the bottom.
 * Shows a "scroll to bottom" FAB when scrolled up.
 */

import { useRef, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import type { AgentMessage, StreamingState } from '../types';
import { MessageBubble } from './MessageBubble';
import { StreamingIndicator } from './StreamingIndicator';
import { WelcomeScreen } from './WelcomeScreen';
import CrystalLoader from '../../../../global/components/ui/CrystalLoader';

interface AgentMessagesProps {
  messages: AgentMessage[];
  streamingState: StreamingState;
  onSuggestionClick: (text: string) => void;
  ownerName?: string;
  /** User's profile avatar URL (from Supabase auth metadata) */
  userAvatarUrl?: string | null;
  /** User's display name (for avatar initials fallback) */
  userName?: string | null;
  /** Whether the agent chat and history are fully loaded and ready */
  isReady?: boolean;
  /** Stop the in-progress stream */
  stop?: () => void;
  /** Submit answer to a pending question */
  submitHumanAnswer?: (toolCallId: string, answer: string) => Promise<void>;
  /** Approve a pending tool call */
  onApproveTool?: (toolCallId: string, args: Record<string, unknown>) => void;
  /** Reject a pending tool call */
  onRejectTool?: (toolCallId: string) => void;
}

/** Pixel threshold — if user is within this distance from bottom, auto-scroll stays active */
const NEAR_BOTTOM_PX = 120;

/**
 * Build a context-aware resume prompt for the interrupted assistant message at
 * `idx`: it tells the agent what it already did so it continues instead of
 * restarting. Shared by the manual Resume button and the auto-resume effect.
 */
function buildResumeText(messages: AgentMessage[], idx: number): string {
  const message = messages[idx];
  let originalPrompt = '';
  for (let i = idx - 1; i >= 0; i--) {
    if (messages[i].role === 'user') { originalPrompt = messages[i].content; break; }
  }
  const allToolCalls = [
    ...(message.toolCalls ?? []),
    ...(message.contentBlocks?.flatMap(b => b.type === 'tool_group' ? b.toolCalls : []) ?? []),
  ];
  const completedTools = allToolCalls.filter(tc => tc.status === 'success' || tc.status === 'error');
  const toolSummary = completedTools.length > 0
    ? completedTools.map(tc => {
        const status = tc.status === 'success' ? 'completed' : 'failed';
        const result = (tc.result || '').substring(0, 300);
        return `  - ${tc.name}: ${status}${result ? ` (${result})` : ''}`;
      }).join('\n')
    : '';
  const questions = message.contentBlocks?.filter(b => b.type === 'question') ?? [];
  const questionSummary = questions
    .filter(q => q.type === 'question' && q.question.answer)
    .map(q => q.type === 'question' ? `  - Q: ${q.question.question} → A: ${q.question.answer}` : '')
    .join('\n');
  return `[SYSTEM RESUME — PREVIOUS TURN WAS INTERRUPTED]
You were working on this user request: "${originalPrompt.substring(0, 500)}"

You already completed these steps:
${toolSummary || '  (no tools were completed before the interruption)'}
${questionSummary ? `\nQuestions you asked and got answers to:\n${questionSummary}` : ''}

Do NOT start over from the beginning. Pick up where you left off and finish the workflow. The tools you already called have their results — use that context to continue efficiently.`;
}

export const AgentMessages = ({
  messages,
  streamingState,
  onSuggestionClick,
  ownerName,
  userAvatarUrl,
  userName,
  isReady = true,
  stop,
  submitHumanAnswer,
  onApproveTool,
  onRejectTool,
}: AgentMessagesProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [isHoveringIframe, setIsHoveringIframe] = useState(false);

  // ── Auto-resume interrupted turns ─────────────────────────────────────────
  // If the chat (re)mounts — e.g. you left the agent section and reopened the
  // dock, all still inside the SPA — and the LAST turn was cut off by that
  // unmount (marked __interrupted, but NOT stopped by you), automatically
  // continue it from where it left off. Reuses the exact `agent:resume-
  // interrupted` bus the manual Resume button fires, so AgentInput re-sends it
  // through the normal pipeline. Fires at most once per message id.
  const autoResumedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!isReady || streamingState.status !== 'idle') return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant') return;
    const meta = last.metadata as { __interrupted?: boolean; __stoppedByUser?: boolean } | undefined;
    if (meta?.__interrupted !== true || meta?.__stoppedByUser) return;
    if (autoResumedRef.current.has(last.id)) return;
    autoResumedRef.current.add(last.id);
    const text = buildResumeText(messages, messages.length - 1);
    // Small delay so AgentInput's resume listener is registered on this mount.
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('agent:resume-interrupted', { detail: { text, messageId: last.id } }));
    }, 500);
    return () => clearTimeout(timer);
  }, [isReady, streamingState.status, messages]);

  // ── Check if user is near the bottom of the scroll container ──
  const checkScrollPosition = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= NEAR_BOTTOM_PX;
    setIsNearBottom(nearBottom);
    setShowScrollBtn(!nearBottom);
  }, []);

  // ── Listen for scroll events on the container ──
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', checkScrollPosition, { passive: true });
    return () => el.removeEventListener('scroll', checkScrollPosition);
  }, [checkScrollPosition]);

  // ── Listen for custom pause events from iframe hovers ──
  useEffect(() => {
    const pause = () => setIsHoveringIframe(true);
    const resume = () => setIsHoveringIframe(false);
    window.addEventListener('agent:pause-scroll', pause);
    window.addEventListener('agent:resume-scroll', resume);
    return () => {
      window.removeEventListener('agent:pause-scroll', pause);
      window.removeEventListener('agent:resume-scroll', resume);
    };
  }, []);

  // ── Listen for "scroll-to-message" custom events from the history browser ──
  useEffect(() => {
    const handler = (e: Event) => {
      const messageId = (e as CustomEvent<string>).detail;
      if (!messageId || !scrollRef.current) return;

      const target = scrollRef.current.querySelector(
        `[data-message-id="${messageId}"]`
      );
      if (!target) return;

      // Scroll it into view
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });

      // Flash highlight
      target.classList.add('ring-2', 'ring-blue-500/40', 'rounded-xl', 'transition-all');
      setTimeout(() => {
        target.classList.remove('ring-2', 'ring-blue-500/40', 'rounded-xl', 'transition-all');
      }, 2000);
    };

    window.addEventListener('agent:scroll-to-message', handler);
    return () => window.removeEventListener('agent:scroll-to-message', handler);
  }, []);

  const isNearBottomRef = useRef(isNearBottom);
  const isHoveringIframeRef = useRef(isHoveringIframe);

  useEffect(() => {
    isNearBottomRef.current = isNearBottom;
  }, [isNearBottom]);

  useEffect(() => {
    isHoveringIframeRef.current = isHoveringIframe;
  }, [isHoveringIframe]);

  // ── Auto-scroll ONLY when content actually GROWS — synchronously, pre-paint ──
  // Subagent status ticks (progress bar, "step: N", "Using tools…") fire 5–8×/s
  // and each produces a NEW `messages` array reference even when no content was
  // added, so this re-runs constantly; the `grew` gate keeps it cheap.
  //
  // Two things make this a useLayoutEffect + scrollTop instead of a useEffect +
  // scrollIntoView, and together they kill the "jump down then snap back" tremor:
  //
  //   1. useLayoutEffect runs BEFORE the browser paints. A plain useEffect runs
  //      AFTER paint, so each streaming tick painted the taller content at the
  //      OLD scroll position for one frame (content visibly lurched / appeared
  //      below the fold) and only then scrolled down — that one-frame gap was
  //      the flicker. Correcting scroll in the same commit as the content makes
  //      the growth invisible.
  //   2. el.scrollTop = el.scrollHeight is scoped to THIS container. The old
  //      bottomRef.scrollIntoView() walked the whole scrollable-ancestor chain
  //      (block:'start' alignment) and could yank parent containers / overshoot,
  //      producing the "snap back up."
  const lastScrollHeightRef = useRef(0);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const grew = el.scrollHeight > lastScrollHeightRef.current + 1;
    lastScrollHeightRef.current = el.scrollHeight;
    if (grew && isNearBottomRef.current && !isHoveringIframeRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, messages, streamingState.currentText, streamingState.status]);

  // ── Scroll to bottom on click — re-enables auto-scroll ──
  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    setIsNearBottom(true);
    setShowScrollBtn(false);
  }, []);

  // Show skeleton if history isn't ready yet to prevent flashing WelcomeScreen
  if (!isReady) {
    return (
      <div className="flex-1 min-h-0 flex flex-col p-6 space-y-6 overflow-hidden">
        {/* Assistant skeleton */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="flex w-full items-start gap-4"
        >
          <div className="w-8 h-8 rounded-full bg-white/[0.03] animate-pulse shrink-0 border border-white/[0.05]" />
          <div className="flex flex-col gap-2 w-full max-w-[85%]">
            <div className="h-4 w-24 bg-white/[0.03] rounded-md animate-pulse" />
            <div className="h-20 w-[90%] bg-white/[0.02] border border-white/[0.05] rounded-2xl rounded-tl-sm animate-pulse" />
          </div>
        </motion.div>

        {/* User skeleton */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          className="flex w-full items-start gap-4 justify-end mt-4"
        >
          <div className="flex flex-col gap-2 w-full max-w-[85%] items-end">
            <div className="h-4 w-16 bg-white/[0.03] rounded-md animate-pulse" />
            <div className="h-14 w-3/4 bg-blue-500/[0.05] border border-blue-500/[0.1] rounded-2xl rounded-tr-sm animate-pulse" />
          </div>
          <div className="w-8 h-8 rounded-full bg-blue-500/10 animate-pulse shrink-0 border border-blue-500/20" />
        </motion.div>

        {/* Assistant skeleton 2 */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          className="flex w-full items-start gap-4 mt-6"
        >
          <div className="w-8 h-8 rounded-full bg-white/[0.03] animate-pulse shrink-0 border border-white/[0.05]" />
          <div className="flex flex-col gap-2 w-full max-w-[85%]">
            <div className="h-4 w-28 bg-white/[0.03] rounded-md animate-pulse" />
            <div className="space-y-2">
              <div className="h-10 w-[95%] bg-white/[0.02] border border-white/[0.05] rounded-xl rounded-tl-sm animate-pulse" />
              <div className="h-24 w-[100%] bg-emerald-500/[0.02] border border-emerald-500/10 rounded-xl animate-pulse" />
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // Show welcome screen when no VISIBLE messages — Director-context user
  // messages are hidden by the render loop below, so a history containing
  // only them must still count as empty (otherwise the pane renders blank).
  const visibleMessages = messages.filter(
    (m) => !(m.role === 'user' && m.metadata?.__directorContext === true),
  );
  if (visibleMessages.length === 0 && streamingState.status === 'idle') {
    return (
      <div className="flex-1 min-h-0 overflow-hidden scrollbar-thin">
        <WelcomeScreen
          onSuggestionClick={onSuggestionClick}
          ownerName={ownerName}
        />
      </div>
    );
  }

  return (
    <div className="relative flex flex-col flex-1 min-h-0">
      {/* Scrollable message container */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto py-4 space-y-3 scrollbar-thin"
      >
        <AnimatePresence initial={false}>
          {messages.map((message, idx) => {
            // Director instructions are internal model context, not chat
            // content. Hide legacy persisted prompt cards as well as new runs.
            if (message.role === 'user' && message.metadata?.__directorContext === true) {
              return null;
            }
            // Skip empty assistant bubbles entirely — the streaming placeholder
            // (StreamingIndicator handles its visual) AND any assistant message
            // that simply has nothing to render yet. This previously fired only
            // while `message.isStreaming` was true; but in the "Analyzing your
            // request…" phase the flag can read false a beat before the first
            // content/block arrives, so the bubble rendered with just its footer
            // chrome — stray Copy MD / Reply buttons + a timestamp floating over
            // an empty bubble (the reported bug). Dropping the isStreaming
            // requirement, and counting media + flat toolCalls as content, hides
            // it cleanly until there's something real to show.
            const hasRealContent = message.content && message.content.trim().length > 0;
            const hasRealBlocks = message.contentBlocks && message.contentBlocks.some(
              (b) => (b.type === 'text' && b.text && b.text.trim().length > 0) ||
                     (b.type === 'reasoning' && b.text && b.text.trim().length > 0) ||
                     b.type === 'tool_group' || b.type === 'question' || b.type === 'wait' ||
                     b.type === 'subagent'
            );
            const hasMedia =
              (message.mediaAttachments?.length ?? 0) > 0 ||
              (message.mediaUrls?.length ?? 0) > 0;
            const hasToolCalls = (message.toolCalls?.length ?? 0) > 0;
            const isEmptyPlaceholder =
              message.role === 'assistant' &&
              !hasRealContent &&
              !hasRealBlocks &&
              !hasMedia &&
              !hasToolCalls;

            if (isEmptyPlaceholder) return null;

            // For a message interrupted by a refresh, build a context-aware
            // resume message that tells the agent what it already did and
            // what needs to continue — instead of re-sending the original
            // prompt which makes the agent start from scratch.
            let resumeText: string | undefined;
            if (message.metadata?.__interrupted === true) {
              resumeText = buildResumeText(messages, idx);
            }

            // ── Footer suppression while the agent is still working ──
            // The footer (Copy MD / Reply / timestamp) keys off the per-message
            // `isStreaming` flag, which the multi-iteration agentic loop toggles
            // false in inter-iteration gaps (e.g. between a tool finishing and
            // the next model turn, or in the subagent handler) even though the
            // turn isn't done. The actively-working message is always the LAST
            // one, so while the agent is busy we force-hide that bubble's footer
            // regardless of its flag — no more Copy/Reply/timestamp appearing
            // under a card that's still "Crafting the response…".
            const isLastMessage = idx === messages.length - 1;
            const agentBusy =
              isLastMessage &&
              streamingState.status !== 'idle' &&
              streamingState.status !== 'error';

            return (
              <MessageBubble
                key={message.id}
                message={message}
                userAvatarUrl={userAvatarUrl}
                userName={userName}
                stop={stop}
                submitHumanAnswer={submitHumanAnswer}
                onApproveTool={onApproveTool}
                onRejectTool={onRejectTool}
                resumeText={resumeText}
                agentBusy={agentBusy}
              />
            );
          })}
        </AnimatePresence>

        {/* Streaming indicator */}
        {streamingState.status !== 'idle' && streamingState.status !== 'error' && (
          <div className="flex gap-2.5 px-4 items-center">
            {/* Removed duplicate avatar - MessageBubble already shows it */}
            <div className="w-7 h-7 flex-shrink-0" /> {/* Spacer to maintain alignment with messages */}
            <StreamingIndicator status={streamingState.status} streamingState={streamingState} />
          </div>
        )}

        {/* Wait / Processing Indicator is now rendered inline within MessageBubble */}

        {/* Invisible anchor for auto-scroll */}
        <div ref={bottomRef} />
      </div>

      {/* ── Scroll-to-bottom FAB ──
           motion.div wrapper uses flexbox centering (immune to Framer
           Motion's inline transform), so the popup stays centered
           regardless of sidebar width changes. */}
      <AnimatePresence>
        {showScrollBtn && (
          <motion.div
            key="scroll-fab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="absolute bottom-3 left-0 right-0 z-10 flex justify-center pointer-events-none"
          >
            <button
              type="button"
              onClick={scrollToBottom}
              className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-800/90 border border-white/10 text-zinc-300 text-xs font-medium shadow-lg hover:bg-zinc-700/90 hover:text-white transition-colors cursor-pointer"
              aria-label="Scroll to bottom"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>New messages</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
