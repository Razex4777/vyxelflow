import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Sparkles } from 'lucide-react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// ─── Step Data ──────────────────────────────────────────────────────────────

const STEPS = [
  {
    num: "01",
    sub: "Setup Phase",
    title: "Connect & Instruct",
    desc: "Link your tools (Shopify, Zendesk, Stripe) via secure auth. Give your agent a high-level goal in natural language.",
  },
  {
    num: "02",
    sub: "Cognitive Engine",
    title: "Autonomous Reasoning",
    desc: "The agent analyzes contexts, maps out required tool calls via Composio, and builds a progressive dynamic plan.",
  },
  {
    num: "03",
    sub: "Execution Phase",
    title: "Execute & Report",
    desc: "Action is taken intelligently. Tickets are resolved, posts are scheduled, or billing is updated—with complete transparency.",
  },
  {
    num: "04",
    sub: "Optimization",
    title: "Adaptive Learning",
    desc: "Feedback loops analyze the outcome of every action. The agent optimizes its future responses, scaling smarter over time.",
  }
];

// ─── Dashed Curved Arrow ────────────────────────────────────────────────────

function CurvedArrow({ flip }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 120 50"
      fill="none"
      className="w-full h-full"
      style={flip ? { transform: 'scaleY(-1)' } : undefined}
    >
      <path
        d="M4 46 C30 -10, 90 -10, 116 46"
        stroke="url(#arrowGrad)"
        strokeWidth="1.5"
        strokeDasharray="5 5"
        fill="none"
        strokeLinecap="round"
      />
      {/* Arrowhead */}
      <polygon points="116,46 108,40 112,50" fill="#C4F500" opacity="0.7" />
      <defs>
        <linearGradient id="arrowGrad" x1="0" y1="0" x2="120" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#196164" />
          <stop offset="100%" stopColor="#C4F500" />
        </linearGradient>
      </defs>
    </svg>
  );
}

// ─── Process Card ───────────────────────────────────────────────────────────

interface StepCardProps {
  num: string;
  sub: string;
  title: string;
  desc: string;
  isEven: boolean;
}

function StepCard({ num, sub, title, desc, isEven }: StepCardProps) {
  const borderColor = isEven ? '#C4F500' : '#196164';
  const glowColor = isEven ? 'rgba(196,245,0,0.08)' : 'rgba(25,97,100,0.06)';

  return (
    <div
      className={`
        process-card group relative rounded-[22px] p-8 md:p-9
        bg-white/[0.02]
        border transition-all duration-500 ease-out
        hover:bg-white/[0.05]
        hover:-translate-y-3
      `}
      style={{
        borderColor,
        boxShadow: `0 0 40px ${glowColor}, inset 0 1px 0 rgba(255,255,255,0.03)`,
      }}
    >
      {/* Corner glow accent */}
      <div
        className="pointer-events-none absolute top-0 right-0 w-[120px] h-[120px] rounded-tr-[22px] opacity-40 group-hover:opacity-70 transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle at top right, ${glowColor}, transparent 70%)`,
        }}
      />

      {/* Outlined Number */}
      <div
        className="text-[64px] md:text-[76px] font-black leading-none mb-6 text-transparent select-none transition-all duration-500 group-hover:scale-105 origin-left"
        style={{
          WebkitTextStroke: `1.5px ${borderColor}`,
          fontFamily: "'Inter', sans-serif",
          filter: isEven ? 'drop-shadow(0 0 12px rgba(196,245,0,0.15))' : 'none',
        }}
      >
        {num}
      </div>

      {/* Content */}
      <div className="relative z-10">
        <span
          className="inline-block text-[12px] font-semibold tracking-[0.15em] uppercase mb-3 px-2.5 py-1 rounded-full border"
          style={{
            color: borderColor,
            borderColor: `${borderColor}33`,
            backgroundColor: `${borderColor}0D`,
          }}
        >
          {sub}
        </span>
        <h4 className="text-[20px] md:text-[22px] font-bold text-white mb-3 leading-tight group-hover:text-[#C4F500] transition-colors duration-400">
          {title}
        </h4>
        <p className="text-[14px] md:text-[15px] text-white/55 leading-relaxed mb-0 group-hover:text-white/70 transition-colors duration-400">
          {desc}
        </p>
      </div>
    </div>
  );
}

// ─── Section Component ──────────────────────────────────────────────────────

export default function HowItWorksSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(() => {
    // Header reveal
    gsap.fromTo('.hiw-header',
      { y: 60, opacity: 0, rotationX: -10 },
      {
        y: 0, opacity: 1, rotationX: 0, duration: 1, stagger: 0.15, ease: 'back.out(1.5)',
        scrollTrigger: { trigger: sectionRef.current, start: 'top 80%' },
      }
    );

    // Cards stagger reveal
    gsap.fromTo('.process-card',
      { y: 120, opacity: 0, scale: 0.9, rotationX: 30, rotationY: (i) => i % 2 === 0 ? 20 : -20, transformOrigin: 'top center' },
      {
        y: 0, opacity: 1, scale: 1, rotationX: 0, rotationY: 0, duration: 1.2, stagger: 0.2, ease: 'back.out(1.4)',
        scrollTrigger: { trigger: '.process-grid', start: 'top 85%' },
      }
    );

    // Arrow fade-in
    gsap.fromTo('.process-arrow',
      { opacity: 0, scale: 0.8 },
      {
        opacity: 1, scale: 1, duration: 0.6, stagger: 0.2, delay: 0.6, ease: 'power2.out',
        scrollTrigger: { trigger: '.process-grid', start: 'top 80%' },
      }
    );
  }, { scope: sectionRef });

  return (
    <section ref={sectionRef} id="how-it-works" className="relative pb-16 pt-20 md:pb-24 md:pt-28 overflow-hidden">
      <div className="relative z-10 w-full max-w-[1400px] mx-auto px-5 sm:px-6 lg:px-8">

        {/* ── Header Area ── */}
        <div className="flex flex-col lg:flex-row items-end justify-between gap-8 mb-16 lg:mb-24">
          <div className="w-full lg:w-1/2">
            <div className="hiw-header inline-flex items-center gap-2.5 mb-5">
              <span className="flex items-center justify-center w-7 h-7 rounded-full bg-[#196164]/20 text-[#C4F500]">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <span className="text-[#C4F500] font-bold tracking-[0.2em] uppercase text-[13px]">
                Work Process
              </span>
            </div>

            <h2 className="hiw-header text-[36px] md:text-[48px] lg:text-[54px] font-bold text-white tracking-[-0.025em] leading-[1.1]">
              Unleash Business's <br className="hidden md:block" />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C4F500] via-[#d4ff4a] to-[#9ABF00]">Hidden Potential</span>
            </h2>
          </div>

          <div className="w-full lg:w-[40%] pb-2">
            <p className="hiw-header text-[16px] md:text-[17px] text-white/50 leading-relaxed m-0">
              Transform your operational efficiency by deploying AI agents that
              understand context, map intelligent workflows, and execute
              autonomously with complete transparency.
            </p>
          </div>
        </div>

        {/* ── Process Cards Grid ── */}
        <div className="process-grid relative" style={{ perspective: '1200px' }}>
          {/* Cards Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 xl:gap-5" style={{ transformStyle: 'preserve-3d' }}>
            {STEPS.map((step, idx) => {
              const isEven = idx % 2 !== 0;
              return (
                <div
                  key={step.num}
                  className={`relative ${isEven ? 'xl:-translate-y-8' : 'xl:translate-y-8'}`}
                >
                  <StepCard
                    num={step.num}
                    sub={step.sub}
                    title={step.title}
                    desc={step.desc}
                    isEven={isEven}
                  />
                </div>
              );
            })}
          </div>

          {/* Connecting Arrows (desktop only) — positioned between card columns */}
          <div className="hidden xl:block absolute inset-0 pointer-events-none z-30">
            {/* Arrow 1→2 (curves up) */}
            <div className="process-arrow absolute w-[100px] h-[45px]" style={{ left: '22%', top: '35%' }}>
              <CurvedArrow />
            </div>
            {/* Arrow 2→3 (curves down / flipped) */}
            <div className="process-arrow absolute w-[100px] h-[45px]" style={{ left: '47%', top: '45%' }}>
              <CurvedArrow flip />
            </div>
            {/* Arrow 3→4 (curves up) */}
            <div className="process-arrow absolute w-[100px] h-[45px]" style={{ left: '72%', top: '35%' }}>
              <CurvedArrow />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
