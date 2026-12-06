import { motion } from 'framer-motion';
import { Sliders, Activity, Sparkles } from 'lucide-react';
import { cn } from '../../../../../../../utils/cn';

interface PageHeaderProps {
  isActive: boolean;
  pageName: string | null;
}

/* ─── Welcome-style banner with AI brain badges ──────────── */

export const PageHeader = ({ isActive, pageName }: PageHeaderProps) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="relative rounded-2xl overflow-hidden border border-white/[0.06] bg-[#1a1b23] shadow-[0_2px_24px_-4px_rgba(0,0,0,0.4)]"
    >
      {/* Ambient chartreuse glow */}
      <div className="absolute -top-24 -right-16 w-72 h-72 rounded-full bg-[#c5f04a]/[0.05] blur-[80px] pointer-events-none" />
      <div className="absolute -bottom-24 -left-16 w-60 h-60 rounded-full bg-[#c5f04a]/[0.03] blur-[80px] pointer-events-none" />

      {/* Faint dotted texture */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)',
          backgroundSize: '20px 20px',
        }}
      />

      <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        {/* Left: badges + headline */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#c5f04a]/10 border border-[#c5f04a]/20 text-[10px] font-bold uppercase tracking-widest text-[#c5f04a]">
              <Sliders className="w-3 h-3" />
              General
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[10px] font-semibold uppercase tracking-widest text-neutral-400">
              <Sparkles className="w-3 h-3" />
              AI Brain
            </span>
            {pageName && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.06] text-[10px] font-semibold uppercase tracking-widest text-neutral-500 max-w-[180px] truncate">
                <Activity className="w-3 h-3" />
                {pageName}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-[2rem] font-extrabold text-white tracking-tight leading-tight mb-1.5">
            Configure how your{' '}
            <span className="bg-gradient-to-r from-white via-white to-[#c5f04a]/80 bg-clip-text text-transparent">
              AI thinks
            </span>
          </h1>
          <p className="text-sm sm:text-[15px] text-neutral-400 leading-relaxed max-w-xl">
            Master switch, language, and live system signals — everything that controls the brain at the highest level lives right here.
          </p>
        </div>

        {/* Right: live status pill */}
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 280 }}
          className={cn(
            'flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-xs font-bold uppercase tracking-widest shrink-0',
            isActive
              ? 'bg-emerald-500/[0.08] border-emerald-500/25 text-emerald-300'
              : 'bg-white/[0.03] border-white/[0.08] text-neutral-400'
          )}
          style={{
            boxShadow: isActive
              ? '0 0 24px -8px rgba(52,211,153,0.4)'
              : undefined,
          }}
        >
          <span className="relative flex h-2 w-2">
            {isActive && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={cn(
                'relative inline-flex rounded-full h-2 w-2',
                isActive ? 'bg-emerald-400' : 'bg-neutral-500'
              )}
            />
          </span>
          {isActive ? 'System Active' : 'System Offline'}
        </motion.div>
      </div>
    </motion.div>
  );
};
