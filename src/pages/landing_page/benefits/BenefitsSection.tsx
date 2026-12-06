import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
import { ArrowRight, Sparkles, Shield, Zap, Layers, TrendingUp } from 'lucide-react';
import './BenefitsSection.css';

// ─── Agent Cards ────────────────────────────────────────────────────────────

const AGENT_CARDS = [
  {
    id: 1,
    image: '/images/benefits/benefit_1.webp',
    title: 'LiquidityBot',
    subtitle: 'Yield optimization v3',
  },
  {
    id: 2,
    image: '/images/benefits/benefit_2.webp',
    title: 'RiskGuard',
    subtitle: 'Real-time monitoring',
  },
  {
    id: 3,
    image: '/images/benefits/benefit_3.webp',
    title: 'LedgerCore',
    subtitle: 'Multi-chain reconcile',
  },
  {
    id: 4,
    image: '/images/benefits/benefit_4.webp',
    title: 'ComplianceAI',
    subtitle: 'Automated KYB/AML',
  },
];

// ─── Benchmark Data ─────────────────────────────────────────────────────────

interface MetricGroup {
  id: string;
  label: string;
  vyxell: number;
  otherAI: number;
  human: number;
  vyxellDisplay: string;
  otherDisplay: string;
  humanDisplay: string;
  maxNorm: number;
}

const METRICS: MetricGroup[] = [
  { id: 'response', label: 'Avg Response\nTime', vyxell: 0.8, otherAI: 4.5, human: 300, vyxellDisplay: '0.8s', otherDisplay: '4.5s', humanDisplay: '5m+', maxNorm: 300 },
  { id: 'accuracy', label: 'Intent\nAccuracy', vyxell: 96.4, otherAI: 78, human: 92, vyxellDisplay: '96.4%', otherDisplay: '78%', humanDisplay: '92%', maxNorm: 100 },
  { id: 'concurrent', label: 'Concurrent\nConvos', vyxell: 10000, otherAI: 150, human: 5, vyxellDisplay: '∞', otherDisplay: '150', humanDisplay: '5', maxNorm: 10000 },
  { id: 'cost', label: 'Cost Per\nResolution', vyxell: 0.15, otherAI: 1.25, human: 8.50, vyxellDisplay: '$0.15', otherDisplay: '$1.25', humanDisplay: '$8.50', maxNorm: 8.50 },
  { id: 'uptime', label: 'System\nAvailability', vyxell: 99.99, otherAI: 95, human: 24, vyxellDisplay: '99.99%', otherDisplay: '95%', humanDisplay: '24%', maxNorm: 100 },
  { id: 'resolution', label: 'First-Contact\nResolution', vyxell: 85, otherAI: 60, human: 75, vyxellDisplay: '85%', otherDisplay: '60%', humanDisplay: '75%', maxNorm: 100 },
  { id: 'leads', label: 'Resolution\nSpeed', vyxell: 120, otherAI: 35, human: 3, vyxellDisplay: '120/m', otherDisplay: '35/m', humanDisplay: '3/m', maxNorm: 120 },
  { id: 'conversion', label: 'Lead\nConversion', vyxell: 38, otherAI: 18, human: 25, vyxellDisplay: '38%', otherDisplay: '18%', humanDisplay: '25%', maxNorm: 100 },
];

const ACCENT = '#c5f04a';

// ─── Vertical Bar Group ─────────────────────────────────────────────────────

const BAR_COLORS = { vyxell: ACCENT, otherAI: '#4a5568', human: '#2d2d3a' };

// ─── 3D Bar (CSS skew trick — no container perspective needed) ───────────────

const DEPTH = 12; // px — thickness of the 3D side/top face

interface Bar3DProps {
  height: string;
  frontColor: string;
  sideColor: string;
  topColor: string;
  glow?: string;
  className?: string;
}

function Bar3D({ height, frontColor, sideColor, topColor, glow, className = '' }: Bar3DProps) {
  return (
    <div
      className={`bar-animate relative ${className}`}
      data-height={height}
      style={{ width: 28, minWidth: 24, height: '0%' }}
    >
      {/* Front face */}
      <div
        className="absolute inset-0"
        style={{
          background: frontColor,
          boxShadow: glow || 'none',
        }}
      />
      {/* Right face (skewY creates the depth illusion) */}
      <div
        className="absolute top-0 h-full"
        style={{
          width: DEPTH,
          right: -DEPTH,
          background: sideColor,
          transform: `skewY(-45deg)`,
          transformOrigin: 'top left',
        }}
      >
        {/* Subtle inner highlight for realism */}
        <div className="absolute inset-0 bg-gradient-to-l from-black/20 to-transparent" />
      </div>
      {/* Top face (skewX creates the top plane) */}
      <div
        className="absolute left-0"
        style={{
          width: '100%',
          height: DEPTH,
          top: -DEPTH,
          background: topColor,
          transform: `skewX(-45deg)`,
          transformOrigin: 'bottom left',
        }}
      >
        {/* Subtle gloss on top */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent" />
      </div>
    </div>
  );
}

function BarGroup({ metric, isHighlighted }: { metric: MetricGroup; isHighlighted: boolean }) {
  const getHeight = (val: number) => Math.min(Math.max((val / metric.maxNorm) * 100, 5), 100);

  return (
    <div className="flex flex-col items-center gap-2 flex-1 min-w-0">
      {/* Increased padding & gap to prevent the 3D faces from overlapping the neighboring bars/labels */}
      <div className="flex items-end gap-[18px] md:gap-[20px] h-[140px] md:h-[180px] w-full justify-center pt-8 pb-2">
        
        {/* Vyxell */}
        <div className="flex flex-col items-center justify-end h-full">
          {/* Changed pb-3 to create space below the text so the 12px 3D-lid doesn't overlap it */}
          <span className="bar-value-label pb-2 md:pb-3 text-[9px] md:text-[10px] font-bold tabular-nums whitespace-nowrap" style={{ color: ACCENT, opacity: 0 }}>
            {metric.vyxellDisplay}
          </span>
          <Bar3D
            height={`${getHeight(metric.vyxell)}%`}
            frontColor={`linear-gradient(to top, #7d9e00, ${ACCENT})`}
            sideColor="#9abf00"
            topColor="#e2ff7a"
            glow={isHighlighted ? `0 0 24px ${ACCENT}50, 0 0 6px ${ACCENT}30` : `0 0 8px ${ACCENT}10`}
          />
        </div>

        {/* Other AI */}
        <div className="flex flex-col items-center justify-end h-full">
          <span className="bar-value-label pb-2 md:pb-3 text-[8px] md:text-[9px] font-semibold tabular-nums text-[#8b97b0] whitespace-nowrap" style={{ opacity: 0 }}>
            {metric.otherDisplay}
          </span>
          <Bar3D
            height={`${getHeight(metric.otherAI)}%`}
            frontColor="linear-gradient(to top, #1f2735, #354157)"
            sideColor="#283344"
            topColor="#4a5873"
          />
        </div>

        {/* Human */}
        <div className="flex flex-col items-center justify-end h-full">
          <span className="bar-value-label pb-2 md:pb-3 text-[8px] md:text-[9px] font-semibold tabular-nums text-zinc-500 whitespace-nowrap" style={{ opacity: 0 }}>
            {metric.humanDisplay}
          </span>
          <Bar3D
            height={`${getHeight(metric.human)}%`}
            frontColor="linear-gradient(to top, #14161a, #242830)"
            sideColor="#1a1c22"
            topColor="#333842"
          />
        </div>
      </div>
      <span className="text-[8px] md:text-[10px] text-zinc-400 uppercase font-bold tracking-widest text-center whitespace-pre-line leading-[1.3] metric-label mt-2" style={{ opacity: 0 }}>
        {metric.label}
      </span>
    </div>
  );
}

// ─── Main Section ───────────────────────────────────────────────────────────

export default function BenefitsSection() {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    // Reveal cards
    gsap.from('.agent-card', {
      scrollTrigger: {
        trigger: containerRef.current,
        start: 'top 60%',
      },
      y: 40,
      opacity: 0,
      stagger: 0.1,
      duration: 0.8,
      ease: 'power3.out'
    });

    // Chart animations — simplified to reduce Long Task duration.
    // ⚡ Previously animated 56 DOM elements simultaneously (24 bars + 24 labels + 8 metrics).
    // Now uses a single batch with CSS transitions for labels instead of GSAP.
    const chartST = ScrollTrigger.create({
      trigger: '.chart-container',
      start: 'top 80%',
      once: true,
      onEnter: () => {
        // Animate bars with reduced stagger
        gsap.to('.bar-animate', {
          height: (_i: number, el: HTMLElement) => el.getAttribute('data-height'),
          duration: 0.8,
          ease: 'power2.out',
          stagger: 0.04,
        });
        // Fade in labels and metrics via class toggle (CSS handles the transition)
        setTimeout(() => {
          document.querySelectorAll('.bar-value-label, .metric-label').forEach((el) => {
            (el as HTMLElement).style.opacity = '1';
            (el as HTMLElement).style.transform = 'translateY(0)';
          });
        }, 300);
      },
    });

  }, { scope: containerRef });

  return (
    <section id="benefits" ref={containerRef} className="relative pb-24 pt-16 md:pb-32 md:pt-20 overflow-hidden z-10">
      <div className="max-w-[1400px] mx-auto px-5 sm:px-6 lg:px-8">

        {/* ═══ Single Unified Block ═══ */}
        <div className="relative bg-gradient-to-b from-[#1E2028] via-[#15161A] to-[#0A0C0F] border border-white/[0.06] rounded-[32px] md:rounded-[48px] overflow-hidden shadow-2xl">

          {/* Grid bg */}
          <div className="absolute inset-0 benefits-hero-bg opacity-40 pointer-events-none" />
          {/* Top accent line */}
          <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-[#C4F500]/20 to-transparent" />

          {/* ─── Top: Hero Content + Cards ─── */}
          <div className="relative z-10 p-8 md:p-14 lg:p-20 pb-0 md:pb-0 lg:pb-0">
            <div className="flex flex-col lg:flex-row gap-16 lg:gap-10">

              {/* Left */}
              <div className="w-full lg:w-[45%] flex flex-col justify-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1A1F1C] border border-[#273621] w-fit mb-8">
                  <div className="w-2 h-2 rounded-full bg-[#C4F500] shadow-[0_0_8px_rgba(196,245,0,0.6)]" />
                  <span className="text-[#C4F500] text-[11px] font-bold tracking-[0.15em] uppercase">Neural Treasury Layer</span>
                </div>

                <h2 className="text-[42px] md:text-[54px] lg:text-[66px] font-extrabold text-white leading-[1.05] tracking-[-0.03em] mb-10">
                  Deploy <br />autonomous <br />
                  <span className="benefits-luxury-gradient">financial agents.</span>
                </h2>

                <div className="flex items-center gap-5 mb-10 flex-wrap">
                  {[
                    { icon: Zap, label: 'Smart Liquidity' },
                    { icon: Shield, label: 'Auto Hedging' },
                    { icon: Layers, label: 'Live Ledger' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2">
                      <div className="flex items-center justify-center w-6 h-6 rounded-full bg-[#1A1F1C] border border-white/10">
                        <item.icon className="w-3 h-3 text-[#C4F500]" />
                      </div>
                      <span className="text-white text-[13px] font-semibold">{item.label}</span>
                    </div>
                  ))}
                </div>

                <div className="w-full h-[1px] bg-gradient-to-r from-white/10 to-transparent mb-10" />

                <div className="flex flex-col sm:flex-row sm:items-start gap-10">
                  <p className="text-white/40 text-[15px] leading-[1.75] max-w-[280px]">
                    Our neural engine continuously monitors 40+ liquidity venues to optimize your treasury's yield while maintaining zero-trust security protocols.
                  </p>
                  <div className="flex flex-col gap-8 border-l border-white/10 pl-6 sm:pl-8">
                    <div>
                      <div className="text-white font-bold text-[22px] mb-1 tabular-nums">24/7</div>
                      <div className="text-white/25 text-[10px] uppercase tracking-widest font-bold">Active Monitoring</div>
                    </div>
                    <div>
                      <div className="text-white font-bold text-[22px] mb-1 tabular-nums">0.02s</div>
                      <div className="text-white/25 text-[10px] uppercase tracking-widest font-bold">Execution Time</div>
                    </div>
                  </div>
                </div>

                <div className="mt-12">
                  <button className="group relative flex items-center justify-center gap-2.5 px-8 py-3.5 bg-gradient-to-b from-[#E2FF66] to-[#C4F500] text-black rounded-full font-extrabold text-[14px] tracking-wide transition-all duration-300 shadow-[0_8px_25px_-5px_rgba(196,245,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.5)] ring-1 ring-[#C4F500]/50 hover:shadow-[0_15px_35px_-5px_rgba(196,245,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.6)] hover:-translate-y-1 active:scale-[0.98] active:translate-y-0 overflow-hidden w-fit">
                    <span className="relative z-10 drop-shadow-sm flex items-center gap-2">Activate Agents <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" /></span>
                  </button>
                </div>
              </div>

              {/* Right – Cards Grid */}
              <div className="w-full lg:w-[55%] grid grid-cols-1 sm:grid-cols-2 gap-4">
                {AGENT_CARDS.map((card) => (
                  <div key={card.id} className="agent-card relative rounded-[24px] overflow-hidden aspect-[4/3] group border border-white/[0.05]">
                    <img src={card.image} alt={card.title} className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                    <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(to top, #000000 0%, rgba(0,0,0,0.85) 25%, rgba(0,0,0,0.4) 50%, rgba(0,0,0,0.15) 70%, rgba(0,0,0,0.05) 85%, transparent 100%)' }} />
                    <div className="absolute bottom-5 left-5 right-5">
                      <h4 className="text-white font-bold text-[18px] mb-0.5 drop-shadow-lg">{card.title}</h4>
                      <p className="text-white/50 text-[13px] drop-shadow-md">{card.subtitle}</p>
                    </div>
                  </div>
                ))}
              </div>

            </div>
          </div>

          {/* ─── Divider ─── */}
          <div className="relative z-10 mx-8 md:mx-14 lg:mx-20 mt-16 mb-0">
            <div className="h-[1px] bg-gradient-to-r from-transparent via-white/[0.08] to-transparent" />
          </div>

          {/* ─── Bottom: Benchmark Dashboard ─── */}
          <div className="relative z-10 p-6 md:p-10 lg:px-20 lg:py-14">

            {/* Chart Header */}
            <div className="flex items-center justify-between mb-8">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <Sparkles className="w-4 h-4 text-[#C4F500]" />
                  <h4 className="text-[15px] md:text-[17px] font-bold text-white tracking-tight">Benchmark Comparison</h4>
                  <span className="flex items-center gap-0.5 text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                    <TrendingUp className="w-2.5 h-2.5" />+312%
                  </span>
                </div>
                <p className="text-[12px] text-zinc-500">Vyxell vs other AI platforms vs human agents — 8 key metrics</p>
              </div>

              {/* Legend */}
              <div className="hidden md:flex items-center gap-5">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: ACCENT }} />
                  <span className="text-zinc-400 text-[11px] font-semibold">Vyxell AI</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#4a5568' }} />
                  <span className="text-zinc-500 text-[11px] font-semibold">Other AI</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#2d2d3a' }} />
                  <span className="text-zinc-600 text-[11px] font-semibold">Human</span>
                </div>
              </div>
            </div>

            {/* Chart — inner dark panel */}
            <div className="chart-container relative rounded-2xl bg-gradient-to-b from-zinc-800/30 to-zinc-900/50 border border-white/[0.06] p-5 md:p-7 overflow-hidden shadow-[inset_0_2px_20px_rgba(0,0,0,0.5)]">
              {/* Ambient glow */}
              <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-[300px] h-[150px] rounded-full blur-[100px] pointer-events-none" style={{ background: `radial-gradient(circle, ${ACCENT}0a 0%, transparent 70%)` }} />

              {/* Guide lines */}
              <div className="absolute inset-x-5 top-5 bottom-[60px] flex flex-col justify-between pointer-events-none z-0">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="w-full h-[1px] bg-white/[0.025]" />
                ))}
              </div>

              {/* Bars */}
              <div className="overflow-x-auto hide-scrollbar relative z-10 -mx-5 px-5 md:-mx-7 md:px-7 pb-2">
                <div className="min-w-[800px] lg:min-w-0 flex items-end gap-2 md:gap-3 pr-4">
                  {METRICS.map((metric) => (
                    <BarGroup key={metric.id} metric={metric} isHighlighted={metric.id === 'concurrent'} />
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Stats */}
            <div className="flex items-center flex-wrap gap-y-3 mt-6 pt-5 border-t border-white/[0.04]">
              {[
                { label: 'Total Metrics', value: '8', style: { color: '#fff' } },
                { label: 'Peak Advantage', value: '500x', style: { color: ACCENT } },
                { label: 'Avg Lead', value: '+47%', style: { color: '#fff' } },
                { label: 'Cost Savings', value: '99.9%', style: { color: ACCENT } },
              ].map((stat, i) => (
                <div key={stat.label} className="flex items-center">
                  {i > 0 && <div className="w-px h-6 bg-white/[0.06] mx-5 md:mx-6" />}
                  <div>
                    <p className="text-[9px] text-zinc-500 uppercase tracking-wider font-medium mb-0.5">{stat.label}</p>
                    <p className="text-[15px] font-bold tabular-nums" style={stat.style}>{stat.value}</p>
                  </div>
                </div>
              ))}
            </div>

          </div>

        </div>

      </div>
    </section>
  );
}
