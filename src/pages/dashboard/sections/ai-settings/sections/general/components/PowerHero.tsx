import { motion } from 'framer-motion';
import { Power, Pause, Play } from 'lucide-react';
import { cn } from '../../../../../../../utils/cn';

interface PowerHeroProps {
  isActive: boolean;
  onToggle: () => void;
}

/* ─── Master engine card — wide hero with switch + status ─ */

export const PowerHero = ({ isActive, onToggle }: PowerHeroProps) => {
  return (
    <motion.div
      whileHover={{ y: -3, transition: { duration: 0.25, ease: 'easeOut' } }}
      className={cn(
        'relative rounded-2xl overflow-hidden bg-[#1a1b23] border transition-colors duration-300',
        isActive
          ? 'border-[#c5f04a]/[0.18]'
          : 'border-white/[0.06] hover:border-white/[0.12]'
      )}
      style={{
        boxShadow: isActive
          ? '0 0 28px -8px rgba(197,240,74,0.22), 0 4px 40px -8px rgba(197,240,74,0.08)'
          : undefined,
      }}
    >
      {/* Top edge highlight */}
      <div
        className="absolute top-0 left-0 w-full h-px pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.05) 50%, transparent 90%)',
        }}
      />

      {/* Bottom accent bar — only when active */}
      {isActive && (
        <div
          className="absolute bottom-0 left-0 w-full h-0.5 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, transparent 5%, rgba(197,240,74,0.5) 50%, transparent 95%)',
          }}
        />
      )}

      <div className="relative p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center gap-6">
        {/* Icon block */}
        <div
          className={cn(
            'shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center border transition-all duration-300',
            isActive
              ? 'bg-[#c5f04a]/[0.12] border-[#c5f04a]/25 text-[#c5f04a]'
              : 'bg-white/[0.03] border-white/[0.08] text-neutral-500'
          )}
          style={{
            boxShadow: isActive
              ? '0 0 24px -4px rgba(197,240,74,0.3)'
              : undefined,
          }}
        >
          <Power className="w-6 h-6" strokeWidth={2.5} />
        </div>

        {/* Copy */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Engine Power
            </h3>
            <span
              className={cn(
                'text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full',
                isActive
                  ? 'bg-emerald-500/[0.1] text-emerald-300 border border-emerald-500/20'
                  : 'bg-white/[0.04] text-neutral-500 border border-white/[0.08]'
              )}
            >
              {isActive ? 'Live' : 'Paused'}
            </span>
          </div>
          <p className="text-sm text-neutral-400 leading-relaxed max-w-md">
            Controls the central AI processing loop. Disabling this suspends every reply, comment-bridge action, and protocol — instantly.
          </p>
          <div className="flex items-center gap-1.5 mt-3 text-[11px] font-semibold text-neutral-500">
            {isActive ? (
              <>
                <Play className="w-3 h-3 text-[#c5f04a]" />
                <span>Replies running across all connected channels</span>
              </>
            ) : (
              <>
                <Pause className="w-3 h-3 text-amber-400" />
                <span>Bot is silent — incoming messages are queued only</span>
              </>
            )}
          </div>
        </div>

        {/* Switch — refined iOS-style, sized to align with the icon column */}
        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label="Toggle chatbot active state"
          onClick={onToggle}
          className={cn(
            'relative shrink-0 inline-flex items-center w-[60px] h-[34px] rounded-full transition-colors duration-300 outline-none cursor-pointer',
            'focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1a1b23]',
            isActive
              ? 'bg-[#c5f04a] focus-visible:ring-[#c5f04a]/60'
              : 'bg-white/[0.06] border border-white/[0.08] focus-visible:ring-white/30'
          )}
          style={{
            boxShadow: isActive
              ? '0 0 0 1px rgba(197,240,74,0.6), 0 0 24px -4px rgba(197,240,74,0.45), inset 0 1px 1px rgba(255,255,255,0.25)'
              : 'inset 0 1px 2px rgba(0,0,0,0.35)',
          }}
        >
          <motion.span
            animate={{ x: isActive ? 28 : 2 }}
            transition={{ type: 'spring', stiffness: 600, damping: 32 }}
            className={cn(
              'absolute top-[4px] left-0 w-[26px] h-[26px] rounded-full transition-colors duration-200',
              isActive ? 'bg-[#0a0b0d]' : 'bg-neutral-300'
            )}
            style={{
              boxShadow: isActive
                ? '0 2px 6px rgba(0,0,0,0.5), 0 0 0 1px rgba(0,0,0,0.4)'
                : '0 1px 3px rgba(0,0,0,0.4), 0 0 0 1px rgba(0,0,0,0.15)',
            }}
          />
        </button>
      </div>
    </motion.div>
  );
};
