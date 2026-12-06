/**
 * SubagentCard — Inline card in the message stream
 *
 * Visually distinct from ToolCallCard with:
 * - Worker/bot badge icon
 * - Gradient left accent bar
 * - Different border styling
 *
 * When clicked, navigates to SubagentChatView.
 * Shows approve/reject buttons when the subagent is paused for tool approval.
 */

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  ChevronRight,
  Loader2,
  Cpu,
  ShieldAlert,
  Check,
  X,
} from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { SubagentRun, SubagentStatus } from '../types/subagent';
import {
  approveSubagentTool,
  rejectSubagentTool,
} from '../hooks/useAgentChat/spawn-subagent-handler';

// ═══════════════════════════════════════════════════════════════
// STATUS THEMING
// ═══════════════════════════════════════════════════════════════

const STATUS_MAP: Record<SubagentStatus, {
  label: string;
  color: string;
  bgColor: string;
  borderColor: string;
  accentGradient: string;
  icon: typeof Cpu;
  animate: boolean;
}> = {
  pending: {
    label: 'Queued',
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/10',
    borderColor: 'border-amber-500/20',
    accentGradient: 'from-amber-500 to-orange-500',
    icon: Clock,
    animate: true,
  },
  running: {
    label: 'Working',
    color: 'text-cyan-400',
    bgColor: 'bg-cyan-500/10',
    borderColor: 'border-cyan-500/20',
    accentGradient: 'from-cyan-500 to-blue-500',
    icon: Loader2,
    animate: true,
  },
  requires_approval: {
    label: 'Approval Needed',
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/10',
    borderColor: 'border-amber-500/30',
    accentGradient: 'from-amber-500 to-yellow-500',
    icon: ShieldAlert,
    animate: true,
  },
  completed: {
    label: 'Done',
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/10',
    borderColor: 'border-emerald-500/20',
    accentGradient: 'from-emerald-500 to-green-500',
    icon: CheckCircle2,
    animate: false,
  },
  failed: {
    label: 'Failed',
    color: 'text-rose-400',
    bgColor: 'bg-rose-500/10',
    borderColor: 'border-rose-500/20',
    accentGradient: 'from-rose-500 to-red-500',
    icon: XCircle,
    animate: false,
  },
  timeout: {
    label: 'Timeout',
    color: 'text-orange-400',
    bgColor: 'bg-orange-500/10',
    borderColor: 'border-orange-500/20',
    accentGradient: 'from-orange-500 to-amber-500',
    icon: AlertTriangle,
    animate: false,
  },
};

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

interface SubagentCardProps {
  subagent: SubagentRun;
  onClick: (subagent: SubagentRun) => void;
}

export function SubagentCard({ subagent, onClick }: SubagentCardProps) {
  const [, setTick] = useState(0); // Force re-render for live elapsed timer
  const [actionTaken, setActionTaken] = useState(false);
  const cfg = STATUS_MAP[subagent.status] || STATUS_MAP.pending;
  const StatusIcon = cfg.icon;

  // Reset actionTaken when status changes away from requires_approval
  useEffect(() => {
    if (subagent.status !== 'requires_approval') {
      setActionTaken(false);
    }
  }, [subagent.status]);

  // Live ticker — re-render every second while running/pending/approval
  useEffect(() => {
    if (subagent.status !== 'running' && subagent.status !== 'pending' && subagent.status !== 'requires_approval') return;
    const interval = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, [subagent.status]);

  // Elapsed time
  const elapsed = subagent.completed_at
    ? subagent.completed_at - subagent.created_at
    : Date.now() - subagent.created_at;
  const elapsedSec = Math.floor(elapsed / 1000);
  const elapsedStr = elapsedSec < 60
    ? `${elapsedSec}s`
    : `${Math.floor(elapsedSec / 60)}m ${elapsedSec % 60}s`;

  // Streaming status text
  const liveStatus = subagent.status === 'running'
    ? subagent.streamingState?.status === 'tool_calling'
      ? 'Using tools...'
      : subagent.streamingState?.status === 'streaming'
        ? 'Generating...'
        : subagent.streamingState?.status === 'requires_approval'
          ? 'Needs approval'
          : 'Thinking...'
    : cfg.label;

  const handleApprove = useCallback((e: React.MouseEvent) => {
    e.stopPropagation(); // Don't open SubagentChatView
    setActionTaken(true);
    approveSubagentTool(subagent.id);
  }, [subagent.id]);

  const handleReject = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setActionTaken(true);
    rejectSubagentTool(subagent.id);
  }, [subagent.id]);

  const isApprovalState = subagent.status === 'requires_approval';
  const pendingToolName = subagent.pendingApproval?.toolName;

  return (
    <div className="w-full">
      <motion.div
        className={cn(
          'w-full group rounded-xl border px-3 py-2.5 text-left relative overflow-hidden cursor-pointer',
          'bg-white/[0.02] hover:bg-white/[0.05]',
          'transition-all duration-200',
          cfg.borderColor,
          isApprovalState && 'border-amber-500/40 shadow-[0_0_20px_-6px_rgba(245,158,11,0.15)]',
        )}
        onClick={() => onClick(subagent)}
      >
        {/* ── Gradient left accent bar — distinguishes from tool cards ── */}
        <div className={cn(
          'absolute left-0 top-0 bottom-0 w-[3px] rounded-l-xl bg-gradient-to-b',
          cfg.accentGradient,
        )} />

        <div className="flex items-center gap-3 pl-1.5">
          {/* Worker badge icon — always shows Cpu, not just status */}
          <div className={cn(
            'h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0 relative',
            cfg.bgColor,
          )}>
            <Cpu className={cn('w-4 h-4', cfg.color)} />
            {/* Mini status indicator dot */}
            <div className={cn(
              'absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-zinc-900 flex items-center justify-center',
              cfg.bgColor,
            )}>
              <StatusIcon className={cn(
                'w-2 h-2',
                cfg.color,
                cfg.animate && subagent.status === 'running' && 'animate-spin',
                cfg.animate && subagent.status === 'pending' && 'animate-pulse',
                cfg.animate && subagent.status === 'requires_approval' && 'animate-pulse',
              )} />
            </div>
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Worker
              </span>
              <span className="text-[13px] font-medium text-zinc-200 truncate">
                {subagent.name}
              </span>
              <span className={cn('text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-md', cfg.bgColor, cfg.color)}>
                {liveStatus}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[11px] text-zinc-500">
                ⏱ {elapsedStr}
              </span>
              {subagent.tools_used > 0 && (
                <span className="text-[11px] text-zinc-500">
                  🔧 {subagent.tools_used} tools
                </span>
              )}
              {subagent.streamingState?.agenticDepth > 0 && (
                <span className="text-[11px] text-zinc-500">
                  🔄 depth {subagent.streamingState.agenticDepth}
                </span>
              )}
              {subagent.retryCount > 0 && (
                <span className="text-[11px] text-amber-400/80 font-medium">
                  ⚡ Retried{subagent.retryCount > 1 ? ` ×${subagent.retryCount}` : ''}
                </span>
              )}
            </div>
          </div>

          {/* Arrow — navigate to chat view */}
          <div className="h-6 w-6 rounded-md flex items-center justify-center flex-shrink-0">
            <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
          </div>
        </div>

        {/* ── Approval action banner ── */}
        <AnimatePresence>
          {isApprovalState && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div className="mt-2.5 ml-1.5 p-2.5 rounded-lg bg-amber-500/[0.08] border border-amber-500/20">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-medium text-amber-300">
                      Tool approval required
                    </p>
                    {pendingToolName && (
                      <p className="text-[11px] text-amber-400/60 mt-0.5 font-mono truncate">
                        {pendingToolName}
                      </p>
                    )}
                  </div>
                </div>

                {/* Approve / Reject buttons */}
                {!actionTaken ? (
                  <div className="flex items-center gap-2 mt-2.5 ml-6">
                    <button
                      type="button"
                      onClick={handleApprove}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold',
                        'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25',
                        'hover:bg-emerald-500/25 hover:border-emerald-500/40',
                        'transition-all duration-150 active:scale-95',
                      )}
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={handleReject}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold',
                        'bg-rose-500/10 text-rose-400 border border-rose-500/20',
                        'hover:bg-rose-500/20 hover:border-rose-500/30',
                        'transition-all duration-150 active:scale-95',
                      )}
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 mt-2.5 ml-6">
                    <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
                    <span className="text-[11px] text-cyan-400/70 font-medium">Resuming...</span>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progress bar for running subagents */}
        {subagent.status === 'running' && (
          <div className="mt-2 ml-1.5 h-1 rounded-full bg-white/[0.06] overflow-hidden">
            <motion.div
              className={cn('h-full rounded-full bg-gradient-to-r', cfg.accentGradient)}
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{
                duration: 600,
                ease: 'linear',
              }}
            />
          </div>
        )}
      </motion.div>
    </div>
  );
}
