/**
 * HistoryStats — Compact stats grid for conversation history
 *
 * Shows key metrics: total sessions, messages, tools used, avg duration, tokens consumed.
 * Dense & data-rich layout matching the existing dashboard design language.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, useSpring, useTransform, useAnimationFrame } from 'framer-motion';
import { MessageSquare, Wrench, Clock, Zap, User, Bot, Sparkles, BookOpen } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { HistoryStatsData } from '../hooks/useConversationSessions';
import { formatDuration } from '../hooks/useConversationSessions';
import { useUsageQuota } from '../../sections/overview/components/useUsageQuota';

interface HistoryStatsProps {
  stats: HistoryStatsData;
  isLoading: boolean;
}

/** Animated number component */
function AnimatedNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const spring = useSpring(0, { stiffness: 100, damping: 30 });
  const display = useTransform(spring, (v) => format(Math.round(v)));

  useEffect(() => {
    spring.set(value);
  }, [value, spring]);

  return <motion.span>{display}</motion.span>;
}

/** Format large token counts compactly (e.g. 124500 → 124.5K) */
const formatTokens = (n: number): string => {
  if (n === 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
};

interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  subValue?: string;
  accentClass: string;
  wide?: boolean;
  /** Animated number value */
  animatedValue?: number;
}

const StatCard = ({ icon, label, value, subValue, accentClass, wide, animatedValue }: StatCardProps) => (
  <div
    className={cn(
      'flex items-center gap-2.5 px-3 py-2.5 rounded-xl',
      'bg-white/[0.04] border border-white/[0.06]',
      'hover:bg-white/[0.06] transition-colors duration-150',
      wide && 'col-span-2'
    )}
  >
    <div
      className={cn(
        'h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0',
        accentClass
      )}
    >
      {icon}
    </div>
    <div className="min-w-0 flex-1">
      <div className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium truncate">
        {label}
      </div>
      <div className="flex items-baseline gap-1.5">
        {animatedValue !== undefined ? (
          <span className="text-sm font-bold text-zinc-100">
            <AnimatedNumber value={animatedValue} format={formatTokens} />
          </span>
        ) : (
          <span className="text-sm font-bold text-zinc-100">{value}</span>
        )}
        {subValue && (
          <span className="text-[10px] text-zinc-500">{subValue}</span>
        )}
      </div>
    </div>
  </div>
);

const SkeletonCard = () => (
  <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.04] animate-pulse">
    <div className="h-8 w-8 rounded-lg bg-white/[0.06]" />
    <div className="flex-1 space-y-1.5">
      <div className="h-2.5 w-12 rounded bg-white/[0.06]" />
      <div className="h-3.5 w-8 rounded bg-white/[0.08]" />
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════
// INTERACTIVE WAVE — SVG sine-wave with mouse-reactive distortion
// ═══════════════════════════════════════════════════════════════

interface InteractiveWaveProps {
  percentage: number;
  /** Normalized mouse X position (0-1), null when not hovering */
  mouseX: number | null;
}

const InteractiveWave = ({ percentage, mouseX }: InteractiveWaveProps) => {
  const isDanger = percentage >= 90;
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef1 = useRef<SVGPathElement>(null);
  const pathRef2 = useRef<SVGPathElement>(null);
  const pathRef3 = useRef<SVGPathElement>(null);
  const timeRef = useRef(0);

  // Spring-animated height so changes feel smooth
  const heightSpring = useSpring(percentage, { stiffness: 60, damping: 20 });
  const currentHeight = useRef(percentage);
  useEffect(() => { heightSpring.set(percentage); }, [percentage, heightSpring]);
  useTransform(heightSpring, (v) => { currentHeight.current = v; return v; });

  // Build sine-wave SVG path
  const buildWavePath = useCallback((
    w: number, h: number, time: number, amplitude: number,
    frequency: number, speed: number, interactX: number | null,
  ): string => {
    const fillH = Math.min(Math.max(currentHeight.current, 3), 100);
    const baseY = h - (h * fillH / 100);
    const segments = 60;
    const step = w / segments;
    let d = `M 0 ${h}`;

    for (let i = 0; i <= segments; i++) {
      const x = i * step;
      const nx = x / w; // normalized 0-1
      let y = baseY + Math.sin(nx * frequency * Math.PI * 2 + time * speed) * amplitude;

      // Mouse-reactive bulge
      if (interactX !== null) {
        const dist = Math.abs(nx - interactX);
        const influence = Math.max(0, 1 - dist * 3.5);
        y -= influence * amplitude * 1.8 * Math.sin(time * 3 + nx * 4);
      }

      d += i === 0 ? ` L ${x} ${y}` : ` L ${x} ${y}`;
    }

    d += ` L ${w} ${h} Z`;
    return d;
  }, []);

  useAnimationFrame((_, delta) => {
    timeRef.current += delta / 1000;
    const svg = svgRef.current;
    if (!svg) return;
    const w = svg.clientWidth || 300;
    const h = svg.clientHeight || 120;
    const t = timeRef.current;
    const mx = mouseX;

    // Three layered waves at different speeds/amplitudes
    if (pathRef1.current) {
      pathRef1.current.setAttribute('d', buildWavePath(w, h, t, 6, 1.2, 1.4, mx));
    }
    if (pathRef2.current) {
      pathRef2.current.setAttribute('d', buildWavePath(w, h, t, 4, 1.8, 2.0, mx));
    }
    if (pathRef3.current) {
      pathRef3.current.setAttribute('d', buildWavePath(w, h, t, 3, 2.5, 0.9, mx));
    }
  });

  const colorA = isDanger ? 'rgba(249,115,22,0.25)' : 'rgba(99,102,241,0.25)';
  const colorB = isDanger ? 'rgba(239,68,68,0.18)' : 'rgba(168,85,247,0.18)';
  const colorC = isDanger ? 'rgba(251,146,60,0.12)' : 'rgba(129,140,248,0.12)';

  return (
    <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
      <svg
        ref={svgRef}
        className="absolute inset-0 w-full h-full"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="waveGrad1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isDanger ? 'rgba(249,115,22,0.35)' : 'rgba(99,102,241,0.35)'} />
            <stop offset="100%" stopColor={isDanger ? 'rgba(239,68,68,0.08)' : 'rgba(168,85,247,0.08)'} />
          </linearGradient>
        </defs>
        <path ref={pathRef3} fill={colorC} />
        <path ref={pathRef2} fill={colorB} />
        <path ref={pathRef1} fill="url(#waveGrad1)" />
      </svg>
    </div>
  );
};

export const HistoryStats = ({ stats, isLoading }: HistoryStatsProps) => {
  const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);
  const { quota, loading: quotaLoading } = useUsageQuota();
  const [waveMouseX, setWaveMouseX] = useState<number | null>(null);
  const tokenCardRef = useRef<HTMLDivElement>(null);

  const handleTokenCardMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setWaveMouseX((e.clientX - rect.left) / rect.width);
  }, []);
  const handleTokenCardMouseLeave = useCallback(() => setWaveMouseX(null), []);

  useEffect(() => {
    if (!isLoading) setHasInitiallyLoaded(true);
  }, [isLoading]);

  if (!hasInitiallyLoaded && isLoading) {
    return (
      <div className="grid grid-cols-2 gap-2 px-3 pb-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 px-3 pb-3">
      <StatCard
        icon={<MessageSquare className="w-3.5 h-3.5 text-blue-400" />}
        label="Sessions"
        value={stats.totalSessions}
        animatedValue={stats.totalSessions}
        accentClass="bg-blue-500/15 border border-blue-500/20"
      />
      <StatCard
        icon={<Zap className="w-3.5 h-3.5 text-amber-400" />}
        label="Messages"
        value={stats.totalMessages}
        subValue={`~${stats.avgMessagesPerSession}/sess`}
        animatedValue={stats.totalMessages}
        accentClass="bg-amber-500/15 border border-amber-500/20"
      />
      <StatCard
        icon={<User className="w-3.5 h-3.5 text-emerald-400" />}
        label="You Sent"
        value={stats.totalUserMessages}
        animatedValue={stats.totalUserMessages}
        accentClass="bg-emerald-500/15 border border-emerald-500/20"
      />
      <StatCard
        icon={<Bot className="w-3.5 h-3.5 text-purple-400" />}
        label="AI Replied"
        value={stats.totalAssistantMessages}
        animatedValue={stats.totalAssistantMessages}
        accentClass="bg-purple-500/15 border border-purple-500/20"
      />
      <StatCard
        icon={<Wrench className="w-3.5 h-3.5 text-cyan-400" />}
        label="Tool Calls"
        value={stats.totalToolCalls}
        subValue={`${stats.uniqueToolsUsed} unique`}
        animatedValue={stats.totalToolCalls}
        accentClass="bg-cyan-500/15 border border-cyan-500/20"
      />
      <StatCard
        icon={<Clock className="w-3.5 h-3.5 text-rose-400" />}
        label="Avg Duration"
        value={formatDuration(stats.avgSessionDurationMs)}
        subValue={stats.longestSessionMs > 0 ? `max ${formatDuration(stats.longestSessionMs)}` : undefined}
        accentClass="bg-rose-500/15 border border-rose-500/20"
      />
      <StatCard
        icon={<BookOpen className="w-3.5 h-3.5 text-teal-400" />}
        label="Skills Used"
        value={stats.totalSkillActivations}
        subValue={`${stats.uniqueSkillsUsed} unique`}
        animatedValue={stats.totalSkillActivations}
        accentClass="bg-teal-500/15 border border-teal-500/20"
      />
      {/* Top skill names row */}
      {stats.topSkillNames.length > 0 && (
        <div className="col-span-2 flex items-center gap-1.5 flex-wrap px-3 py-1.5 rounded-xl bg-teal-500/[0.04] border border-teal-500/10">
          <BookOpen className="w-3 h-3 text-teal-500/60 flex-shrink-0" />
          <span className="text-[9.5px] text-teal-500/50 font-medium uppercase tracking-wider mr-0.5">
            Top Skills
          </span>
          {stats.topSkillNames.map((name) => (
            <span
              key={name}
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-teal-500/10 text-teal-300 border border-teal-500/20"
            >
              {name}
            </span>
          ))}
        </div>
      )}
      {/* ── Token Plan Usage ── */}
      <div
        ref={tokenCardRef}
        onMouseMove={handleTokenCardMouseMove}
        onMouseLeave={handleTokenCardMouseLeave}
        className="col-span-2 relative overflow-hidden flex flex-col gap-3 px-3 py-3 rounded-xl bg-black/20 border border-white/[0.06] hover:bg-black/30 transition-colors duration-150 group cursor-default"
      >

        {/* Interactive Wave Background */}
        {!quotaLoading && (
          <InteractiveWave
            percentage={quota?.limit > 0 ? quota.percentage : 100}
            mouseX={waveMouseX}
          />
        )}

        {/* Subtle top glare/glass reflection */}
        <div className="absolute inset-0 bg-gradient-to-b from-white/[0.04] to-transparent pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-2.5 w-full">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] border border-white/[0.04] shadow-sm backdrop-blur-md">
                <Sparkles className={cn(
                  "h-3.5 w-3.5",
                  !quotaLoading && quota?.limit > 0 && quota.percentage >= 90 ? "text-orange-400" : "text-indigo-400"
                )} />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold tracking-wider text-white uppercase drop-shadow-sm">
                  Plan Tokens
                </span>
                {quotaLoading ? (
                  <div className="h-4 w-12 rounded-full bg-white/[0.06] animate-pulse backdrop-blur-md" />
                ) : (
                  <span className={cn(
                    "rounded-full px-1.5 py-0.5 text-[9px] font-medium uppercase backdrop-blur-md border shadow-sm",
                    quota.percentage >= 90
                      ? "bg-red-500/20 text-red-200 border-red-500/30"
                      : "bg-indigo-500/20 text-indigo-200 border-indigo-500/30"
                  )}>
                    {quota?.planName || 'Starter'}
                  </span>
                )}
              </div>
            </div>
            {!quotaLoading && quota?.limit > 0 && (
              <div className="text-right">
                <div className="text-xs font-bold text-white drop-shadow-sm">
                  <AnimatedNumber value={quota.used} format={formatTokens} />
                  <span className="text-white/70 font-medium"> / {formatTokens(quota.limit)}</span>
                </div>
              </div>
            )}
            {!quotaLoading && quota?.limit === 0 && (
              <div className="text-[10px] font-medium text-indigo-200 bg-indigo-500/20 px-2 py-0.5 rounded-full border border-indigo-500/30 backdrop-blur-md shadow-sm">
                Unlimited
              </div>
            )}
          </div>

          {/* Breakdown without the solid progress bar since the liquid IS the progress */}
          {!quotaLoading && quota?.limit > 0 && (
            <div className="flex items-center justify-between text-[10px] backdrop-blur-sm bg-black/20 px-2 py-1 rounded-lg border border-white/[0.04]">
              <div className="text-zinc-300 font-medium flex gap-1">
                Chat usage:
                <span className="text-purple-300 font-bold drop-shadow-sm"><AnimatedNumber value={stats.inputTokensConsumed} format={formatTokens} /> in</span>
                <span className="text-zinc-500">/</span>
                <span className="text-lime-300 font-bold drop-shadow-sm"><AnimatedNumber value={stats.outputTokensConsumed} format={formatTokens} /> out</span>
              </div>
              <div className={cn("font-bold drop-shadow-sm", quota.percentage >= 90 ? "text-red-300" : "text-white/80")}>
                {quota.remaining > 0 ? `${formatTokens(quota.remaining)} left` : 'Limit reached'}
              </div>
            </div>
          )}

          {/* Loading State or Unlimited State Detail */}
          {quotaLoading && (
            <div className="space-y-2 mt-1 px-1">
              <div className="flex justify-between">
                <div className="h-3 w-32 rounded bg-white/[0.06] animate-pulse backdrop-blur-md" />
                <div className="h-3 w-16 rounded bg-white/[0.06] animate-pulse backdrop-blur-md" />
              </div>
            </div>
          )}
          {!quotaLoading && quota?.limit === 0 && (
            <div className="flex items-center justify-between text-[10px] backdrop-blur-sm bg-black/20 px-2 py-1 rounded-lg border border-white/[0.04]">
              <div className="text-zinc-300 font-medium flex gap-1">
                Chat usage:
                <span className="text-purple-300 font-bold drop-shadow-sm"><AnimatedNumber value={stats.inputTokensConsumed} format={formatTokens} /> in</span>
                <span className="text-zinc-500">/</span>
                <span className="text-lime-300 font-bold drop-shadow-sm"><AnimatedNumber value={stats.outputTokensConsumed} format={formatTokens} /> out</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
