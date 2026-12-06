/**
 * SubagentInfoPanel — Right sidebar content when viewing a subagent
 *
 * Replaces ConversationHistoryBrowser. Shows:
 * - Subagent name + status header
 * - System instruction (full text, scrollable)
 * - Budget / tool usage stats
 */

import {
  Bot,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Loader2,
  FileText,
  Zap,
  Timer,
} from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { SubagentRun, SubagentStatus } from '../types/subagent';

// ═══════════════════════════════════════════════════════════════
// STATUS STYLES
// ═══════════════════════════════════════════════════════════════

const STATUS_STYLES: Record<SubagentStatus, {
  label: string;
  color: string;
  bgColor: string;
  borderColor: string;
  icon: typeof Bot;
}> = {
  pending:            { label: 'Queued',    color: 'text-amber-400',   bgColor: 'bg-amber-500/10',   borderColor: 'border-amber-500/20',   icon: Clock         },
  running:            { label: 'Running',   color: 'text-cyan-400',    bgColor: 'bg-cyan-500/10',    borderColor: 'border-cyan-500/20',    icon: Loader2       },
  requires_approval:  { label: 'Approval',  color: 'text-yellow-400',  bgColor: 'bg-yellow-500/10',  borderColor: 'border-yellow-500/20',  icon: AlertTriangle },
  completed:          { label: 'Completed', color: 'text-emerald-400', bgColor: 'bg-emerald-500/10', borderColor: 'border-emerald-500/20', icon: CheckCircle2  },
  failed:             { label: 'Failed',    color: 'text-rose-400',    bgColor: 'bg-rose-500/10',    borderColor: 'border-rose-500/20',    icon: XCircle       },
  timeout:            { label: 'Timeout',   color: 'text-orange-400',  bgColor: 'bg-orange-500/10',  borderColor: 'border-orange-500/20',  icon: AlertTriangle },
};

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

interface SubagentInfoPanelProps {
  subagent: SubagentRun;
  onBack: () => void;
}

export function SubagentInfoPanel({ subagent, onBack }: SubagentInfoPanelProps) {
  const cfg = STATUS_STYLES[subagent.status] || STATUS_STYLES.pending;
  const StatusIcon = cfg.icon;

  // Elapsed time
  const elapsed = subagent.completed_at
    ? subagent.completed_at - subagent.created_at
    : Date.now() - subagent.created_at;
  const elapsedSec = Math.floor(elapsed / 1000);
  const elapsedStr = elapsedSec < 60
    ? `${elapsedSec}s`
    : `${Math.floor(elapsedSec / 60)}m ${elapsedSec % 60}s`;

  return (
    <div className="h-full w-full flex flex-col">
      {/* ── Header ── */}
      <div className="h-14 px-4 flex items-center gap-3 border-b border-white/[0.08] flex-shrink-0">
        <button
          type="button"
          onClick={onBack}
          className={cn(
            'h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0',
            'bg-white/[0.04] border border-white/[0.08] text-zinc-400',
            'hover:bg-white/[0.08] hover:text-zinc-200',
            'transition-colors duration-150',
          )}
          aria-label="Back to history"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="h-8 w-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center flex-shrink-0">
          <Bot className="w-4 h-4 text-cyan-400" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-zinc-200 truncate">
            {subagent.name}
          </div>
          <div className="flex items-center gap-1.5">
            <StatusIcon className={cn('w-3 h-3', cfg.color, subagent.status === 'running' && 'animate-spin')} />
            <span className={cn('text-[11px] font-medium', cfg.color)}>
              {cfg.label}
            </span>
          </div>
        </div>
      </div>

      {/* ── Stats grid ── */}
      <div className="px-4 py-3 grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 text-center">
          <Zap className="w-3.5 h-3.5 text-cyan-400 mx-auto mb-1" />
          <div className="text-[13px] font-semibold text-zinc-200">{subagent.tools_used}</div>
          <div className="text-[10px] text-zinc-500">Tools</div>
        </div>
        <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 text-center">
          <Timer className="w-3.5 h-3.5 text-amber-400 mx-auto mb-1" />
          <div className="text-[13px] font-semibold text-zinc-200">{elapsedStr}</div>
          <div className="text-[10px] text-zinc-500">Elapsed</div>
        </div>
        <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 text-center">
          <FileText className="w-3.5 h-3.5 text-emerald-400 mx-auto mb-1" />
          <div className="text-[13px] font-semibold text-zinc-200">{subagent.messages.length}</div>
          <div className="text-[10px] text-zinc-500">Messages</div>
        </div>
      </div>

      {/* ── Budget ── */}
      <div className="px-4 pb-3">
        <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-3">
          <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">Budget</div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-zinc-500">Max tool calls</span>
              <span className="text-zinc-300">{subagent.tools_used} / {30}</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
                style={{ width: `${Math.min(100, (subagent.tools_used / 30) * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-zinc-500">Max runtime</span>
              <span className="text-zinc-300">{10} min</span>
            </div>
            {subagent.retryCount > 0 && (
              <div className="flex items-center justify-between text-[12px] pt-1 border-t border-white/[0.06]">
                <span className="text-amber-400/70">⚡ Auto-retries</span>
                <span className="text-amber-400">{subagent.retryCount}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── System Instruction ── */}
      <div className="px-4 pb-2">
        <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">
          System Instructions
        </div>
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 px-4 pb-4">
        <div className={cn(
          'rounded-xl bg-white/[0.03] border border-white/[0.06] p-3',
          'text-[12px] leading-relaxed text-zinc-400 whitespace-pre-wrap break-words',
        )}>
          {subagent.system_instruction}
        </div>

        {/* Initial task */}
        <div className="mt-3">
          <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">
            Initial Task
          </div>
          <div className={cn(
            'rounded-xl bg-white/[0.03] border border-white/[0.06] p-3',
            'text-[12px] leading-relaxed text-zinc-300 whitespace-pre-wrap break-words',
          )}>
            {subagent.initial_task}
          </div>
        </div>

        {/* Report (if completed) */}
        {subagent.report && (
          <div className="mt-3">
            <div className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider mb-2">
              Final Report
            </div>
            <div className={cn(
              'rounded-xl bg-emerald-500/5 border border-emerald-500/15 p-3',
              'text-[12px] leading-relaxed text-zinc-300 whitespace-pre-wrap break-words',
            )}>
              {subagent.report}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
