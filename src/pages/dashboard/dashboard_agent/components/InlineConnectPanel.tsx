/**
 * InlineConnectPanel — compact OAuth connect UI embedded inside ToolCallCard
 *
 * Renders inside the tool output area when a [needs_setup:true] signal is detected.
 * Shows 5 phases: idle → connecting → polling → connected → timed_out
 *
 * Design:
 * - Minimal footprint — fits within the tool card border
 * - Phase-aware border + background tinting
 * - Animated transitions via framer-motion
 */

import { motion } from 'framer-motion';
import {
  Plug,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  X,
} from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { ConnectPhase } from '../hooks/useProviderConnect';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface InlineConnectPanelProps {
  displayName: string;
  phase: ConnectPhase;
  error: string;
  onConnect: () => void;
  onCancel: () => void;
  onRetry: () => void;
  /** Fired once when OAuth completes — triggers agent loop resume (like onAnswer in InteractiveQuestionCard) */
  onConnected?: () => void;
}

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

export const InlineConnectPanel = ({ displayName, phase, error, onConnect, onCancel, onRetry, onConnected }: InlineConnectPanelProps) => (
  <motion.div
    initial={{ opacity: 0, y: 6 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
    className="mt-2.5 rounded-lg border overflow-hidden"
    style={{
      borderColor: phase === 'connected'
        ? 'rgba(52,211,153,0.25)'
        : phase === 'timed_out'
          ? 'rgba(251,191,36,0.25)'
          : 'rgba(255,255,255,0.08)',
      background: phase === 'connected'
        ? 'rgba(16,185,129,0.06)'
        : phase === 'timed_out'
          ? 'rgba(245,158,11,0.06)'
          : 'rgba(255,255,255,0.02)',
    }}
  >
    <div className="px-3 py-2.5">
      {/* ── IDLE ── */}
      {phase === 'idle' && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex-shrink-0 w-6 h-6 rounded-md bg-amber-500/15 flex items-center justify-center">
              <Plug className="w-3 h-3 text-amber-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-zinc-200 leading-tight truncate">
                {displayName} needs connection
              </p>
              <p className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                Authorize via OAuth to continue
              </p>
            </div>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); onConnect(); }}
            className={cn(
              'flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-200',
              'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400',
              'hover:bg-emerald-500/25 hover:border-emerald-500/40 active:scale-[0.97]',
            )}
          >
            <Plug className="w-3 h-3" />
            Connect
          </button>
        </div>
      )}

      {/* ── CONNECTING ── */}
      {phase === 'connecting' && (
        <div className="flex items-center gap-2">
          <Loader2 className="w-4 h-4 text-cyan-400 animate-spin flex-shrink-0" />
          <span className="text-[11px] text-zinc-300">Opening authorization window…</span>
        </div>
      )}

      {/* ── POLLING ── */}
      {phase === 'polling' && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <motion.div
              animate={{ scale: [1, 1.2, 1], opacity: [0.7, 1, 0.7] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
              className="flex-shrink-0 w-6 h-6 rounded-md bg-cyan-500/15 flex items-center justify-center"
            >
              <Loader2 className="w-3 h-3 text-cyan-400 animate-spin" />
            </motion.div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-zinc-200 leading-tight">
                Waiting for you to connect…
              </p>
              <p className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                Complete authorization in the popup tab
              </p>
            </div>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); onCancel(); }}
            className="flex-shrink-0 px-2 py-1 rounded-md text-[10px] text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.06] transition-all"
          >
            Cancel
          </button>
        </div>
      )}

      {/* ── CONNECTED ── */}
      {phase === 'connected' && (
        <div className="flex items-center gap-2">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 20 }}
            className="flex-shrink-0 w-6 h-6 rounded-md bg-emerald-500/20 flex items-center justify-center"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          </motion.div>
          <div>
            <p className="text-[11px] font-medium text-emerald-400 leading-tight">
              ✓ {displayName} connected successfully
            </p>
            <p className="text-[10px] text-zinc-500 leading-tight mt-0.5">
              Resuming agent…
            </p>
          </div>
        </div>
      )}

      {/* ── TIMED OUT / ERROR — manual retry only, no auto-timeout ── */}
      {phase === 'timed_out' && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex-shrink-0 w-6 h-6 rounded-md bg-amber-500/15 flex items-center justify-center">
              <AlertTriangle className="w-3 h-3 text-amber-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-amber-300 leading-tight">
                Connection cancelled
              </p>
              <p className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                Click Retry to try again
              </p>
            </div>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); onRetry(); }}
            className={cn(
              'flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-200',
              'bg-amber-500/15 border border-amber-500/30 text-amber-400',
              'hover:bg-amber-500/25 hover:border-amber-500/40 active:scale-[0.97]',
            )}
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}

      {/* Error message */}
      {error && (
        <p className="text-[10px] text-red-400/80 mt-1.5 flex items-center gap-1">
          <X className="w-2.5 h-2.5" />
          {error}
        </p>
      )}
    </div>
  </motion.div>
);
