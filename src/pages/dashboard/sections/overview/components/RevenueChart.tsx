import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TrendingUp, TrendingDown, BarChart3, Loader2 } from 'lucide-react';
import { Card } from '../../../../../global/components/ui';
import { useAiMessagesChart, type Period } from './useAiMessagesChart';

/* ─── Constants ─────────────────────────────────────────── */

const ACCENT = '#c5f04a';
const BAR_RADIUS = 6;

/* ─── Bar animation ─────────────────────────────────────── */

const barVariants = {
  hidden: { scaleY: 0 },
  show: (i: number) => ({
    scaleY: 1,
    transition: { delay: 0.03 * i, duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] },
  }),
};

/* ─── Skeleton for loading ──────────────────────────────── */

const ChartSkeleton = () => (
  <div className="h-[220px] flex items-end justify-between gap-2 px-1 relative w-full mt-4">
    {/* Grid lines skeleton */}
    <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-20">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="w-full h-px bg-white/[0.08]" />
      ))}
    </div>
    {Array.from({ length: 14 }).map((_, i) => (
      <motion.div
        key={i}
        initial={{ height: '5%' }}
        animate={{ height: [`${20 + Math.random() * 20}%`, `${60 + Math.random() * 40}%`, `${20 + Math.random() * 20}%`] }}
        transition={{
          duration: 2,
          repeat: Infinity,
          ease: "easeInOut",
          delay: i * 0.1,
        }}
        className="flex-1 rounded-t-md bg-gradient-to-t from-white/[0.02] to-white/[0.08] relative overflow-hidden"
      >
        <div className="absolute inset-0 bg-gradient-to-t from-transparent via-white/[0.1] to-transparent animate-shimmer" style={{ backgroundSize: '100% 200%' }} />
      </motion.div>
    ))}
  </div>
);

/* ─── Component ─────────────────────────────────────────── */

interface RevenueChartProps {
  period: Period;
}

export const RevenueChart = ({ period }: RevenueChartProps) => {
  const { data, loading, isUpdating } = useAiMessagesChart(period);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = data.peak || 1;
  const hasData = data.points.some((p) => p.value > 0);
  // Cap visible axis labels at ~12 so dense periods (24H/1M) fit without scrolling
  const labelStep = Math.max(1, Math.ceil(data.points.length / 12));

  /* Change badge */
  const showChange = data.changePercent !== null;
  const isUp = (data.changePercent ?? 0) >= 0;

  return (
    <Card className="p-5 sm:p-6 bg-[#121319] border-white/[0.04] relative overflow-hidden group shadow-2xl">
      {/* Dynamic ambient background */}
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/[0.02] via-transparent to-[#c5f04a]/[0.02] pointer-events-none" />
      <div className="absolute -top-40 -right-40 w-80 h-80 bg-[#c5f04a]/[0.05] rounded-full blur-[80px] pointer-events-none transition-opacity duration-700 opacity-50 group-hover:opacity-100" />

      {/* Realtime update flash effect */}
      <AnimatePresence>
        {isUpdating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.15, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="absolute inset-0 pointer-events-none z-10"
            style={{ backgroundColor: ACCENT }}
          />
        )}
      </AnimatePresence>

      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-3 mb-8 relative z-10">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-8 h-8 rounded-lg bg-white/[0.03] border border-white/[0.05] flex items-center justify-center shadow-inner">
              <BarChart3 className="w-4 h-4 text-zinc-300" />
            </div>
            <h3 className="text-[16px] font-bold text-white tracking-wide truncate">AI Response Analytics</h3>

            {/* Real % change badge */}
            {showChange && !loading && (
              <motion.span
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 shadow-sm backdrop-blur-md border ${
                  isUp
                    ? 'text-emerald-400 bg-emerald-500/[0.08] border-emerald-500/20'
                    : 'text-red-400 bg-red-500/[0.08] border-red-500/20'
                }`}
              >
                {isUp ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {isUp ? '+' : ''}{data.changePercent}%
              </motion.span>
            )}

            {loading && (
              <Loader2 className="w-4 h-4 text-zinc-500 animate-spin shrink-0" />
            )}
          </div>
          <p className="text-[13px] text-zinc-500 font-medium truncate ml-11">{data.subtitle}</p>
        </div>
      </div>

      {/* ── Chart area ── */}
      <div className="relative z-10">
        {loading ? (
          <ChartSkeleton />
        ) : !hasData ? (
          /* Empty state */
          <motion.div 
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="h-[220px] flex flex-col items-center justify-center gap-4 border border-dashed border-white/[0.05] rounded-2xl bg-white/[0.01]"
          >
            <div className="relative">
              <div className="absolute inset-0 bg-[#c5f04a] blur-xl opacity-10 rounded-full" />
              <div className="w-14 h-14 rounded-2xl bg-[#1a1b23] border border-white/[0.08] flex items-center justify-center relative z-10 shadow-xl">
                <BarChart3 className="w-6 h-6 text-zinc-500" />
              </div>
            </div>
            <div className="text-center">
              <p className="text-[15px] text-zinc-300 font-semibold tracking-wide">No data to display yet</p>
              <p className="text-[13px] text-zinc-500 mt-1 max-w-[200px] leading-relaxed">AI responses will appear here once your bot begins chatting.</p>
            </div>
          </motion.div>
        ) : (
          /* Bar chart — static width, all points always fit (no horizontal scroll) */
          <div className="-mx-2 px-2 pt-12 -mt-12 pb-2 relative">
            {/* Background Grid Lines */}
            <div className="absolute inset-0 pt-12 pb-8 px-2 flex flex-col justify-between pointer-events-none opacity-[0.03] z-0">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="w-full h-px bg-white" />
              ))}
            </div>

            <div
              className={`flex items-end justify-between relative z-10 w-full ${data.points.length > 16 ? 'gap-px sm:gap-1' : 'gap-1 sm:gap-2'}`}
              style={{ height: '240px' }}
              role="img"
              aria-label="AI Response analytics bar chart"
            >
              <AnimatePresence>
                {data.points.map((pt, i) => {
                  const isPeak = pt.value === maxVal && pt.value > 0;
                  const barH = Math.max(Math.round((pt.value / maxVal) * 200), pt.value > 0 ? 6 : 0);
                  const isHovered = hoveredIdx === i;
                  // Thin out axis labels when bars are dense so they never collide
                  // (peak + hovered labels always show; tooltip covers the rest).
                  const showLabel = i % labelStep === 0 || isPeak || isHovered;

                  return (
                    <div
                      key={`${period}-${i}`}
                      className="flex-1 min-w-0 flex flex-col items-center justify-end gap-2.5 group/bar cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      {/* Bar + tooltip container */}
                      <div className="relative flex items-end justify-center w-full max-w-[48px]" style={{ height: '200px' }}>
                        <motion.div
                          custom={i}
                          variants={barVariants}
                          initial="hidden"
                          animate="show"
                          className="w-full origin-bottom relative overflow-hidden transition-all duration-300 backdrop-blur-sm"
                          style={{
                            height: `${barH}px`,
                            borderRadius: `${BAR_RADIUS}px ${BAR_RADIUS}px 4px 4px`,
                            background: isPeak 
                              ? `linear-gradient(180deg, ${ACCENT} 0%, ${ACCENT}cc 100%)` 
                              : isHovered 
                                ? 'linear-gradient(180deg, #4b4c56 0%, #2f303a 100%)' 
                                : 'linear-gradient(180deg, #2a2b33 0%, #1e1f26 100%)',
                            boxShadow: isPeak 
                              ? `0 -4px 24px -2px ${ACCENT}60, 0 4px 12px -2px rgba(0,0,0,0.5) inset, 0 1px 1px rgba(255,255,255,0.4) inset` 
                              : isHovered 
                                ? '0 -4px 16px -4px rgba(255,255,255,0.1), 0 1px 1px rgba(255,255,255,0.1) inset'
                                : '0 1px 1px rgba(255,255,255,0.03) inset',
                            border: isPeak ? 'none' : '1px solid rgba(255,255,255,0.02)'
                          }}
                        >
                          {/* Inner gradient shine */}
                          <div
                            className="absolute inset-0 transition-opacity duration-300"
                            style={{
                              background: 'linear-gradient(to bottom, rgba(255,255,255,0.2) 0%, transparent 40%)',
                              opacity: isHovered || isPeak ? 1 : 0,
                            }}
                          />
                        </motion.div>

                        {/* Hover Highlight Pillar */}
                        <div 
                          className="absolute bottom-0 w-[140%] h-[200px] pointer-events-none transition-all duration-300 -z-10"
                          style={{
                            background: `linear-gradient(to top, transparent, ${isPeak ? ACCENT : '#ffffff'}08)`,
                            opacity: isHovered ? 1 : 0,
                            filter: 'blur(8px)',
                            transform: isHovered ? 'scaleY(1)' : 'scaleY(0.8)',
                            transformOrigin: 'bottom'
                          }}
                        />

                        {/* Tooltip */}
                        <div
                          className="absolute -top-14 left-1/2 -translate-x-1/2 pointer-events-none z-30 transition-all duration-300 ease-out"
                          style={{ 
                            opacity: isHovered ? 1 : 0, 
                            transform: `translateX(-50%) translateY(${isHovered ? 0 : 8}px) scale(${isHovered ? 1 : 0.95})` 
                          }}
                        >
                          <div className="px-3.5 py-2 rounded-xl text-[12px] font-bold bg-[#ffffff] text-[#0a0b0d] shadow-[0_8px_32px_-4px_rgba(0,0,0,0.5)] whitespace-nowrap border border-white/20 backdrop-blur-xl relative">
                            <div className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: isPeak ? ACCENT : '#0a0b0d' }} />
                              {pt.value.toLocaleString()}
                            </div>
                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-[6px] border-transparent border-t-[#ffffff]" />
                          </div>
                        </div>
                      </div>

                      {/* Label — thinned when dense; invisible ones keep their slot so bars stay aligned */}
                      <span
                        className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wide w-full text-center whitespace-nowrap transition-colors duration-300"
                        style={{
                          color: isPeak ? ACCENT : isHovered ? '#e4e4e7' : '#52525b',
                          opacity: showLabel ? 1 : 0,
                        }}
                        aria-hidden={!showLabel}
                      >
                        {pt.label}
                      </span>
                    </div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* ── Summary footer ── */}
        {hasData && !loading && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="flex items-center gap-6 mt-6 pt-5 border-t border-white/[0.04] relative z-10"
          >
            <div className="flex flex-col">
              <span className="flex items-center gap-1.5 text-[10px] text-zinc-500 uppercase tracking-widest font-bold mb-1">
                <div className="w-1 h-1 rounded-full bg-white/20" /> Total
              </span>
              <p className="text-[17px] text-white font-black tracking-tight">{data.total.toLocaleString()}</p>
            </div>
            <div className="w-px h-8 bg-gradient-to-b from-transparent via-white/[0.08] to-transparent" />
            <div className="flex flex-col">
              <span className="flex items-center gap-1.5 text-[10px] text-zinc-500 uppercase tracking-widest font-bold mb-1">
                <div className="w-1 h-1 rounded-full" style={{ backgroundColor: ACCENT }} /> Peak
              </span>
              <p className="text-[17px] font-black tracking-tight" style={{ color: ACCENT, textShadow: `0 0 12px ${ACCENT}40` }}>{data.peak.toLocaleString()}</p>
            </div>
            <div className="w-px h-8 bg-gradient-to-b from-transparent via-white/[0.08] to-transparent" />
            <div className="flex flex-col">
              <span className="flex items-center gap-1.5 text-[10px] text-zinc-500 uppercase tracking-widest font-bold mb-1">
                <div className="w-1 h-1 rounded-full bg-white/20" /> Avg
              </span>
              <p className="text-[17px] text-zinc-300 font-black tracking-tight">
                {data.points.length > 0
                  ? Math.round(data.total / (data.points.filter((p) => p.value > 0).length || 1)).toLocaleString()
                  : '0'}
              </p>
            </div>
          </motion.div>
        )}
      </div>
    </Card>
  );
};
