import { useId, useState, useEffect } from 'react';
import { motion, AnimatePresence, useSpring, useTransform } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../../../../global/components/ui';
import { Clock, Cpu, Infinity } from 'lucide-react';
import { useUsageQuota } from './useUsageQuota';

/* ─── Helpers ───────────────────────────────────────────── */

/** Format large token numbers: 1,234 → 1.2K, 1,234,567 → 1.2M */
function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

/** Animated number component */
function AnimatedNumber({ value, format = formatTokens }: { value: number; format?: (n: number) => string }) {
  const spring = useSpring(0, { stiffness: 100, damping: 30 });
  const display = useTransform(spring, (v) => format(Math.round(v)));

  useEffect(() => {
    spring.set(value);
  }, [value, spring]);

  return <motion.span>{display}</motion.span>;
}

/* ─── Skeleton ──────────────────────────────────────────── */

const QuotaSkeleton = () => (
  <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04] animate-pulse">
    <div className="flex items-center justify-between mb-5">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-white/[0.06]" />
        <div className="w-24 h-4 rounded bg-white/[0.06]" />
      </div>
      <div className="w-20 h-3 rounded bg-white/[0.04]" />
    </div>
    <div className="flex justify-center mb-4">
      <div className="w-40 h-40 rounded-full bg-white/[0.04]" />
    </div>
    <div className="flex justify-center gap-6">
      <div className="w-16 h-10 rounded bg-white/[0.04]" />
      <div className="w-16 h-10 rounded bg-white/[0.04]" />
    </div>
  </Card>
);

/* ─── Component ─────────────────────────────────────────── */

export const MonthlyGoal = () => {
  const navigate = useNavigate();
  const { quota, loading, isUpdating } = useUsageQuota();
  const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);
  const gradientId = useId();
  const gradientRef = `token-quota-gradient-${gradientId.replace(/:/g, '')}`;

  // Only show skeleton on first load, not on realtime updates
  useEffect(() => {
    if (!loading) setHasInitiallyLoaded(true);
  }, [loading]);

  if (!hasInitiallyLoaded && loading) return <QuotaSkeleton />;

  const { used, limit, percentage, remaining, planName, daysUntilReset, messengerTokens, dashboardTokens, totalCalls } = quota;
  const hasLimit = limit > 0;

  // Arc geometry
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const displayPct = hasLimit ? percentage : 0;
  const offset = circumference - (circumference * displayPct) / 100;

  // Color coding: green < 70%, amber 70-90%, red > 90%
  const ringColor = percentage >= 90 ? '#f87171' : percentage >= 70 ? '#fbbf24' : '#c5f04a';
  const ringEndColor = percentage >= 90 ? '#ef4444' : percentage >= 70 ? '#f59e0b' : '#10b981';

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay: 0.35 }}
    >
      <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04] relative overflow-hidden">
        {/* Realtime update flash effect */}
        <AnimatePresence>
          {isUpdating && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.1, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6 }}
              className="absolute inset-0 pointer-events-none"
              style={{ backgroundColor: ringColor }}
            />
          )}
        </AnimatePresence>
        
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-[#c5f04a]/10 rounded-lg">
              <Cpu className="w-4 h-4 text-[#c5f04a]" />
            </div>
            <h3 className="text-base font-bold text-white">Token Quota</h3>
          </div>
          {daysUntilReset !== null ? (
            <span className="flex items-center gap-1 text-[10px] font-semibold text-neutral-500">
              <Clock className="w-3 h-3" />
              Resets in {daysUntilReset}d
            </span>
          ) : (
            <button
              onClick={() => navigate('/dashboard/settings/billing')}
              className="text-[10px] font-semibold text-[#c5f04a] hover:underline"
            >
              {planName}
            </button>
          )}
        </div>

        <div className="flex flex-col items-center">
          {/* Circular progress */}
          <div
            className="relative w-40 h-40"
            role="progressbar"
            aria-valuenow={displayPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <svg className="w-full h-full -rotate-90" viewBox="0 0 160 160">
              {/* Track */}
              <circle
                cx="80" cy="80" r={radius}
                fill="none"
                strokeWidth="8"
                stroke="#2a2b33"
              />
              {/* Progress arc */}
              {hasLimit && (
                <motion.circle
                  cx="80" cy="80" r={radius}
                  fill="none"
                  strokeWidth="8"
                  stroke={`url(#${gradientRef})`}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: offset }}
                  transition={{ duration: 1.5, delay: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
                />
              )}
              <defs>
                <linearGradient id={gradientRef} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={ringColor} />
                  <stop offset="100%" stopColor={ringEndColor} />
                </linearGradient>
              </defs>
            </svg>

            {/* Center text */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              {hasLimit ? (
                <>
                  <motion.span
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 1, type: 'spring', stiffness: 200 }}
                    className="text-3xl font-bold text-white"
                  >
                    {displayPct}%
                  </motion.span>
                  <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold mt-0.5">
                    Used
                  </span>
                </>
              ) : (
                <>
                  <Infinity className="w-8 h-8 text-[#c5f04a] mb-0.5" />
                  <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold">
                    No limit
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Stats row */}
          <div className="flex items-center justify-center gap-3 sm:gap-5 mt-5 w-full">
            <div className="text-center">
              <p className="text-lg font-bold text-white">
                <AnimatedNumber value={used} />
              </p>
              <p className="text-[10px] text-neutral-500 uppercase tracking-wider font-semibold">Used</p>
            </div>
            <div className="w-px h-8 bg-white/[0.06]" />
            <div className="text-center">
              <p className="text-lg font-bold text-neutral-400">
                {hasLimit ? <AnimatedNumber value={limit} /> : '∞'}
              </p>
              <p className="text-[10px] text-neutral-500 uppercase tracking-wider font-semibold">Limit</p>
            </div>
            <div className="w-px h-8 bg-white/[0.06]" />
            <div className="text-center">
              <p className="text-lg font-bold text-neutral-400">
                <AnimatedNumber value={totalCalls} format={(n) => n.toLocaleString()} />
              </p>
              <p className="text-[10px] text-neutral-500 uppercase tracking-wider font-semibold">Calls</p>
            </div>
          </div>

          {/* Source breakdown */}
          {(messengerTokens > 0 || dashboardTokens > 0) && (
            <div className="flex items-center gap-4 mt-3 text-[10px] text-neutral-500">
              <span>Messenger: <span className="text-white font-semibold"><AnimatedNumber value={messengerTokens} /></span></span>
              <span className="text-white/[0.06]">|</span>
              <span>Agent: <span className="text-white font-semibold"><AnimatedNumber value={dashboardTokens} /></span></span>
            </div>
          )}

          {hasLimit ? (
            <p className="text-center text-xs text-neutral-500 mt-3">
              <span className="font-bold" style={{ color: ringColor }}>
                <AnimatedNumber value={remaining} />
              </span>{' '}
              tokens remaining this cycle
            </p>
          ) : (
            <p className="text-center text-xs text-neutral-500 mt-3">
              <span className="text-[#c5f04a] font-bold">{planName}</span> — unlimited tokens
            </p>
          )}
        </div>
      </Card>
    </motion.div>
  );
};
