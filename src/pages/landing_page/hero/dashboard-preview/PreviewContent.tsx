/**
 * PreviewContent — Pixel-perfect replica of the real dashboard overview
 *
 * Real references used:
 * - WelcomeBanner.tsx: DEFAULT_BANNER_URL image, Ken Burns zoom, cinematic gradient,
 *   bokeh particles, conic-gradient spinning avatar ring, date pill, greeting,
 *   profile row with Edit/Share/Billing buttons + Bell/Settings icons
 * - StatsGrid.tsx: rounded-2xl cards, p-5 pb-16, w-10 h-10 icon box, text-2xl values,
 *   h-[88px] sparklines with gradient fill + stroke, bottom accent bar
 * - RevenueChart.tsx: AI Response Analytics with bar chart, period badges, footer stats
 * - ProfileCard.tsx: green gradient bg, Shield icon, speedometer, plan limits, CTAs
 * - Card.tsx: rounded-2xl, border-[#c5f04a]/[0.06], shadow with lime tint
 */

import { motion } from 'motion/react';
import {
  Calendar, MessageSquare, Heart, Radio, Clock, ArrowUpRight,
  TrendingUp, Shield, Crown, Sparkles, Edit3, Share2, Wallet,
  Bell, Settings
} from 'lucide-react';
import { cn } from '../../../../utils/cn';

/* ─── Constants (matching real) ─── */
const DEFAULT_AVATAR = 'https://storage.vyxelflow.com/object/public/Defaults/new_users_avatar_banners/default_avatar.png';
const DEFAULT_BANNER = 'https://storage.vyxelflow.com/object/public/Defaults/new_users_avatar_banners/default_banner.png';
const ACCENT = '#c5f04a';

/* ─── Cinematic gradient overlay (from real WelcomeBanner) ─── */
const CINEMATIC_GRADIENT = [
  'linear-gradient(to top,',
  '#1a1b23 0%,',
  'rgba(26,27,35,0.97) 12%,',
  'rgba(26,27,35,0.75) 32%,',
  'rgba(26,27,35,0.35) 55%,',
  'rgba(26,27,35,0.12) 75%,',
  'transparent 100%)',
].join(' ');

/* ─── Sparkline (matching real StatsGrid h-[88px] with gradient fill) ─── */
const Sparkline = ({ id, accent, line, area }: {
  id: string; accent: string; line: string; area: string;
}) => (
  <div className="absolute bottom-0 left-0 w-full h-16 overflow-hidden rounded-b-2xl pointer-events-none">
    <svg viewBox="0 0 100 50" preserveAspectRatio="none" className="w-full h-full">
      <defs>
        <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
          <stop offset="50%" stopColor={accent} stopOpacity="0.08" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`stroke-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={accent} stopOpacity="0.15" />
          <stop offset="35%" stopColor={accent} stopOpacity="0.6" />
          <stop offset="100%" stopColor={accent} stopOpacity="1" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#area-${id})`} />
      <path d={line} fill="none" stroke={`url(#stroke-${id})`} strokeWidth="2"
        strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.8" />
    </svg>
  </div>
);

/* ─── Stat Card — matches real: rounded-2xl, p-5 pb-16, w-10 h-10 icon ─── */
const STATS = [
  {
    id: 'ai-responses', icon: MessageSquare, title: 'Total AI Responses',
    sub: 'All platforms', accent: '#34d399',
    value: <span className="text-white text-lg sm:text-xl font-bold tracking-tight">1,247</span>,
    line: 'M 0 42 C 8 39, 14 36, 22 34 C 30 31, 36 28, 42 30 C 48 26, 54 22, 60 24 C 66 19, 72 15, 78 13 C 84 10, 90 7, 96 6 L 100 4',
    area: 'M 0 42 C 8 39, 14 36, 22 34 C 30 31, 36 28, 42 30 C 48 26, 54 22, 60 24 C 66 19, 72 15, 78 13 C 84 10, 90 7, 96 6 L 100 4 L 100 50 L 0 50 Z',
  },
  {
    id: 'sentiment', icon: Heart, title: 'Sentiment Health',
    sub: 'Weighted score', accent: '#34d399',
    value: <span className="text-emerald-400 text-lg sm:text-xl font-bold tracking-tight">87<span className="text-sm ml-0.5 opacity-70">%</span></span>,
    line: 'M 0 30 C 8 24, 16 28, 24 22 C 32 16, 38 26, 46 20 C 54 14, 60 22, 68 16 C 76 12, 82 18, 88 12 C 94 8, 97 10, 100 8',
    area: 'M 0 30 C 8 24, 16 28, 24 22 C 32 16, 38 26, 46 20 C 54 14, 60 22, 68 16 C 76 12, 82 18, 88 12 C 94 8, 97 10, 100 8 L 100 50 L 0 50 Z',
  },
  {
    id: 'platforms', icon: Radio, title: 'Active Platforms',
    sub: 'Bot enabled', accent: '#a78bfa',
    value: (
      <span className="text-lg sm:text-xl font-bold tracking-tight">
        <span className="text-white">3</span>
        <span className="text-zinc-600 text-base mx-0.5">/</span>
        <span className="text-zinc-400 text-base">4</span>
      </span>
    ),
    line: 'M 0 38 C 10 36, 16 34, 22 30 C 30 26, 36 28, 42 22 C 50 17, 56 15, 62 13 C 70 9, 76 11, 82 7 C 88 5, 94 3, 100 3',
    area: 'M 0 38 C 10 36, 16 34, 22 30 C 30 26, 36 28, 42 22 C 50 17, 56 15, 62 13 C 70 9, 76 11, 82 7 C 88 5, 94 3, 100 3 L 100 50 L 0 50 Z',
  },
  {
    id: 'time-saved', icon: Clock, title: 'Time Saved',
    sub: 'Estimated manual time', accent: '#f59e0b',
    value: <span className="text-[#f59e0b] text-lg sm:text-xl font-bold tracking-tight">62<span className="text-sm ml-0.5 opacity-70">h</span></span>,
    line: 'M 0 30 C 8 24, 16 28, 24 22 C 32 16, 38 26, 46 20 C 54 14, 60 22, 68 16 C 76 12, 82 18, 88 12 C 94 8, 97 10, 100 8',
    area: 'M 0 30 C 8 24, 16 28, 24 22 C 32 16, 38 26, 46 20 C 54 14, 60 22, 68 16 C 76 12, 82 18, 88 12 C 94 8, 97 10, 100 8 L 100 50 L 0 50 Z',
  },
];

/* ─── Mini Speedometer (matching real ProfileCard) ─── */
const MiniSpeedometer = () => (
  <div className="relative w-16 h-10 flex items-end justify-center">
    <svg viewBox="0 0 100 55" className="w-full h-full">
      <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" strokeLinecap="round" />
      <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke={ACCENT} strokeWidth="6" strokeLinecap="round"
        strokeDasharray="126" strokeDashoffset="72" />
    </svg>
    <div className="absolute bottom-0 text-center">
      <span className="text-white text-[10px] font-bold block leading-none">13</span>
      <span className="text-neutral-500 text-[5px]">13 days left</span>
    </div>
  </div>
);

/* ─── Bar Chart (matching real RevenueChart.tsx) ─── */
const BarChart = () => {
  const bars = [38, 52, 64, 42, 58, 74, 48, 82, 60, 72, 90, 54];
  const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const maxVal = Math.max(...bars);

  return (
    <div className="flex items-end gap-[2px] sm:gap-1 h-16 sm:h-20 px-1">
      {bars.map((v, i) => (
        <div key={labels[i]} className="flex-1 flex flex-col items-center gap-0.5">
          <motion.div
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ delay: 1.4 + i * 0.04, duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="w-full origin-bottom"
            style={{
              height: `${(v / maxVal) * 100}%`,
              backgroundColor: v === maxVal ? ACCENT : '#2a2b33',
              boxShadow: v === maxVal ? `0 0 20px ${ACCENT}30, 0 0 40px ${ACCENT}10` : 'none',
              borderRadius: '6px 6px 3px 3px',
            }}
          />
          <span className="text-[4px] sm:text-[5px] text-zinc-600 uppercase font-semibold tracking-wider">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
};

/* ═══════════════════════════════════════════════════ */
const PreviewContent = () => (
  <div className="flex-1 overflow-hidden">
    <div className="flex flex-col lg:flex-row h-full">
      {/* ═══ Left Column ═══ */}
      <div className="flex-1 p-2.5 sm:p-3 space-y-2.5 overflow-hidden">

        {/* ── WelcomeBanner (real: rounded-2xl, DEFAULT_BANNER_URL, Ken Burns, cinematic gradient, bokeh) ── */}
        <div className="relative rounded-2xl overflow-hidden bg-[#1a1b23] border border-white/[0.04] shadow-[0_4px_30px_-4px_rgba(197,240,74,0.04)]">
          {/* Banner image with Ken Burns */}
          <div className="h-24 sm:h-28 relative overflow-hidden">
            <motion.div
              className="absolute inset-0"
              animate={{ scale: [1, 1.06, 1] }}
              transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
            >
              <img
                src={DEFAULT_BANNER}
                alt=""
                className="absolute inset-0 w-full h-full object-cover"
              />
            </motion.div>
            {/* Top veil */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/10 to-transparent pointer-events-none" />
            {/* Cinematic bottom fade */}
            <div className="absolute inset-0 pointer-events-none" style={{ background: CINEMATIC_GRADIENT }} />
            {/* Side vignette */}
            <div className="absolute inset-0 bg-gradient-to-r from-black/25 via-transparent to-black/25 pointer-events-none" />

            {/* Bokeh particles */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              {[
                { size: 40, x: 15, y: 20, opacity: 0.04 },
                { size: 60, x: 70, y: 15, opacity: 0.03 },
                { size: 30, x: 45, y: 30, opacity: 0.05 },
              ].map((p, i) => (
                <div
                  key={`bokeh-${i}`}
                  className="absolute rounded-full"
                  style={{
                    width: p.size, height: p.size,
                    left: `${p.x}%`, top: `${p.y}%`,
                    background: `radial-gradient(circle, rgba(197,240,74,${p.opacity}) 0%, transparent 70%)`,
                  }}
                />
              ))}
            </div>

            {/* Date pill — real: rounded-xl bg-[#1a1b23]/90 border-white/[0.1] */}
            <div className="absolute top-2.5 left-2.5 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#1a1b23]/90 border border-white/[0.1] text-[8px] font-semibold text-neutral-200 shadow-lg z-10">
              <Calendar className="w-3 h-3 text-[#c5f04a]" />
              <span>Mar 21, 2026</span>
              <span className="text-white/20">|</span>
              <span>4:40 PM</span>
            </div>
          </div>

          {/* Greeting + Profile */}
          <div className="px-3 pb-3 -mt-3 relative z-10">
            <h2 className="text-sm sm:text-base font-extrabold text-white mb-0.5 tracking-tight drop-shadow-lg leading-tight">
              Good Afternoon,{' '}
              <span className="bg-gradient-to-r from-white via-white to-[#c5f04a]/80 bg-clip-text text-transparent">
                Gasmi!
              </span>
            </h2>
            <p className="text-[7px] sm:text-[8px] text-neutral-300/80 mb-3 max-w-xs font-medium leading-relaxed">
              Have a stellar Saturday. Here's a quick glance at what's happening with your AI ecosystems today.
            </p>

            {/* Profile row */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                {/* Avatar — real: conic-gradient spinning ring, rounded-full, DEFAULT_AVATAR */}
                <div className="relative flex-shrink-0">
                  <motion.div
                    className="absolute -inset-[2px] rounded-full"
                    style={{
                      background: 'conic-gradient(from 0deg, #c5f04a, transparent 40%, #34d399, transparent 80%, #c5f04a)',
                      filter: 'blur(1.5px)',
                      opacity: 0.55,
                    }}
                    animate={{ rotate: 360 }}
                    transition={{ duration: 5, repeat: Infinity, ease: 'linear' }}
                  />
                  <div className="relative w-10 h-10 rounded-full overflow-hidden bg-[#22232b] border-[2px] border-[#1a1b23] shadow-xl">
                    <img src={DEFAULT_AVATAR} alt="Profile" className="w-full h-full object-cover" />
                  </div>
                  {/* Online pulse */}
                  <span className="absolute bottom-0 right-0 flex h-2.5 w-2.5 z-10">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-40" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border-[2px] border-[#1a1b23]" style={{ boxShadow: '0 0 8px rgba(52,211,153,0.5)' }} />
                  </span>
                </div>

                {/* Name + PRO badge + username */}
                <div className="flex flex-col">
                  <div className="flex items-center gap-1.5">
                    <span className="text-white font-bold text-[10px] tracking-wide drop-shadow-sm">Gasmi M.AbdElMoumene</span>
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.6, type: 'spring', stiffness: 500, damping: 15 }}
                      className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-md text-[6px] font-extrabold uppercase tracking-widest border bg-[#c5f04a]/15 text-[#c5f04a] border-[#c5f04a]/25"
                      style={{ boxShadow: '0 0 12px rgba(197,240,74,0.12)' }}
                    >
                      <Crown className="w-2 h-2" />PRO
                    </motion.span>
                  </div>
                  <span className="text-neutral-400/70 text-[7px] font-medium">@gasmi_m.abdelmoumene</span>
                </div>
              </div>

              {/* Action buttons — real: rounded-xl bg-[#202128] border-white/[0.08] */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#202128] hover:bg-[#2a2b35] text-neutral-200 font-semibold text-[7px] border border-white/[0.08] cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-[0.97]"
                >
                  <Edit3 className="w-2.5 h-2.5 text-neutral-400" />Edit Profile
                </button>
                <button
                  type="button"
                  className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#202128] hover:bg-[#2a2b35] text-neutral-200 font-semibold text-[7px] border border-white/[0.08] cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-[0.97]"
                >
                  <Share2 className="w-2.5 h-2.5 text-neutral-400" />Share Profile
                </button>
                <button
                  type="button"
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#c5f04a] text-[#0a0b0d] font-bold text-[7px] cursor-pointer transition-all duration-200 hover:bg-[#d0f555] hover:scale-[1.03] active:scale-[0.97]"
                  style={{ boxShadow: '0 0 20px rgba(197,240,74,0.18), 0 0 60px rgba(197,240,74,0.06)' }}
                >
                  <Wallet className="w-2.5 h-2.5" />Billing
                </button>
                <div className="hidden sm:flex items-center gap-1 ml-0.5 pl-1.5 border-l border-white/[0.1]">
                  <div className="relative p-1.5 rounded-xl bg-[#202128] border border-white/[0.08]">
                    <Bell className="w-2.5 h-2.5 text-neutral-400" />
                    <span className="absolute top-1 right-1.5 w-1.5 h-1.5 bg-[#c5f04a] rounded-full ring-[1.5px] ring-[#1a1b23] animate-pulse" />
                  </div>
                  <div className="p-1.5 rounded-xl bg-[#202128] border border-white/[0.08]">
                    <Settings className="w-2.5 h-2.5 text-neutral-400" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Hover glow border */}
          <div className="absolute inset-0 rounded-2xl border border-[#c5f04a]/0 pointer-events-none z-20" />
        </div>

        {/* ── Period Selector (real: bg-white/[0.04] rounded-lg border-white/[0.04]) ── */}
        <div className="flex items-center gap-0.5 bg-white/[0.04] rounded-lg p-0.5 border border-white/[0.04] w-fit">
          {['24H', '7D', '1M', '1Y'].map((p) => (
            <span key={p} className={cn(
              'px-2 py-1 rounded text-[8px] font-semibold transition-all',
              p === '24H' ? `bg-[${ACCENT}] text-[#0a0b0d]` : 'text-zinc-400'
            )}
            style={p === '24H' ? { backgroundColor: ACCENT, color: '#0a0b0d' } : undefined}
            >
              {p}
            </span>
          ))}
        </div>

        {/* ── Stats Grid (real: rounded-2xl, p-5 pb-16, gradient sparklines) ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {STATS.map((c) => (
            <div
              key={c.id}
              className="group relative rounded-2xl bg-[#1a1b23] border border-white/[0.06] overflow-hidden hover:border-white/[0.12] transition-colors"
            >
              {/* Hover glow */}
              <div
                className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                style={{ boxShadow: `0 0 25px -6px ${c.accent}25, 0 4px 40px -8px ${c.accent}15` }}
              />
              <div className="relative z-10 p-3 pb-12">
                {/* Icon + Arrow */}
                <div className="flex items-center justify-between mb-3">
                  <div
                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center"
                    style={{
                      backgroundColor: c.accent + '14',
                      boxShadow: `0 0 0 1px ${c.accent}20, 0 0 10px -3px ${c.accent}15`,
                    }}
                  >
                    <c.icon className="w-3 h-3 sm:w-3.5 sm:h-3.5" style={{ color: c.accent }} />
                  </div>
                  <div className="p-1 rounded-lg bg-white/[0.04] text-zinc-500">
                    <ArrowUpRight className="w-3 h-3" />
                  </div>
                </div>
                <h3 className="text-white font-semibold text-[9px] sm:text-[10px] leading-tight">{c.title}</h3>
                <p className="text-zinc-500 text-[7px] mt-0.5">{c.sub}</p>
                <div className="mt-1.5">{c.value}</div>
              </div>
              <Sparkline id={c.id} accent={c.accent} line={c.line} area={c.area} />
              {/* Bottom accent bar */}
              <div className="absolute bottom-0 left-0 w-full h-0.5 pointer-events-none z-10"
                style={{ background: `linear-gradient(90deg, transparent 5%, ${c.accent}40 50%, transparent 95%)` }}
              />
              {/* Top edge highlight */}
              <div className="absolute top-0 left-0 w-full h-px rounded-t-2xl pointer-events-none"
                style={{ background: 'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.04) 50%, transparent 90%)' }}
              />
            </div>
          ))}
        </div>

        {/* ── AI Response Analytics Chart (real: Card bg-[#1a1b23] border-white/[0.06]) ── */}
        <div className="rounded-2xl bg-[#1a1b23] border border-[#c5f04a]/[0.06] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)] p-3 overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="flex items-center gap-1.5 mb-0.5">
                <h3 className="text-[10px] font-bold text-white">AI Response Analytics</h3>
                <span className="flex items-center gap-0.5 text-[8px] font-semibold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-md">
                  <TrendingUp className="w-2 h-2" />+102%
                </span>
              </div>
              <p className="text-[7px] text-zinc-500">Hourly AI responses — last 24 hours</p>
            </div>
          </div>
          <BarChart />
          {/* Footer — matching real RevenueChart */}
          <div className="flex items-center gap-3 mt-2 pt-2 border-t border-white/[0.04]">
            <div>
              <p className="text-[6px] text-zinc-500 uppercase tracking-wider font-medium">Total</p>
              <p className="text-[9px] text-white font-bold">1,247</p>
            </div>
            <div className="w-px h-3 bg-white/[0.06]" />
            <div>
              <p className="text-[6px] text-zinc-500 uppercase tracking-wider font-medium">Peak</p>
              <p className="text-[9px] font-bold" style={{ color: ACCENT }}>142</p>
            </div>
            <div className="w-px h-3 bg-white/[0.06]" />
            <div>
              <p className="text-[6px] text-zinc-500 uppercase tracking-wider font-medium">Avg</p>
              <p className="text-[9px] text-white font-bold">52</p>
            </div>
          </div>
        </div>
      </div>

      {/* ═══ Right Column — ProfileCard (real: gradient from-[#1a1b23] via-[#1e2a1a] to-[#243318]) ═══ */}
      <div className="hidden lg:flex flex-col w-48 p-2.5 pl-0 space-y-2.5">
        <div className="relative rounded-2xl overflow-hidden border-0 bg-gradient-to-b from-[#1a1b23] via-[#1e2a1a] to-[#243318] flex-1 flex flex-col p-3 shadow-[0_4px_40px_-8px_rgba(197,240,74,0.12)]">
          {/* Ambient starfield (from real ProfileCard) */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute -top-[20%] -right-[10%] w-20 h-20 bg-[#c5f04a] rounded-full opacity-[0.04] blur-[40px]" />
            <div className="absolute -bottom-[15%] -left-[10%] w-16 h-16 bg-emerald-500 rounded-full opacity-[0.04] blur-[30px]" />
          </div>

          <div className="relative z-10">
            {/* Top: Icon + PlanBadge */}
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <div className="w-7 h-7 rounded-xl border flex items-center justify-center bg-[#c5f04a]/[0.08] border-[#c5f04a]/[0.25] shadow-[0_0_12px_rgba(197,240,74,0.12)]">
                  <Shield className="w-3.5 h-3.5 text-[#c5f04a]" />
                </div>
                <div>
                  <span className="text-white font-bold text-[9px] block leading-tight">Vyxel</span>
                  <span className="text-neutral-500 text-[7px] font-medium">AI System</span>
                </div>
              </div>
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.4, type: 'spring', stiffness: 400 }}
                className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded text-[6px] font-extrabold uppercase tracking-widest bg-[#c5f04a]/15 text-[#c5f04a] border border-[#c5f04a]/25"
              >
                <Crown className="w-2 h-2" />PRO
              </motion.span>
            </div>

            <h3 className="text-[11px] font-bold text-white leading-tight mb-1">AI Managed Protocols</h3>
            <p className="text-[7px] text-neutral-400 leading-relaxed mb-2">
              Professional AI messaging with expert-managed protocols and analytics.
            </p>

            {/* Price */}
            <div className="flex items-baseline gap-1 mb-2">
              <span className="text-lg font-extrabold text-white tracking-tight">3,900</span>
              <span className="text-neutral-500 text-[8px] font-semibold">DZD/month</span>
            </div>

            {/* Speedometer */}
            <div className="flex justify-center mb-2">
              <MiniSpeedometer />
            </div>

            {/* Plan limits */}
            <div className="flex gap-1.5 mb-3">
              <div className="flex-1 px-2 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.05]">
                <span className="text-white text-[10px] font-bold block">8</span>
                <span className="text-neutral-500 text-[6px] font-medium">Protocols</span>
              </div>
              <div className="flex-1 px-2 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.05]">
                <span className="text-white text-[10px] font-bold block">10</span>
                <span className="text-neutral-500 text-[6px] font-medium">Tools</span>
              </div>
            </div>

            {/* Buttons — matching real ProfileCard CTAs */}
            <div className="space-y-1.5">
              <motion.button
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.96 }}
                type="button"
                className="group relative w-full py-2 rounded-xl bg-[#c5f04a] text-[#0a0b0d] text-[8px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors duration-300 hover:bg-[#d0f555]"
                style={{ boxShadow: '0 0 28px rgba(197,240,74,0.3), 0 0 10px rgba(197,240,74,0.1)' }}
              >
                <div className="absolute inset-0 rounded-xl bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <Sparkles className="w-2.5 h-2.5 relative z-10" />
                <span className="relative z-10">Activate Program</span>
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                className="group w-full py-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] text-white text-[8px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors duration-300 hover:bg-white/[0.06] hover:border-white/[0.15]"
              >
                <TrendingUp className="w-2.5 h-2.5 opacity-70 group-hover:opacity-100 transition-opacity" />
                Manage Subscription
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export default PreviewContent;
