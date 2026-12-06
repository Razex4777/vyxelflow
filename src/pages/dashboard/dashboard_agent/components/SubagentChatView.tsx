/**
 * SubagentChatView — Dedicated read-only chat interface for a subagent
 *
 * Replaces the main chat when a user clicks a subagent card.
 * Shows: back button + header, full message stream (with tool cards),
 * and a disabled input bar.
 */

import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Bot,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { cn } from '../../../../utils/cn';
import { AgentMessages } from './AgentMessages';
import type { SubagentRun, SubagentStatus } from '../types/subagent';

// ═══════════════════════════════════════════════════════════════
// STATUS CONFIG
// ═══════════════════════════════════════════════════════════════

const STATUS_CONFIG: Record<SubagentStatus, {
  label: string;
  color: string;
  dotColor: string;
  animate: boolean;
}> = {
  pending:            { label: 'Queued',    color: 'text-amber-400',   dotColor: 'bg-amber-400',   animate: true  },
  running:            { label: 'Running',   color: 'text-cyan-400',    dotColor: 'bg-cyan-400',    animate: true  },
  requires_approval:  { label: 'Approval',  color: 'text-yellow-400',  dotColor: 'bg-yellow-400',  animate: true  },
  completed:          { label: 'Completed', color: 'text-emerald-400', dotColor: 'bg-emerald-400', animate: false },
  failed:             { label: 'Failed',    color: 'text-rose-400',    dotColor: 'bg-rose-400',    animate: false },
  timeout:            { label: 'Timeout',   color: 'text-orange-400',  dotColor: 'bg-orange-400',  animate: false },
};

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

interface SubagentChatViewProps {
  subagent: SubagentRun;
  onBack: () => void;
  userAvatarUrl?: string | null;
  userName?: string | null;
}

export function SubagentChatView({ subagent, onBack, userAvatarUrl, userName }: SubagentChatViewProps) {
  const cfg = STATUS_CONFIG[subagent.status] || STATUS_CONFIG.pending;

  // Elapsed time
  const elapsed = subagent.completed_at
    ? subagent.completed_at - subagent.created_at
    : Date.now() - subagent.created_at;
  const elapsedSec = Math.floor(elapsed / 1000);
  const elapsedStr = elapsedSec < 60
    ? `${elapsedSec}s`
    : `${Math.floor(elapsedSec / 60)}m ${elapsedSec % 60}s`;

  return (
    <motion.div
      className="h-full w-full flex flex-col flex-1 min-h-0"
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
    >
      {/* ── Header ── */}
      <div className="h-14 px-3 flex items-center gap-3 border-b border-white/[0.08] flex-shrink-0">
        {/* Back button */}
        <button
          type="button"
          onClick={onBack}
          className={cn(
            'h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0',
            'bg-white/[0.04] border border-white/[0.08] text-zinc-400',
            'hover:bg-white/[0.08] hover:text-zinc-200',
            'transition-colors duration-150',
          )}
          aria-label="Back to main chat"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {/* Subagent icon */}
        <div className="h-8 w-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center flex-shrink-0">
          <Bot className="w-4 h-4 text-cyan-400" />
        </div>

        {/* Name + status */}
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-zinc-200 truncate">
            {subagent.name}
          </div>
          <div className="flex items-center gap-2">
            {/* Live dot */}
            <span className="relative flex h-2 w-2">
              {cfg.animate && (
                <span className={cn('absolute inset-0 rounded-full animate-ping opacity-60', cfg.dotColor)} />
              )}
              <span className={cn('relative inline-flex h-2 w-2 rounded-full', cfg.dotColor)} />
            </span>
            <span className={cn('text-[11px] font-medium', cfg.color)}>
              {cfg.label}
            </span>
            <span className="text-[11px] text-zinc-500">⏱ {elapsedStr}</span>
            {subagent.tools_used > 0 && (
              <span className="text-[11px] text-zinc-500">🔧 {subagent.tools_used}</span>
            )}
          </div>
        </div>
      </div>

      {/* ── Messages (read-only stream) ── */}
      <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <AgentMessages
          messages={subagent.messages}
          streamingState={subagent.streamingState}
          onSuggestionClick={() => {}}
          userAvatarUrl={userAvatarUrl}
          userName={userName}
          isReady={true}
        />
      </div>

      {/* ── Disabled input bar ── */}
      <div className="px-4 py-3 border-t border-white/[0.06]">
        <div className={cn(
          'flex items-center gap-3 h-11 px-4 rounded-xl',
          'bg-white/[0.03] border border-white/[0.06]',
          'text-zinc-600 text-sm select-none cursor-not-allowed',
        )}>
          <Bot className="w-4 h-4 flex-shrink-0" />
          <span className="truncate">
            {subagent.status === 'running'
              ? 'Subagent is working autonomously...'
              : subagent.status === 'completed'
                ? 'Subagent has completed its task.'
                : subagent.status === 'failed'
                  ? 'Subagent encountered an error.'
                  : 'Subagent chat is read-only.'}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
