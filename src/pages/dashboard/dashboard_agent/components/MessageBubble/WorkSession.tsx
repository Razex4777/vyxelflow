/**
 * WorkSession — Codex-style collapsible container for an agent turn's work.
 *
 * Wraps everything the agent DID (reasoning, tool calls, subagent workers,
 * waits, intermediate narration) into one compact strip:
 *   - While live: slim animated strip showing the current activity + elapsed
 *     timer ("Working · Running Comment-Moderator · 2m 10s").
 *   - When done: collapses to "Worked for 5m 58s · 4 workers · 73 tools".
 *   - Click to expand and replay the full timeline in original order.
 *
 * Purely presentational — receives pre-rendered block children from
 * ContentBlocksRenderer. Collapsed by default in both states.
 */

import { useState, useEffect, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, CheckCircle2, Loader2, Bot, Wrench } from 'lucide-react';
import { cn } from '../../../../../utils/cn';

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

/** Compact duration for the strip label — "42s", "5m 58s", "1h 4m" */
function formatWorkDuration(ms: number): string {
  const totalSeconds = Math.max(1, Math.round(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return remMinutes > 0 ? `${hours}h ${remMinutes}m` : `${hours}h`;
}

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface WorkSessionProps {
  /** True while the agent is still working this turn — strip shows live activity */
  isLive: boolean;
  /** ms timestamp the turn started (message.createdAt) — drives the live elapsed timer */
  startedAt: number;
  /** Final duration in ms once the turn completed (null → hide the time part) */
  durationMs: number | null;
  /** Number of subagent workers hired during the turn */
  workerCount: number;
  /** Total tool calls across the turn (main loop + workers) */
  toolCount: number;
  /** Human label of what the agent is doing RIGHT NOW ("Running Comment-Moderator…") */
  activityLabel: string;
  /** Pre-rendered timeline blocks (in original order) shown when expanded */
  children: ReactNode;
}

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

export const WorkSession = ({
  isLive,
  startedAt,
  durationMs,
  workerCount,
  toolCount,
  activityLabel,
  children,
}: WorkSessionProps) => {
  const [expanded, setExpanded] = useState(false);

  // Live elapsed ticker — 1s resolution, only runs while the turn is active.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isLive) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isLive]);

  const elapsedLabel = isLive
    ? formatWorkDuration(now - startedAt)
    : durationMs != null
      ? formatWorkDuration(durationMs)
      : null;

  return (
    <div
      className={cn(
        'w-full rounded-xl border overflow-hidden transition-colors duration-300',
        isLive
          ? 'border-[#c5f04a]/20 bg-[#c5f04a]/[0.03]'
          : 'border-white/[0.06] bg-white/[0.015]'
      )}
    >
      {/* ── Header strip (always visible, toggles expansion) ── */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-white/[0.03] transition-colors cursor-pointer group/worksession"
      >
        {/* Status icon */}
        {isLive ? (
          <Loader2 className="w-3.5 h-3.5 text-[#c5f04a] animate-spin shrink-0" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5 text-[#c5f04a] shrink-0" />
        )}

        {/* Primary label */}
        <span className="min-w-0 flex-1 flex items-baseline gap-2">
          {isLive ? (
            <>
              <span className="text-xs font-semibold text-zinc-200 shrink-0 animate-pulse">
                Working
              </span>
              <span className="text-[11px] text-zinc-400 truncate">
                {activityLabel}
              </span>
            </>
          ) : (
            <span className="text-xs font-medium text-zinc-300 truncate">
              Worked{elapsedLabel ? ` for ${elapsedLabel}` : ''}
            </span>
          )}
        </span>

        {/* Meta counters */}
        <span className="flex items-center gap-2.5 shrink-0 text-[10px] text-zinc-500 tabular-nums">
          {isLive && elapsedLabel && <span>{elapsedLabel}</span>}
          {workerCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Bot className="w-3 h-3 opacity-60" />
              {workerCount}
            </span>
          )}
          {toolCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Wrench className="w-3 h-3 opacity-60" />
              {toolCount}
            </span>
          )}
        </span>

        {/* Expand chevron */}
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 text-zinc-500 shrink-0 transition-transform duration-200 group-hover/worksession:text-zinc-300',
            expanded && 'rotate-180'
          )}
        />
      </button>

      {/* ── Expandable timeline ── */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="worksession-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="border-t border-white/[0.05] px-3 py-3">
              {/* Timeline rail — blocks in original chronological order */}
              <div className="relative pl-3 border-l border-white/[0.07] space-y-2">
                {children}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
