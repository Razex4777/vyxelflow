/**
 * AgentHeader — Panel header with status indicator and expand button
 *
 * Shows agent identity (with Vyxel logo), current status
 * (thinking/streaming/tool_calling), expand-to-fullscreen button,
 * and close button.
 */

import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Maximize2, Trash2, Bug, Square, ChevronDown, Check, Bot, ShieldCheck, MessageSquare } from 'lucide-react';
import { Player } from '@lottiefiles/react-lottie-player';
import { type AgentStatus, AGENT_MODELS } from '../types';
import type { LiveCallStatus } from '../services/live-client';
import type { DirectorStatus } from '../director';
import { cn } from '../../../../utils/cn';
import { AGENT_LOTTIE } from '../../../../utils/constants';
import { LiveCallButton } from './LiveCallButton';

const VYXEL_LOGO_URL = import.meta.env.VITE_LOGO_URL || '/vyxel-logo-transparent.webp';

const STATUS_DOT: Record<AgentStatus, string> = {
  idle: 'bg-emerald-400',
  thinking: 'bg-amber-400 animate-pulse',
  loading_skills: 'bg-teal-400 animate-pulse',
  streaming: 'bg-blue-400 animate-pulse',
  tool_calling: 'bg-purple-400 animate-pulse',
  hiring_subagents: 'bg-pink-400 animate-pulse',
  awaiting_subagents: 'bg-indigo-400 animate-pulse',
  awaiting_user: 'bg-amber-400 animate-pulse',
  requires_approval: 'bg-orange-400 animate-pulse',
  requires_setup: 'bg-orange-400 animate-pulse',
  error: 'bg-red-400',
  waiting: 'bg-cyan-400 animate-pulse',
};

const STATUS_TEXT: Record<AgentStatus, string> = {
  idle: 'Online',
  thinking: 'Thinking...',
  loading_skills: 'Loading skills...',
  streaming: 'Writing...',
  tool_calling: 'Running tools...',
  hiring_subagents: 'Hiring subagents...',
  awaiting_subagents: 'Waiting for subagents...',
  awaiting_user: 'Waiting for you...',
  requires_approval: 'Awaiting approval...',
  requires_setup: 'Connect provider...',
  error: 'Error',
  waiting: 'Waiting...',
};

interface AgentHeaderProps {
  onClose: () => void;
  onClearHistory?: () => void;
  onStop?: () => void;
  status: AgentStatus;
  isFullScreen?: boolean;
  onToggleDebug?: () => void;
  isDebugOpen?: boolean;
  liveCallStatus?: LiveCallStatus;
  onLiveCallToggle?: () => void;
  voiceEnabled?: boolean;
  onToggleVoice?: () => void;
  activeSubagentCount?: number;
  /** Chat ↔ Director mode. When provided, a segmented toggle appears. */
  mode?: 'chat' | 'director';
  onModeChange?: (mode: 'chat' | 'director') => void;
  /** Live Director state for the selected page (on/off, reviewing, next-run). */
  directorStatus?: DirectorStatus;
}

export const AgentHeader = ({
  onClose,
  onClearHistory,
  onStop,
  status,
  isFullScreen,
  onToggleDebug,
  isDebugOpen,
  liveCallStatus,
  onLiveCallToggle,
  activeSubagentCount = 0,
  mode,
  onModeChange,
  directorStatus,
}: AgentHeaderProps) => {
  const navigate = useNavigate();
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(event.target as Node)) {
        setIsModelMenuOpen(false);
      }
    };
    if (isModelMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isModelMenuOpen]);

  const handleExpand = () => {
    navigate('/dashboard/agent');
  };

  return (
    <div className="h-14 px-2.5 sm:px-4 flex items-center justify-between border-b border-white/[0.08] flex-shrink-0 gap-1 relative z-[40]">
      {/* Left: Icon + Status */}
      <div className="flex items-center gap-2 min-w-0 shrink">
        <div className="h-8 w-8 rounded-xl bg-blue-600/15 border border-blue-500/25 flex items-center justify-center relative overflow-hidden shrink-0">
          {VYXEL_LOGO_URL ? (
            <img
              src={VYXEL_LOGO_URL}
              alt="Vyxel"
              className="w-4 h-4 object-contain"
              loading="eager"
            />
          ) : (
            <span className="text-xs font-bold text-blue-400">AI</span>
          )}
        </div>
        <div className="min-w-0 hidden sm:block">
          <div className="text-sm font-semibold text-zinc-100 truncate leading-tight">Vyxel</div>
          <AnimatePresence mode="wait">
            <motion.div
              key={status}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.15 }}
              className="text-[11px] text-zinc-500 truncate flex items-center gap-1"
            >
              <div className="w-3 h-3 flex items-center justify-center shrink-0">
                <Player
                  autoplay
                  loop
                  src={status === 'tool_calling' ? AGENT_LOTTIE.runningTools : (AGENT_LOTTIE as any)[status] || AGENT_LOTTIE.idle}
                  style={{ height: '100%', width: '100%', opacity: 0.8 }}
                />
              </div>
              <span className="truncate">{STATUS_TEXT[status]}</span>
            </motion.div>
          </AnimatePresence>
        </div>
        {/* Compact status for narrow widths */}
        <div className="sm:hidden flex items-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={status}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-1"
            >
              <div className="w-3 h-3 flex items-center justify-center shrink-0">
                <Player
                  autoplay
                  loop
                  src={status === 'tool_calling' ? AGENT_LOTTIE.runningTools : (AGENT_LOTTIE as any)[status] || AGENT_LOTTIE.idle}
                  style={{ height: '100%', width: '100%', opacity: 0.8 }}
                />
              </div>
              <span className="text-[10px] text-zinc-500 truncate max-w-[60px]">{STATUS_TEXT[status]}</span>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Center: Chat ↔ Director mode toggle + live Director status */}
      {onModeChange && (
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
            {(['chat', 'director'] as const).map((m) => {
              const active = (mode ?? 'chat') === m;
              const showDot = m === 'director' && directorStatus?.enabled;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onModeChange(m)}
                  className={cn(
                    'relative flex items-center gap-1 h-6 px-2 rounded-lg text-[10px] font-bold transition-colors cursor-pointer',
                    active
                      ? m === 'director'
                        ? 'bg-[#c5f04a]/20 text-[#c5f04a]'
                        : 'bg-white/[0.1] text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-300',
                  )}
                  aria-pressed={active}
                  aria-label={m === 'director' ? 'Director mode' : 'Chat mode'}
                  title={m === 'director' ? 'Director mode' : 'Chat mode'}
                >
                  {m === 'director' ? <ShieldCheck className="w-3 h-3" /> : <MessageSquare className="w-3 h-3" />}
                  <span className="hidden sm:inline font-orbitron uppercase tracking-wider">{m}</span>
                  {showDot && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                      {directorStatus.running && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c5f04a] opacity-70" />}
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#c5f04a]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Live status chip (hidden on mobile) — reviewing / next-run */}
          {directorStatus?.enabled && (
            <div className={cn(
              'hidden md:flex items-center gap-1.5 h-6 pl-1.5 pr-2 rounded-lg border text-[10px] font-semibold',
              directorStatus.running
                ? 'bg-[#c5f04a]/10 border-[#c5f04a]/25 text-[#c5f04a]'
                : 'bg-white/[0.03] border-white/[0.07] text-neutral-400',
            )}>
              <span className="relative flex h-2 w-2">
                {directorStatus.running && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c5f04a] opacity-70" />}
                <span className={cn('relative inline-flex h-2 w-2 rounded-full', directorStatus.running ? 'bg-[#c5f04a]' : 'bg-[#c5f04a]/60')} />
              </span>
              {directorStatus.running ? 'Reviewing…' : `Review ${directorStatus.nextRunLabel}`}
            </div>
          )}
        </div>
      )}

      {/* Right: Action buttons */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        {/* Model Selector (Removed) */}

        {/* Active subagents badge */}
        <AnimatePresence>
          {activeSubagentCount > 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8, width: 0 }}
              animate={{ opacity: 1, scale: 1, width: 'auto' }}
              exit={{ opacity: 0, scale: 0.8, width: 0 }}
              transition={{ duration: 0.2 }}
              className="group flex items-center gap-1 h-8 px-2 rounded-lg bg-blue-500/10 border border-blue-500/20 mr-0.5 relative"
            >
              <span className="flex items-center gap-1">
                <span className="relative flex h-3.5 w-3.5 items-center justify-center">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-25" />
                  <Bot className="relative w-3 h-3 text-blue-400" />
                </span>
                <span className="text-[10px] font-semibold text-blue-400 tabular-nums">
                  {activeSubagentCount}
                </span>
              </span>
              <span className="kb-tooltip kb-tooltip-bottom">{`${activeSubagentCount} subagent${activeSubagentCount > 1 ? 's' : ''} running`}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Debug toggle */}
        {onToggleDebug && (
          <button
            type="button"
            onClick={onToggleDebug}
            className={cn(
              'group h-8 w-8 rounded-lg flex items-center justify-center border transition-colors duration-150 relative',
              isDebugOpen
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                : 'bg-white/[0.05] border-white/[0.08] text-zinc-500 hover:bg-amber-500/10 hover:text-amber-400 hover:border-amber-500/20'
            )}
            aria-label="Toggle debug panel"
          >
            <Bug className="w-3.5 h-3.5 pointer-events-none" />
            <span className="kb-tooltip kb-tooltip-bottom">Debug panel</span>
          </button>
        )}

        {/* Voice call button */}
        {onLiveCallToggle && (
          <LiveCallButton
            status={liveCallStatus || 'idle'}
            onClick={onLiveCallToggle}
          />
        )}

        {/* Clear history */}
        {onClearHistory && (
          <button
            type="button"
            onClick={onClearHistory}
            className={cn(
              'group h-8 w-8 rounded-lg flex items-center justify-center border transition-colors duration-150 relative',
              'bg-white/[0.05] border-white/[0.08] text-zinc-500',
              'hover:bg-red-600/10 hover:text-red-400 hover:border-red-500/20',
            )}
            aria-label="Clear conversation"
          >
            <Trash2 className="w-3.5 h-3.5 pointer-events-none" />
            <span className="kb-tooltip kb-tooltip-bottom">Clear history</span>
          </button>
        )}

        {/* Stop generation */}
        {onStop && ['streaming', 'thinking', 'tool_calling', 'loading_skills', 'waiting'].includes(status) && (
          <button
            type="button"
            onClick={onStop}
            className={cn(
              'group h-8 w-8 rounded-lg flex items-center justify-center border transition-colors duration-150 relative',
              'bg-white/[0.05] border-white/[0.08] text-rose-500',
              'hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/20',
            )}
            aria-label="Stop generation"
          >
            <Square className="w-3.5 h-3.5 fill-current pointer-events-none" />
            <span className="kb-tooltip kb-tooltip-bottom">Stop generation</span>
          </button>
        )}

        {/* Expand to fullscreen */}
        {!isFullScreen && (
          <button
            type="button"
            onClick={handleExpand}
            className={cn(
              'group h-8 w-8 rounded-lg flex items-center justify-center border transition-colors duration-150 relative',
              'bg-white/[0.05] border-white/[0.08] text-zinc-400',
              'hover:bg-white/[0.08] hover:text-zinc-200',
            )}
            aria-label="Expand to full screen"
          >
            <Maximize2 className="w-3.5 h-3.5 pointer-events-none" />
            <span className="kb-tooltip kb-tooltip-bottom">Expand</span>
          </button>
        )}
      </div>
    </div>
  );
};
