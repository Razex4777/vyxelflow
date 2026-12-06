import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../../../utils/cn';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { markdownComponents } from './markdown-components';
import { isRTLText } from '../../../../../utils/rtl';

interface ReasoningBlockProps {
  text: string;
  isStreaming?: boolean;
  /** ms timestamp of the first reasoning chunk — used for the live duration counter. */
  startedAt?: number;
  /** ms timestamp when reasoning finished — frozen total once set. */
  completedAt?: number;
  /** Number of reasoning deltas received from the provider. */
  chunkCount?: number;
}

/**
 * Format a millisecond duration into a compact human label.
 *   930  → "0.9s"
 *   12 700 → "12.7s"
 *   75 400 → "1m 15s"
 */
function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0s';
  if (ms < 1_000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const mins = Math.floor(ms / 60_000);
  const secs = Math.round((ms % 60_000) / 1000);
  return `${mins}m ${secs}s`;
}

/**
 * Live ticker — re-renders ~10×/s while reasoning is streaming so the
 * duration counter advances in real time. We avoid Date.now() math in
 * the parent render path by isolating the heartbeat to this hook.
 */
function useLiveDuration(startedAt: number | undefined, isLive: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isLive || !startedAt) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [isLive, startedAt]);
  return startedAt ? Math.max(0, now - startedAt) : 0;
}

export function ReasoningBlock({
  text,
  isStreaming,
  startedAt,
  completedAt,
  chunkCount,
}: ReasoningBlockProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const contentRTL = isRTLText(text);
  // Track if user manually toggled — if so, don't auto-collapse.
  const userInteractedRef = useRef(false);
  const wasStreamingRef = useRef(false);

  // ── Auto-expand when streaming starts, auto-collapse when it ends ──
  useEffect(() => {
    if (isStreaming) {
      setIsExpanded(true);
      userInteractedRef.current = false;
      wasStreamingRef.current = true;
    } else if (wasStreamingRef.current) {
      wasStreamingRef.current = false;
      if (!userInteractedRef.current) {
        const timer = setTimeout(() => setIsExpanded(false), 600);
        return () => clearTimeout(timer);
      }
    }
  }, [isStreaming]);

  const handleToggle = () => {
    userInteractedRef.current = true;
    setIsExpanded(prev => !prev);
  };

  // Duration: live tick while streaming, frozen value once done.
  const liveDuration = useLiveDuration(startedAt, !!isStreaming);
  const finalDuration =
    startedAt && completedAt ? Math.max(0, completedAt - startedAt) : null;
  const displayedMs = isStreaming ? liveDuration : finalDuration;
  const showMetrics = !!startedAt && (isStreaming || finalDuration !== null);

  return (
    <div className="my-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] overflow-hidden flex flex-col">
      <button
        onClick={handleToggle}
        className={cn(
          'flex items-center gap-2 px-3.5 py-2 text-xs font-medium transition-colors',
          isStreaming
            ? 'text-violet-400 bg-violet-500/[0.04]'
            : 'text-zinc-400 hover:text-zinc-300 bg-white/[0.01] hover:bg-white/[0.03]',
          contentRTL && 'flex-row-reverse',
        )}
        dir={contentRTL ? 'rtl' : undefined}
      >
        {isStreaming ? (
          <div className="relative flex items-center justify-center w-3.5 h-3.5">
            <div className="absolute w-3.5 h-3.5 rounded-full border-[1.5px] border-violet-400/20 border-t-violet-400 animate-spin" />
            <div className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
          </div>
        ) : (
          <svg
            className={cn(
              'w-3.5 h-3.5 transition-transform duration-200',
              isExpanded && 'rotate-90',
              contentRTL && !isExpanded && '-rotate-90',
              contentRTL && isExpanded && 'rotate-90',
            )}
            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        )}

        <span className={cn(contentRTL && 'font-arabic')}>
          {isStreaming ? 'Thinking…' : 'Reasoning Process'}
        </span>

        {/* Inline metrics — duration + chunk count.
            We use tabular-nums so digits don't jitter while ticking. */}
        {showMetrics && (
          <span
            className={cn(
              'ml-auto flex items-center gap-1.5 text-[11px] font-normal tabular-nums',
              isStreaming ? 'text-violet-400/70' : 'text-zinc-500',
              contentRTL && 'mr-auto ml-0',
            )}
            dir="ltr"
          >
            <span className="inline-flex items-center gap-1">
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <circle cx="12" cy="12" r="9" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
              </svg>
              {displayedMs !== null ? formatDuration(displayedMs) : '—'}
            </span>
            {typeof chunkCount === 'number' && chunkCount > 0 && (
              <>
                <span aria-hidden className="text-zinc-600">·</span>
                <span className="group relative">
                  {chunkCount} {chunkCount === 1 ? 'chunk' : 'chunks'}
                  <span className="kb-tooltip kb-tooltip-top">{`${chunkCount} reasoning chunks received`}</span>
                </span>
              </>
            )}
          </span>
        )}
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <ReasoningScrollArea
              text={text}
              isStreaming={!!isStreaming}
              contentRTL={contentRTL}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Scrollable container for the reasoning markdown.
 *
 * UX rules (matches industry-standard AI chat pattern):
 *   - Capped at ~280px so the bubble never eats the conversation.
 *   - Scrolls internally with a thin, near-invisible scrollbar.
 *   - Auto-sticks to the bottom while streaming so the user follows
 *     the latest tokens — UNTIL they scroll up manually, then we
 *     respect that and stop forcing the position. Standard "live tail"
 *     behavior used by terminals and chat apps.
 *   - A subtle top fade gradient hints at hidden content above when
 *     scrolled. Hidden when the user is at the top.
 */
interface ReasoningScrollAreaProps {
  text: string;
  isStreaming: boolean;
  contentRTL: boolean;
}

function ReasoningScrollArea({ text, isStreaming, contentRTL }: ReasoningScrollAreaProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // Default true — start in stick-to-bottom mode, user opt-out by scrolling up.
  const [isStuckToBottom, setIsStuckToBottom] = useState(true);
  const [showTopFade, setShowTopFade] = useState(false);

  // Auto-scroll to bottom as new tokens arrive, ONLY when stuck.
  useEffect(() => {
    if (!isStreaming || !isStuckToBottom) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [text, isStreaming, isStuckToBottom]);

  // When the user scrolls, decide whether they're still tailing.
  // Tolerance of 12px so micro-scrolls during smooth streaming don't
  // accidentally flip the user out of stick mode.
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsStuckToBottom(distanceFromBottom < 12);
    setShowTopFade(el.scrollTop > 4);
  };

  return (
    <div
      className={cn(
        'relative border-t border-white/[0.06]',
        contentRTL && 'text-right',
      )}
    >
      {/* Top fade — appears once the user has scrolled past the top.
          Pointer-events-none so it never blocks selection or scrolling. */}
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute left-0 right-0 top-0 h-6 z-[1]',
          'bg-gradient-to-b from-[#0e0e12] to-transparent',
          'transition-opacity duration-200',
          showTopFade ? 'opacity-100' : 'opacity-0',
        )}
      />

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className={cn(
          // Hard cap — keeps the bubble compact regardless of how
          // much the model wants to think.
          'max-h-[280px] overflow-y-auto overflow-x-hidden',
          'reasoning-scrollbar',
          'px-3.5 pb-3 pt-2 text-[13px] text-zinc-400/80 leading-relaxed',
        )}
        dir={contentRTL ? 'rtl' : undefined}
      >
        <div className={cn(
          'prose prose-invert prose-sm max-w-none agent-markdown reasoning-markdown',
          contentRTL && 'agent-rtl',
          isStreaming && 'is-streaming',
        )}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {text || ' '}
          </ReactMarkdown>
        </div>
      </div>

      {/* "Jump to latest" pill — only shown while streaming AND the
          user has scrolled up. One click re-arms the auto-stick. */}
      {isStreaming && !isStuckToBottom && (
        <button
          type="button"
          onClick={() => {
            const el = scrollRef.current;
            if (!el) return;
            el.scrollTop = el.scrollHeight;
            setIsStuckToBottom(true);
          }}
          className={cn(
            'absolute bottom-2 left-1/2 -translate-x-1/2 z-[2]',
            'flex items-center gap-1 px-2.5 py-1 rounded-full',
            'text-[11px] font-medium text-violet-100',
            'bg-violet-500/80 hover:bg-violet-500 backdrop-blur-sm',
            'shadow-lg shadow-violet-900/30',
            'transition-all duration-150',
          )}
        >
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
          Jump to latest
        </button>
      )}
    </div>
  );
}
