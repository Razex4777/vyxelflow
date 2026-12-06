import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, MessageSquare, Heart, Radio, Clock } from 'lucide-react';
import { useOverviewStats } from './useOverviewStats';
import type { Period } from './useAiMessagesChart';

/* ─── Helpers ───────────────────────────────────────────── */

function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

/* ─── Sparkline curves — smooth, natural data rhythms ──── */

const SPARKLINES = {
  /** Upward trend — AI response growth */
  rising: {
    line: 'M 0 42 C 8 39, 14 36, 22 34 C 30 31, 36 28, 42 30 C 48 26, 54 22, 60 24 C 66 19, 72 15, 78 13 C 84 10, 90 7, 96 6 L 100 4',
    area: 'M 0 42 C 8 39, 14 36, 22 34 C 30 31, 36 28, 42 30 C 48 26, 54 22, 60 24 C 66 19, 72 15, 78 13 C 84 10, 90 7, 96 6 L 100 4 L 100 50 L 0 50 Z',
  },
  /** Oscillating — sentiment fluctuations */
  wave: {
    line: 'M 0 30 C 8 24, 16 28, 24 22 C 32 16, 38 26, 46 20 C 54 14, 60 22, 68 16 C 76 12, 82 18, 88 12 C 94 8, 97 10, 100 8',
    area: 'M 0 30 C 8 24, 16 28, 24 22 C 32 16, 38 26, 46 20 C 54 14, 60 22, 68 16 C 76 12, 82 18, 88 12 C 94 8, 97 10, 100 8 L 100 50 L 0 50 Z',
  },
  /** Steady ascent — platform adoption */
  climb: {
    line: 'M 0 38 C 10 36, 16 34, 22 30 C 30 26, 36 28, 42 22 C 50 17, 56 15, 62 13 C 70 9, 76 11, 82 7 C 88 5, 94 3, 100 3',
    area: 'M 0 38 C 10 36, 16 34, 22 30 C 30 26, 36 28, 42 22 C 50 17, 56 15, 62 13 C 70 9, 76 11, 82 7 C 88 5, 94 3, 100 3 L 100 50 L 0 50 Z',
  },
};

/* ─── Animation ─────────────────────────────────────────── */

const staggerContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1 } },
};

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] },
  },
};

/* ─── Skeleton placeholder ──────────────────────────────── */

const StatSkeleton = () => (
  <div className="bg-[#1a1b23] border border-white/[0.06] rounded-2xl p-5 animate-pulse">
    <div className="flex items-center justify-between mb-5">
      <div className="w-10 h-10 rounded-xl bg-white/[0.06]" />
      <div className="w-7 h-7 rounded-lg bg-white/[0.04]" />
    </div>
    <div className="space-y-2 mb-3">
      <div className="w-28 h-3.5 rounded bg-white/[0.06]" />
      <div className="w-20 h-2.5 rounded bg-white/[0.04]" />
    </div>
    <div className="w-20 h-8 rounded-lg bg-white/[0.06] mb-6" />
    <div className="h-16" />
  </div>
);

/* ─── StatsGrid ─────────────────────────────────────────── */

export const StatsGrid = ({ period }: { period?: Period }) => {
  const navigate = useNavigate();
  const { stats, loading, isUpdating } = useOverviewStats(period);

  const handleOpenDetail = (id: string) => {
    if (id === 'ai-responses') navigate('/dashboard/insights/facebook');
    if (id === 'sentiment')    navigate('/dashboard/insights/facebook');
    if (id === 'platforms')    navigate('/dashboard/integration');
    if (id === 'time-saved')   navigate('/dashboard/insights/facebook');
  };

  /* Sentiment accent is health-coded: green >= 60, amber >= 40, red < 40 */
  const sentimentAccent =
    stats.sentimentHealthScore >= 60 ? '#34d399'
    : stats.sentimentHealthScore >= 40 ? '#fbbf24'
    : '#f87171';

  const cards = [
    { id: 'ai-responses', icon: MessageSquare, title: 'Total AI Responses', sub: 'All platforms', accent: '#34d399', spark: SPARKLINES.rising },
    { id: 'sentiment',    icon: Heart,          title: 'Sentiment Health',   sub: 'Weighted score', accent: sentimentAccent, spark: SPARKLINES.wave },
    { id: 'platforms',    icon: Radio,          title: 'Active Platforms',   sub: 'Bot enabled',    accent: '#a78bfa', spark: SPARKLINES.climb },
    { id: 'time-saved',   icon: Clock,          title: 'Time Saved',         sub: 'Estimated manual time', accent: '#f59e0b', spark: SPARKLINES.wave }
  ];

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <StatSkeleton key={i} />)}
      </div>
    );
  }

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {cards.map((c) => (
        <motion.div
          key={c.id}
          variants={fadeUp}
          whileHover={{ y: -3, transition: { duration: 0.25, ease: 'easeOut' } }}
          className="group relative rounded-2xl bg-[#1a1b23] border border-white/[0.06] cursor-pointer hover:border-white/[0.12] hover:z-10 transition-colors duration-300"
        >
          {/* Realtime update flash effect */}
          {isUpdating && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.15, 0] }}
              transition={{ duration: 0.6, repeat: 1 }}
              className="absolute inset-0 rounded-2xl pointer-events-none z-20"
              style={{ backgroundColor: c.accent }}
            />
          )}
          {/* Hover glow — accent-colored outer ring */}
          <div
            className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
            style={{ boxShadow: `0 0 25px -6px ${c.accent}25, 0 4px 40px -8px ${c.accent}15` }}
          />

          {/* Content */}
          <div className="relative z-10 p-5 pb-16">
            {/* Icon badge + arrow */}
            <div className="flex items-center justify-between mb-5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{
                  backgroundColor: c.accent + '14',
                  boxShadow: `0 0 0 1px ${c.accent}20, 0 0 10px -3px ${c.accent}15`,
                }}
              >
                <c.icon className="w-[18px] h-[18px]" style={{ color: c.accent }} />
              </div>
              <button
                onClick={() => handleOpenDetail(c.id)}
                aria-label={`View ${c.title} details`}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-500 hover:text-white transition-all duration-200"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            {/* Label */}
            <div className="mb-2">
              <h3 className="text-white font-semibold text-sm leading-tight">{c.title}</h3>
              <p className="text-zinc-500 text-xs mt-0.5">{c.sub}</p>
            </div>

            {/* Value — unique render per metric */}
            <div className="flex items-baseline">
              {c.id === 'ai-responses' && (
                <span className="text-white text-2xl sm:text-3xl font-bold tracking-tight">
                  {formatCount(stats.totalAiResponses)}
                </span>
              )}
              {c.id === 'sentiment' && (
                <span className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: c.accent }}>
                  {stats.sentimentHealthScore}
                  <span className="text-xl ml-0.5 opacity-70">%</span>
                </span>
              )}
              {c.id === 'platforms' && (
                <span className="text-2xl sm:text-3xl font-bold tracking-tight">
                  <span className="text-white">{stats.activePlatforms}</span>
                  <span className="text-zinc-600 text-xl mx-0.5">/</span>
                  <span className="text-zinc-400 text-xl">{stats.totalPlatforms}</span>
                </span>
              )}
              {c.id === 'time-saved' && (
                <span className="text-2xl sm:text-3xl font-bold tracking-tight">
                  {(() => {
                    const totalMins = stats.totalAiResponses * 3; // roughly 3 mins manual typing per response
                    if (totalMins < 60) return <span className="text-[#f59e0b]">{totalMins}<span className="text-xl ml-0.5 opacity-70">m</span></span>;
                    const hrs = (totalMins / 60).toFixed(1);
                    return <span className="text-[#f59e0b]">{hrs}<span className="text-xl ml-0.5 opacity-70">h</span></span>;
                  })()}
                </span>
              )}
            </div>
          </div>

          {/* Sparkline — rich gradient fill + animated stroke */}
          <div className="absolute bottom-0 left-0 w-full h-[88px] overflow-hidden rounded-b-2xl pointer-events-none">
            <svg viewBox="0 0 100 50" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id={`area-${c.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={c.accent} stopOpacity="0.28" />
                  <stop offset="50%" stopColor={c.accent} stopOpacity="0.08" />
                  <stop offset="100%" stopColor={c.accent} stopOpacity="0" />
                </linearGradient>
                <linearGradient id={`stroke-${c.id}`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={c.accent} stopOpacity="0.15" />
                  <stop offset="35%" stopColor={c.accent} stopOpacity="0.6" />
                  <stop offset="100%" stopColor={c.accent} stopOpacity="1" />
                </linearGradient>
              </defs>

              <motion.path
                d={c.spark.area}
                fill={`url(#area-${c.id})`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5, duration: 0.8 }}
              />
              <motion.path
                d={c.spark.line}
                fill="none"
                stroke={`url(#stroke-${c.id})`}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.2, ease: 'easeOut' }}
              />
            </svg>
          </div>

          {/* Bottom accent bar — thin glowing edge */}
          <div
            className="absolute bottom-0 left-0 w-full h-0.5 pointer-events-none z-10"
            style={{ background: `linear-gradient(90deg, transparent 5%, ${c.accent}40 50%, transparent 95%)` }}
          />

          {/* Top edge highlight — simulated inner light */}
          <div
            className="absolute top-0 left-0 w-full h-px rounded-t-2xl pointer-events-none"
            style={{ background: 'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.04) 50%, transparent 90%)' }}
          />
        </motion.div>
      ))}
    </motion.div>
  );
};
