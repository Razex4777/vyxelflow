/**
 * ToolCallCard — Premium tool execution visualization
 *
 * Compact, sleek card for each MCP tool call with:
 * - Provider-aware icon + color theming
 * - Animated progress orbit during execution
 * - Smooth expand/collapse for args + result
 * - Copy-to-clipboard on result
 * - Approval interstitial with "Always Allow" persistence
 */

import { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  X,
  ChevronRight,
  Copy,
  Clock,
  Sparkles,
  ShieldCheck,
  ShieldOff,
  Zap,
} from 'lucide-react';
import type { AgentToolCall } from '../types';
import { cn } from '../../../../utils/cn';
import { saveToolSecurityOverride } from '../../../../supabase/edge_mcp';
import { usePage } from '../../../../global/contexts/PageContext';
import { useProviderConnect, parseSetupMeta, hasSetupSignal, stripSetupSignal } from '../hooks/useProviderConnect';
import {
  type ProviderTheme,
  getTheme,
  getProviderFromToolName,
  formatToolName,
  formatProviderLabel,
  formatDuration,
  formatArgs,
  truncateResult,
} from './toolcard-themes';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface ToolCallCardProps {
  toolCall: AgentToolCall;
  onApprove?: (id: string, args: Record<string, unknown>) => void;
  onReject?: (id: string) => void;
}

// ═══════════════════════════════════════════════════════════════
// ORBIT SPINNER
// ═══════════════════════════════════════════════════════════════

const OrbitSpinner = ({ className }: { className?: string }) => (
  <svg className={cn('w-5 h-5 animate-spin', className)} viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.12" strokeWidth="2.5" />
    <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

// ═══════════════════════════════════════════════════════════════
// STATUS INDICATOR
// ═══════════════════════════════════════════════════════════════

const StatusIndicator = ({ status, theme }: { status: AgentToolCall['status']; theme: ProviderTheme }) => {
  if (status === 'pending' || status === 'running') {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} className={cn('relative', theme.accent)}>
        <OrbitSpinner />
        {status === 'running' && (
          <motion.div
            className={cn('absolute inset-0 rounded-full ring-2 opacity-40', theme.glow)}
            animate={{ scale: [1, 1.4, 1], opacity: [0.4, 0, 0.4] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </motion.div>
    );
  }
  if (status === 'success') {
    return (
      <motion.div initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 15, delay: 0.1 }} className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center">
        <Check className="w-3 h-3 text-emerald-400" strokeWidth={3} />
      </motion.div>
    );
  }
  if (status === 'requires_approval') {
    return (
      <motion.div initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 15, delay: 0.1 }} className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center">
        <ShieldCheck className="w-3 h-3 text-amber-400" />
      </motion.div>
    );
  }
  return (
    <motion.div initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 15, delay: 0.1 }} className="w-5 h-5 rounded-full bg-red-500/20 flex items-center justify-center">
      <X className="w-3 h-3 text-red-400" strokeWidth={3} />
    </motion.div>
  );
};

// ═══════════════════════════════════════════════════════════════
// APPROVAL PANEL — redesigned, minimal, soft
// ═══════════════════════════════════════════════════════════════

interface ApprovalPanelProps {
  toolLabel: string;
  toolName: string;
  toolCallId: string;
  approvalArgs?: Record<string, unknown>;
  args: Record<string, unknown>;
  onApprove?: (id: string, args: Record<string, unknown>) => void;
  onReject?: (id: string) => void;
}

const ApprovalPanel = ({ toolLabel, toolName, toolCallId, approvalArgs, args, onApprove, onReject }: ApprovalPanelProps) => {
  const [alwaysAllowState, setAlwaysAllowState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const { selectedPageId } = usePage();

  const handleAlwaysAllow = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    setAlwaysAllowState('saving');
    try {
      await saveToolSecurityOverride(toolName, 'public', selectedPageId!);
      setAlwaysAllowState('saved');
      // Auto-approve after saving
      setTimeout(() => {
        onApprove?.(toolCallId, approvalArgs || args);
      }, 400);
    } catch (err) {
      console.error('[ToolCallCard] Failed to save always-allow:', err);
      setAlwaysAllowState('idle');
    }
  }, [toolName, toolCallId, approvalArgs, args, onApprove]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.02] overflow-hidden"
    >
      {/* Header strip */}
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-white/[0.06]">
        <span className="relative flex h-1.5 w-1.5 flex-shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-60" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-400" />
        </span>
        <span className="text-[11px] font-semibold text-amber-400/90 tracking-wide uppercase">
          Approval needed
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <ShieldCheck className="w-3 h-3 text-zinc-600" />
          <span className="text-[10px] text-zinc-600 font-mono">{toolLabel}</span>
        </div>
      </div>

      {/* Body */}
      <div className="px-3.5 py-3 space-y-3">
        <p className="text-[12px] text-zinc-400 leading-relaxed">
          Vyxel wants to run{' '}
          <span className="text-zinc-200 font-medium">{toolLabel}</span>
          {' '}— this may write data or interact with external services.
        </p>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          {/* Reject */}
          <button
            onClick={(e) => { e.stopPropagation(); onReject?.(toolCallId); }}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-all duration-200',
              'border border-white/[0.07] bg-white/[0.03] text-zinc-500',
              'hover:text-zinc-300 hover:border-white/[0.12] hover:bg-white/[0.06]',
            )}
          >
            <ShieldOff className="w-3 h-3" />
            Reject
          </button>

          {/* Always Allow */}
          <button
            onClick={handleAlwaysAllow}
            disabled={alwaysAllowState !== 'idle'}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-all duration-200',
              'border',
              alwaysAllowState === 'saved'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : alwaysAllowState === 'saving'
                  ? 'border-white/[0.07] bg-white/[0.03] text-zinc-500 cursor-wait'
                  : 'border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.12] hover:bg-white/[0.05]',
            )}
          >
            {alwaysAllowState === 'saving' ? (
              <OrbitSpinner className="w-3 h-3" />
            ) : alwaysAllowState === 'saved' ? (
              <Check className="w-3 h-3" strokeWidth={3} />
            ) : (
              <Zap className="w-3 h-3" />
            )}
            {alwaysAllowState === 'saved' ? 'Saved!' : alwaysAllowState === 'saving' ? 'Saving…' : 'Always allow'}
          </button>

          {/* Approve once */}
          <button
            onClick={(e) => { e.stopPropagation(); onApprove?.(toolCallId, approvalArgs || args); }}
            className={cn(
              'ml-auto flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all duration-200',
              'bg-white/[0.08] border border-white/[0.12] text-zinc-100',
              'hover:bg-white/[0.13] hover:border-white/[0.18] active:scale-[0.97]',
            )}
          >
            <Check className="w-3 h-3" strokeWidth={3} />
            Approve
          </button>
        </div>

        {/* Always allow hint */}
        <p className="text-[10px] text-zinc-700 leading-relaxed">
          <span className="text-zinc-600">Always allow</span> — skips this prompt for{' '}
          <span className="font-mono text-zinc-600">{toolLabel}</span> in all future sessions.
        </p>
      </div>
    </motion.div>
  );
};

import { InlineConnectPanel } from './InlineConnectPanel';

// ═══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════

export const ToolCallCard = ({ toolCall, onApprove, onReject }: ToolCallCardProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  // ── Setup signal detection ──
  const setupMeta = useMemo(
    () => toolCall.result ? parseSetupMeta(toolCall.result) : null,
    [toolCall.result]
  );
  const needsSetup = !!setupMeta;

  // Callback-based resume: when OAuth succeeds, immediately trigger the same
  // resume path as InteractiveQuestionCard's onAnswer — no useEffect polling.
  const handleConnected = useCallback(() => {
    if (onApprove) {
      console.log('[ToolCallCard] Provider connected — resuming agentic loop via callback');
      onApprove(toolCall.id, toolCall.args);
    }
  }, [onApprove, toolCall.id, toolCall.args]);

  const { phase: connectPhase, errorMessage: connectError, connect, cancel, retry } = useProviderConnect(setupMeta, handleConnected);

  // Auto-expand when setup signal detected
  useEffect(() => {
    if (toolCall.status === 'requires_approval') setIsExpanded(true);
    if (needsSetup && toolCall.status === 'success') setIsExpanded(true);
  }, [toolCall.status, needsSetup]);

  const theme = useMemo(() => getTheme(toolCall.name), [toolCall.name]);
  const isFinished = toolCall.status === 'success' || toolCall.status === 'error' || toolCall.status === 'requires_approval';
  const canExpand = isFinished && (toolCall.result || Object.keys(toolCall.args).length > 0);
  const providerLabel = useMemo(() => formatProviderLabel(toolCall.name), [toolCall.name]);
  const toolLabel = useMemo(() => formatToolName(toolCall.name), [toolCall.name]);

  // Clean result text (strip the [needs_setup:...] tag for display)
  const displayResult = useMemo(
    () => toolCall.result ? stripSetupSignal(toolCall.result) : toolCall.result,
    [toolCall.result]
  );

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = displayResult || formatArgs(toolCall.args);
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch((err) => console.error('[ToolCallCard] Clipboard write failed:', err));
  };

  const isApproval = toolCall.status === 'requires_approval';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="w-full"
    >
      {/* ── Compact header row ── */}
      <button
        type="button"
        onClick={() => canExpand && setIsExpanded((v) => !v)}
        disabled={!canExpand}
        className={cn(
          'group w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] transition-all duration-200',
          'bg-white/[0.03] border border-white/[0.07] backdrop-blur-sm',
          canExpand && 'cursor-pointer hover:bg-white/[0.06] hover:border-white/[0.12]',
          !canExpand && 'cursor-default',
          isExpanded && 'rounded-b-none border-b-transparent',
          toolCall.status === 'running' && 'border-white/[0.1] shadow-[0_4px_24px_-4px_rgba(255,255,255,0.05)] ring-1 ring-inset ring-white/[0.05]',
          isApproval && 'bg-amber-950/10 border-amber-500/15 hover:bg-amber-950/20',
        )}
      >
        {/* Provider icon */}
        <div className={cn(
          'flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-300',
          isApproval ? 'bg-amber-500/10' : theme.bg,
          toolCall.status === 'running' && 'ring-1 ring-inset ring-white/[0.08]',
        )}>
          {theme.lucideIcon ? (
            <theme.lucideIcon className={cn('w-3.5 h-3.5', theme.accent)} strokeWidth={2} />
          ) : (
            <img src={theme.icon} alt="" className="w-3.5 h-3.5 object-contain" />
          )}
        </div>

        {/* Tool name + metadata */}
        <div className="flex-1 min-w-0 text-left">
          <div className="flex items-center gap-1.5">
            <span className="text-[12.5px] font-medium text-zinc-200 truncate leading-tight">
              {toolLabel}
            </span>
            {providerLabel && (
              <span className={cn('text-[9.5px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.06] opacity-60', theme.accent)}>
                {providerLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <Clock className="w-2.5 h-2.5 text-zinc-600" />
            <span className="text-[10px] text-zinc-500 tabular-nums">
              {formatDuration(toolCall.startedAt, toolCall.completedAt)}
            </span>
          </div>
        </div>

        <StatusIndicator status={toolCall.status} theme={theme} />

        {canExpand && (
          <motion.div
            animate={{ rotate: isExpanded ? 90 : 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="flex-shrink-0"
          >
            <ChevronRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
          </motion.div>
        )}
      </button>

      {/* ── Expandable panel ── */}
      <AnimatePresence initial={false}>
        {isExpanded && canExpand && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className={cn(
              'border border-t-0 border-white/[0.07] rounded-b-[10px]',
              'bg-white/[0.02] backdrop-blur-sm px-3 py-2.5 space-y-2.5',
            )}>
              {/* Inputs */}
              {Object.keys(toolCall.args).length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Sparkles className="w-2.5 h-2.5 text-zinc-600" />
                    <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">Input</span>
                  </div>
                  <pre className="text-[11px] leading-relaxed font-mono bg-black/25 rounded-lg px-3 py-2 text-zinc-400 overflow-x-auto max-h-36 scrollbar-thin border border-white/[0.04]">
                    {formatArgs(toolCall.args)}
                  </pre>
                </div>
              )}

              {/* Output */}
              {toolCall.result && !isApproval && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <div className={cn('w-1.5 h-1.5 rounded-full', toolCall.status === 'error' ? 'bg-red-400' : needsSetup && connectPhase !== 'connected' ? 'bg-amber-400' : 'bg-emerald-400')} />
                      <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">
                        {toolCall.status === 'error' ? 'Error' : connectPhase === 'connected' ? 'Connected' : 'Output'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className={cn(
                        'flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] transition-all duration-200',
                        copied ? 'text-emerald-400 bg-emerald-500/10' : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.04]',
                      )}
                    >
                      {copied ? <><Check className="w-2.5 h-2.5" /> Copied</> : <><Copy className="w-2.5 h-2.5" /> Copy</>}
                    </button>
                  </div>

                  {/* Browser Live View Iframe (Composio) */}
                  {(() => {
                    try {
                      let rawLiveUrl: string | undefined;
                      try {
                        const parsed = JSON.parse(toolCall.result!);
                        rawLiveUrl = parsed?.data?.liveUrl || parsed?.liveUrl;
                      } catch { /* ignore */ }

                      if (!rawLiveUrl && typeof toolCall.result === 'string') {
                        const match = toolCall.result.match(/"liveUrl"\s*:\s*"([^"]+)"/);
                        if (match?.[1]) rawLiveUrl = match[1];
                      }

                      if (rawLiveUrl) {
                        let validUrl: string | undefined;
                        try {
                          const urlObj = new URL(rawLiveUrl);
                          if (urlObj.protocol === 'http:' || urlObj.protocol === 'https:') validUrl = urlObj.toString();
                        } catch { /* invalid url */ }

                        if (validUrl) {
                          return (
                            <div
                              className="mb-2.5"
                              onMouseEnter={() => window.dispatchEvent(new Event('agent:pause-scroll'))}
                              onMouseLeave={() => window.dispatchEvent(new Event('agent:resume-scroll'))}
                            >
                              <div className="relative w-full rounded-lg overflow-hidden border border-white/[0.08] bg-black/40" style={{ paddingBottom: '56.25%' }}>
                                <iframe
                                  src={validUrl}
                                  className="absolute inset-0 w-full h-full"
                                  allow="clipboard-read; clipboard-write; fullscreen"
                                  sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                                  title="Browser Live View"
                                />
                              </div>
                              <p className="text-[10px] text-zinc-500 mt-1.5 px-1 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                Live browser session — Watch the AI agent work in real-time
                              </p>
                            </div>
                          );
                        }
                      }
                    } catch { /* not JSON */ }
                    return null;
                  })()}

                  {/* ── Clean result text (signal stripped) ── */}
                  <pre className={cn(
                    'text-[11px] leading-relaxed font-mono rounded-lg px-3 py-2',
                    'overflow-x-auto max-h-52 scrollbar-thin whitespace-pre-wrap break-words border border-white/[0.04]',
                    toolCall.status === 'error' ? 'bg-red-950/20 text-red-300/70' : 'bg-black/25 text-zinc-400',
                  )}>
                    {truncateResult(displayResult)}
                  </pre>

                  {/* ═══ INLINE CONNECT UI — rendered inside the tool output ═══ */}
                  {needsSetup && (
                    <InlineConnectPanel
                      displayName={setupMeta!.displayName}
                      phase={connectPhase}
                      error={connectError}
                      onConnect={connect}
                      onCancel={cancel}
                      onRetry={retry}
                      onConnected={handleConnected}
                    />
                  )}
                </div>
              )}

              {/* ── Approval Interstitial ── */}
              {isApproval && (
                <ApprovalPanel
                  toolLabel={toolLabel}
                  toolName={toolCall.name}
                  toolCallId={toolCall.id}
                  approvalArgs={toolCall.approvalArgs}
                  args={toolCall.args}
                  onApprove={onApprove}
                  onReject={onReject}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
