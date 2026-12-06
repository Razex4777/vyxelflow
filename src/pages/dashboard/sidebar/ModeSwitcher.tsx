import { useState, useRef, useEffect, useId } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronsUpDown } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { SidebarTooltip } from './SidebarTooltip';

export type AppMode = 'core' | 'protocols' | 'studio';

interface ModeSwitcherProps {
  currentMode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  isCollapsed: boolean;
}

const MODES = [
  {
    id: 'core' as AppMode,
    name: 'Vyxel Flow',
    desc: 'Core dashboard & integrations',
    gradient: 'from-[#4F46E5] to-[#7C3AED]',
    orbColor: 'bg-[#6366F1]'
  },
  {
    id: 'protocols' as AppMode,
    name: 'Protocols',
    desc: 'Automation, moderation & guards',
    gradient: 'from-[#10B981] to-[#06B6D4]',
    orbColor: 'bg-[#10B981]'
  },
  {
    id: 'studio' as AppMode,
    name: 'Studio',
    desc: 'Content engine — plan, create, publish',
    gradient: 'from-[#F59E0B] to-[#EF4444]',
    orbColor: 'bg-[#F59E0B]'
  }
];

export const ModeSwitcher = ({ currentMode, onChangeMode, isCollapsed }: ModeSwitcherProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const activeMode = MODES.find((m) => m.id === currentMode) || MODES[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  if (isCollapsed) {
    // Cycle through modes on click: core → protocols → studio → core
    const nextMode: AppMode =
      currentMode === 'core' ? 'protocols' :
      currentMode === 'protocols' ? 'studio' : 'core';
    return (
      <div className="px-2 py-3 border-b border-white/[0.04] flex justify-center">
        <button
          onClick={() => onChangeMode(nextMode)}
          className={cn(
            "group w-9 h-9 rounded-lg flex items-center justify-center transition-all relative",
            "bg-[#111] border border-white/[0.1] hover:border-white/[0.2]",
            "hover:bg-[#1a1a1a]"
          )}
        >
          <div className={cn(
            "w-4 h-4 rounded-full bg-gradient-to-br",
            activeMode.gradient,
            "shadow-[inset_0px_1px_2px_rgba(255,255,255,0.4)]"
          )} />
          <SidebarTooltip>{`Switch to ${MODES.find(m => m.id === nextMode)?.name} Mode`}</SidebarTooltip>
        </button>
      </div>
    );
  }

  return (
    <div className="px-3 py-3 border-b border-white/[0.04] relative z-[100]" ref={containerRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((v) => !v)}
        className={cn(
          "w-full flex items-center justify-between px-3 py-2 rounded-xl transition-all duration-300",
          "bg-gradient-to-br from-[#1d1e26] to-[#0a0f16] border border-white/[0.08] shadow-sm",
          "hover:from-[#2a2b36] hover:to-[#15161c] hover:border-white/[0.12]",
          isOpen && "from-[#2a2b36] to-[#15161c] border-white/[0.15]"
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={cn(
            "w-5 h-5 rounded-full flex items-center justify-center shrink-0 overflow-hidden",
            "bg-[#111] shadow-[inset_0px_1px_1px_rgba(0,0,0,0.5)] border border-white/[0.05]"
          )}>
             <div className={cn(
               "w-3 h-3 rounded-full bg-gradient-to-br",
               activeMode.gradient,
               "shadow-[inset_0px_1px_1px_rgba(255,255,255,0.4),_0px_0px_6px_rgba(0,0,0,0.4)]"
             )} />
          </div>
          <span className="text-[13px] font-semibold text-[#E9E9EB] truncate tracking-tight pt-0.5">
            {activeMode.name}
          </span>
        </div>
        <ChevronsUpDown className="w-3.5 h-3.5 text-[#8E8E93]" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            id={panelId}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 4, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute left-3 right-3 z-[105] rounded-xl border border-white/[0.08] bg-gradient-to-br from-[#1d1e26] via-[#15161c] to-[#0a0f16] shadow-2xl overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.6)]"
          >
            {MODES.map((mode, index) => (
              <button
                key={mode.id}
                onClick={() => {
                  if (currentMode !== mode.id) {
                    onChangeMode(mode.id);
                  }
                  setIsOpen(false);
                }}
                className={cn(
                  "w-full flex items-center gap-3.5 px-3.5 py-3 transition-colors text-left",
                  "hover:bg-white/[0.04]",
                  currentMode === mode.id && "bg-white/[0.06]",
                  index !== MODES.length - 1 && "border-b border-white/[0.04]"
                )}
              >
                <div className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center shrink-0 overflow-hidden",
                  "bg-black/40 shadow-[inset_0px_1px_2px_rgba(0,0,0,0.5)] border border-white/[0.03]"
                )}>
                   <div className={cn(
                     "w-3.5 h-3.5 rounded-full bg-gradient-to-br",
                     mode.gradient,
                     "shadow-[inset_0px_1px_1px_rgba(255,255,255,0.3)]"
                   )} />
                </div>
                <div className="flex flex-col flex-1 min-w-0 pb-0.5">
                  <span className={cn(
                    "text-[13px] font-semibold truncate tracking-tight leading-tight",
                    currentMode === mode.id ? "text-white" : "text-[#E9E9EB]"
                  )}>
                    {mode.name}
                  </span>
                  <span className="text-[11px] font-medium text-[#8E8E93] truncate mt-0.5 leading-tight">
                    {mode.desc}
                  </span>
                </div>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
