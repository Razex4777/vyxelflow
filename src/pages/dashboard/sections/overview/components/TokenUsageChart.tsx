import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TrendingUp, TrendingDown, Cpu, Loader2 } from 'lucide-react';
import { Card } from '../../../../../global/components/ui';
import { useTokenUsageChart } from './useTokenUsageChart';
import type { Period } from './useAiMessagesChart';

/* ─── Constants ─────────────────────────────────────────── */

const INPUT_COLOR = '#8b5cf6'; // Indigo
const OUTPUT_COLOR = '#c5f04a'; // Lime Green

// Shared skeleton for when charts are loading
const RingSkeleton = ({ label, color }: { label: string, color: string }) => (
  <div className="relative overflow-hidden p-5 sm:p-6 bg-gradient-to-b from-[#1c1d24] to-[#121319] border border-white/[0.05] rounded-2xl flex flex-col items-center justify-center aspect-square min-h-[260px] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05),0_8px_24px_-8px_rgba(0,0,0,0.5)]">
    <motion.div
      initial={{ opacity: 0.5 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 1, repeat: Infinity, repeatType: "reverse" }}
      className="relative w-36 h-36 sm:w-40 sm:h-40 flex items-center justify-center"
    >
      <div className="absolute inset-0 rounded-full border-[10px] border-[#000000]/40 shadow-[inset_0_4px_8px_rgba(0,0,0,0.6)]" />
      <div className="absolute inset-0 rounded-full border-[10px] border-t-transparent border-r-transparent animate-spin" style={{ borderColor: `${color}40`, animationDuration: '3s' }} />
      <div className="flex flex-col items-center gap-2 z-10">
        <div className="w-16 h-6 rounded-md bg-white/[0.05]" />
        <div className="w-10 h-3 rounded-md bg-white/[0.03]" />
      </div>
    </motion.div>
    <div className="mt-4 flex flex-col items-center gap-2">
      <div className="w-16 h-4 rounded-md bg-white/[0.05]" />
      <div className="w-20 h-3 rounded-md bg-white/[0.03]" />
    </div>
  </div>
);

/* ─── Helpers ───────────────────────────────────────────── */

function formatTokenCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

/* ─── Single Ring Card ──────────────────────────────────── */

interface RingCardProps {
  label: string;
  color: string;
  value: number;
  total: number;
  changePercent: number | null;
  loading: boolean;
  hasInitiallyLoaded: boolean;
  isUpdating: boolean;
  delay: number;
}

const RingCard = ({
  label, color, value, total, changePercent,
  loading, hasInitiallyLoaded, isUpdating, delay,
}: RingCardProps) => {
  const [mounted, setMounted] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (!hasInitiallyLoaded) {
      timer = setTimeout(() => setMounted(true), 80 + delay);
    } else {
      setMounted(false);
      timer = setTimeout(() => setMounted(true), 50);
    }
    return () => clearTimeout(timer);
  }, [delay, value, hasInitiallyLoaded]);

  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = mounted ? circumference * (1 - pct / 100) : circumference;

  const showChange = changePercent !== null;
  const isUp = (changePercent ?? 0) >= 0;

  return (
    <Card className="relative overflow-hidden p-5 sm:p-6 bg-gradient-to-b from-[#1c1d24] to-[#121319] border border-white/[0.05] rounded-2xl flex flex-col items-center justify-center aspect-square min-h-[260px] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05),0_8px_24px_-8px_rgba(0,0,0,0.5)] group transition-all duration-500"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        transformStyle: 'preserve-3d',
        perspective: '1000px',
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
        boxShadow: hovered 
          ? 'inset 0 1px 0 0 rgba(255,255,255,0.08), 0 12px 32px -8px rgba(0,0,0,0.6)' 
          : 'inset 0 1px 0 0 rgba(255,255,255,0.05), 0 8px 24px -8px rgba(0,0,0,0.5)'
      }}
    >
      {/* Realtime flash */}
      <AnimatePresence>
        {isUpdating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="absolute inset-0 pointer-events-none z-10 rounded-2xl mix-blend-overlay"
            style={{ backgroundColor: color }}
          />
        )}
      </AnimatePresence>

      {/* Ring chart */}
      <div className="relative z-10" style={{ transformStyle: 'preserve-3d' }}>
        {!hasInitiallyLoaded && loading ? (
           <div className="w-36 h-36 sm:w-40 sm:h-40 flex items-center justify-center">
             <Loader2 className="w-8 h-8 animate-spin" style={{ color, opacity: 0.5 }} />
           </div>
        ) : total === 0 ? (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            className="w-36 h-36 sm:w-40 sm:h-40 flex flex-col items-center justify-center gap-3 relative"
            style={{ transformStyle: 'preserve-3d' }}
          >
            <div className="absolute inset-0 rounded-full border-[12px] border-[#000000]/40 shadow-[inset_0_4px_8px_rgba(0,0,0,0.6),0_1px_2px_rgba(255,255,255,0.05)]" />
            <div className="w-12 h-12 rounded-full bg-gradient-to-b from-white/[0.05] to-transparent border border-white/[0.05] flex items-center justify-center shadow-[inset_0_1px_1px_rgba(255,255,255,0.1),0_4px_12px_rgba(0,0,0,0.5)] z-10" style={{ transform: 'translateZ(20px)' }}>
              <Cpu className="w-5 h-5 text-zinc-500 drop-shadow-md" />
            </div>
            <p className="text-[11px] text-zinc-500 font-bold uppercase tracking-wider z-10" style={{ transform: 'translateZ(10px)' }}>No Data</p>
          </motion.div>
        ) : (
          <div className="relative flex items-center justify-center w-36 h-36 sm:w-40 sm:h-40" style={{ transformStyle: 'preserve-3d' }}>
            <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full drop-shadow-2xl overflow-visible">
              <defs>
                <linearGradient id={`grad-${label}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={color} stopOpacity="1" />
                  <stop offset="100%" stopColor={color} stopOpacity="0.6" />
                </linearGradient>
                <filter id={`inset-shadow-${label}`}>
                  <feOffset dx="0" dy="2" />
                  <feGaussianBlur stdDeviation="3" result="offset-blur" />
                  <feComposite operator="out" in="SourceGraphic" in2="offset-blur" result="inverse" />
                  <feFlood floodColor="black" floodOpacity="0.8" result="color" />
                  <feComposite operator="in" in="color" in2="inverse" result="shadow" />
                  <feComposite operator="over" in="shadow" in2="SourceGraphic" />
                </filter>
                <filter id={`drop-shadow-${label}`} x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#000" floodOpacity="0.6" />
                </filter>
              </defs>

              <g transform="rotate(-90 100 100)">
                {/* 3D Groove track */}
                <circle
                  cx="100" cy="100" r={radius}
                  fill="none" stroke="#000000" strokeWidth="16" opacity="0.4"
                  filter={`url(#inset-shadow-${label})`}
                />
                <circle
                  cx="100" cy="100" r={radius}
                  fill="none" stroke="white" strokeWidth="1" opacity="0.05"
                />
                
                {/* Active arc */}
                <circle
                  cx="100" cy="100" r={radius}
                  fill="none"
                  stroke={`url(#grad-${label})`}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={targetOffset}
                  filter={`url(#drop-shadow-${label})`}
                  style={{
                    transition: `stroke-dashoffset 1.5s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms`,
                  }}
                />
              </g>
            </svg>
            
            {/* Center value */}
            <div className="flex flex-col items-center justify-center relative z-10 text-center" style={{ transform: 'translateZ(30px)' }}>
              <motion.span 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: mounted ? 1 : 0.8, opacity: mounted ? 1 : 0 }}
                transition={{ duration: 0.6, delay: (delay / 1000) + 0.2 }}
                className="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white to-zinc-400 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] tracking-tight"
              >
                {formatTokenCount(value)}
              </motion.span>
              <span className="text-[10px] sm:text-[11px] font-bold text-zinc-400 uppercase tracking-[0.2em] mt-1 drop-shadow-md">
                {label}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom info */}
      <div className="mt-5 flex flex-col items-center gap-2 relative z-10 h-[40px] justify-end" style={{ transform: 'translateZ(20px)' }}>
        {hasInitiallyLoaded && !loading && total > 0 ? (
          <>
            {showChange && (
              <motion.span
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.2),0_4px_8px_rgba(0,0,0,0.4)] border-t border-b-0 border-l-0 border-r-0 ${
                  isUp
                    ? 'text-emerald-300 bg-gradient-to-b from-emerald-500/20 to-emerald-500/5 border-emerald-400/30'
                    : 'text-red-300 bg-gradient-to-b from-red-500/20 to-red-500/5 border-red-400/30'
                }`}
              >
                {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {isUp ? '+' : ''}{changePercent}%
              </motion.span>
            )}
            <span className="text-[11px] text-zinc-400 font-semibold uppercase tracking-wider drop-shadow-sm">
              {pct}% <span className="text-zinc-500">of total</span>
            </span>
          </>
        ) : null}
      </div>
    </Card>
  );
};

/* ─── Main Component ────────────────────────────────────── */

interface TokenUsageChartProps {
  period: Period;
}

export const TokenUsageChart = ({ period }: TokenUsageChartProps) => {
  const { data, loading, isUpdating } = useTokenUsageChart(period);
  const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);

  useEffect(() => {
    if (!loading) setHasInitiallyLoaded(true);
  }, [loading]);

  return (
    <div className="grid grid-cols-2 gap-4">
      {(!hasInitiallyLoaded && loading) ? (
        <>
          <RingSkeleton label="Input" color={INPUT_COLOR} />
          <RingSkeleton label="Output" color={OUTPUT_COLOR} />
        </>
      ) : (
        <>
          <RingCard
            label="Input"
            color={INPUT_COLOR}
            value={data.totalInput}
            total={data.totalTokens}
            changePercent={data.changePercentInput}
            loading={loading}
            hasInitiallyLoaded={hasInitiallyLoaded}
            isUpdating={isUpdating}
            delay={0}
          />
          <RingCard
            label="Output"
            color={OUTPUT_COLOR}
            value={data.totalOutput}
            total={data.totalTokens}
            changePercent={data.changePercentOutput}
            loading={loading}
            hasInitiallyLoaded={hasInitiallyLoaded}
            isUpdating={isUpdating}
            delay={150}
          />
        </>
      )}
    </div>
  );
};

