import { motion } from 'framer-motion';
import { ArrowUpRight, Users, MessageSquare, ShieldAlert, Globe } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { SystemMetrics } from '../useSystemMetrics';

/* ─── Sparkline curves — copied from Overview taste ─────── */

const SPARKLINES = {
  rising: 'M 0 38 C 10 36, 16 34, 22 30 C 30 26, 36 28, 42 22 C 50 17, 56 15, 62 13 C 70 9, 76 11, 82 7 C 88 5, 94 3, 100 3',
  wave:   'M 0 30 C 8 24, 16 28, 24 22 C 32 16, 38 26, 46 20 C 54 14, 60 22, 68 16 C 76 12, 82 18, 88 12 C 94 8, 97 10, 100 8',
  steady: 'M 0 32 C 8 30, 14 30, 22 28 C 30 26, 36 27, 42 25 C 48 22, 54 23, 60 21 C 66 18, 72 19, 78 16 C 84 13, 90 14, 100 11',
};

const sparkArea = (line: string) => `${line} L 100 50 L 0 50 Z`;

/* ─── Animation ─────────────────────────────────────────── */

const staggerContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] },
  },
};

/* ─── Helpers ───────────────────────────────────────────── */

const formatCount = (n: number): string => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('en-US');
};

interface StatsGridProps {
  metrics: SystemMetrics;
  loading: boolean;
}

/* ─── Skeleton ──────────────────────────────────────────── */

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

export const StatsGrid = ({ metrics, loading }: StatsGridProps) => {
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <StatSkeleton key={i} />
        ))}
      </div>
    );
  }

  const cards = [
    {
      id: 'users',
      icon: Users,
      title: 'Total Users',
      sub: 'Conversations met',
      value: formatCount(metrics.totalUsers),
      accent: '#60a5fa',
      spark: SPARKLINES.rising,
      target: '/dashboard/insights/facebook',
    },
    {
      id: 'messages',
      icon: MessageSquare,
      title: 'Messages Processed',
      sub: 'Replies handled',
      value: formatCount(metrics.totalMessages),
      accent: '#c5f04a',
      spark: SPARKLINES.steady,
      target: '/dashboard/insights/facebook',
    },
    {
      id: 'blocked',
      icon: ShieldAlert,
      title: 'Threats Blocked',
      sub: 'Spam & abuse caught',
      value: formatCount(metrics.blockedUsers),
      accent: '#f87171',
      spark: SPARKLINES.wave,
      target: '/dashboard/owner-inbox?tab=safety',
    },
    {
      id: 'pages',
      icon: Globe,
      title: 'Active Pages',
      sub: 'Connected channels',
      value: metrics.activePages.toString(),
      accent: '#34d399',
      spark: SPARKLINES.rising,
      target: '/dashboard/integration',
    },
  ];

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {cards.map((c) => (
        <motion.div
          key={c.id}
          variants={fadeUp}
          whileHover={{ y: -3, transition: { duration: 0.25, ease: 'easeOut' } }}
          onClick={() => navigate(c.target)}
          className="group relative rounded-2xl bg-[#1a1b23] border border-white/[0.06] cursor-pointer hover:border-white/[0.12] transition-colors duration-300 overflow-hidden"
        >
          {/* Hover glow */}
          <div
            className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
            style={{
              boxShadow: `0 0 25px -6px ${c.accent}25, 0 4px 40px -8px ${c.accent}15`,
            }}
          />

          {/* Top edge highlight */}
          <div
            className="absolute top-0 left-0 w-full h-px pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.04) 50%, transparent 90%)',
            }}
          />

          {/* Content */}
          <div className="relative z-10 p-5 pb-16">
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
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(c.target);
                }}
                aria-label={`Open ${c.title}`}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-500 hover:text-white transition-all duration-200"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-2">
              <h3 className="text-white font-semibold text-sm leading-tight">{c.title}</h3>
              <p className="text-zinc-500 text-xs mt-0.5">{c.sub}</p>
            </div>

            <div
              className="text-2xl sm:text-3xl font-bold tracking-tight"
              style={{ color: c.id === 'messages' ? c.accent : '#ffffff' }}
            >
              {c.value}
            </div>
          </div>

          {/* Sparkline */}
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
                d={sparkArea(c.spark)}
                fill={`url(#area-${c.id})`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4, duration: 0.8 }}
              />
              <motion.path
                d={c.spark}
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

          {/* Bottom accent bar */}
          <div
            className="absolute bottom-0 left-0 w-full h-0.5 pointer-events-none z-10"
            style={{
              background: `linear-gradient(90deg, transparent 5%, ${c.accent}40 50%, transparent 95%)`,
            }}
          />
        </motion.div>
      ))}
    </motion.div>
  );
};
