import { useRef, memo } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import './TestimonialsSection.css';

gsap.registerPlugin(ScrollTrigger);

// ─── Testimonial Data ─────────────────────────────────────────────────────────

interface Testimonial {
  name: string;
  role: string;
  quote: string;
  avatar: string;
  accentColor: string;
}

const ROW_1: Testimonial[] = [
  {
    name: 'Yacine Belkacem',
    role: 'CTO @ DzTech Solutions',
    quote: 'Vyxell didn\'t just speed up our workflow—it completely redefined it. We cut operational lag by 90% while maintaining full compliance across our ledgers.',
    avatar: 'YB',
    accentColor: '#34D399',
  },
  {
    name: 'Amina Bouzid',
    role: 'VP Operations @ Djezzy Digital',
    quote: 'The zero-trust architecture gave us total confidence to automate our most sensitive workflows. It\'s like having an elite devops team running 24/7.',
    avatar: 'AB',
    accentColor: '#8B5CF6',
  },
  {
    name: 'Karim Hasnaoui',
    role: 'Founder @ AlgeriaFinance',
    quote: 'We deployed the autonomous agents last quarter. First-contact resolution skyrocketed to 88% and our support overhead dropped by half. The results are unreal.',
    avatar: 'KH',
    accentColor: '#FB923C',
  },
  {
    name: 'Sara Boumaza',
    role: 'Lead Engineer @ Ooredoo Labs',
    quote: 'Integration was incredibly smooth. Within two days, agents were handling API rate limits and routing traffic intelligently. Absolutely robust engineering.',
    avatar: 'SB',
    accentColor: '#38BDF8',
  },
  {
    name: 'Raouf Bencherif',
    role: 'Director of AI @ Sonatrach Digital',
    quote: 'The real-time multi-chain reconcile feature saved us during peak market volatility. It processes data at a scale our human team simply couldn\'t match.',
    avatar: 'RB',
    accentColor: '#FB7185',
  },
];

const ROW_2: Testimonial[] = [
  {
    name: 'Nassima Khelifi',
    role: 'CEO @ Casbah Commerce',
    quote: 'Scaling customer service used to mean hiring armies of agents. Now, Vyxell handles 10,000+ concurrent conversations seamlessly. The ROI is undeniable.',
    avatar: 'NK',
    accentColor: '#D946EF',
  },
  {
    name: 'Sofiane Rahmani',
    role: 'Product Lead @ Yassir HQ',
    quote: 'The interface is beautiful, but the brain underneath is what sets it apart. It anticipates user needs and resolves tickets before they even escalate.',
    avatar: 'SR',
    accentColor: '#22D3EE',
  },
  {
    name: 'Djamila Ait Kaci',
    role: 'Head of Infra @ Cevital Tech',
    quote: 'Running on a proprietary neural engine without hallucinating or breaking compliance gives us total peace of mind. Nothing else comes close.',
    avatar: 'DA',
    accentColor: '#A3E635',
  },
  {
    name: 'Mehdi Tounsi',
    role: 'Growth Lead @ Temtem One',
    quote: 'Since activating the sales agents, our lead conversion rate jumped 23%. It follows up instantly, qualifies leads accurately, and never sleeps.',
    avatar: 'MT',
    accentColor: '#F97316',
  },
  {
    name: 'Meriem Boudiaf',
    role: 'COO @ Numidian Labs',
    quote: 'Cost per resolution went from $9.00 down to $0.12. It\'s not just an improvement—it\'s a complete paradigm shift for our profit margins.',
    avatar: 'MB',
    accentColor: '#818CF8',
  },
];

// ─── Star SVG ─────────────────────────────────────────────────────────────────

const STAR = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="#C4F500" stroke="none">
    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
  </svg>
);

const STARS = (
  <div className="flex items-center gap-0.5" aria-label="5 out of 5 stars">
    {STAR}{STAR}{STAR}{STAR}{STAR}
  </div>
);

// ─── Card — ultra-lightweight, zero blur, zero filter ─────────────────────────

const TestimonialCard = memo(function TestimonialCard({ data }: { data: Testimonial }) {
  return (
    <div className="testi-card w-[340px] md:w-[400px] flex-shrink-0 rounded-[20px] border border-white/[0.06] p-6 md:p-7"
         style={{
           background: 'linear-gradient(168deg, #161a14 0%, #111318 50%, #0c0e12 100%)',
         }}>

      {/* Quote icon */}
      <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-4"
           style={{
             background: `${data.accentColor}10`,
             border: `1px solid ${data.accentColor}15`,
           }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={`${data.accentColor}99`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V21z" />
          <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
        </svg>
      </div>

      {/* Stars */}
      <div className="mb-3">{STARS}</div>

      {/* Quote */}
      <p className="text-zinc-300 text-[14px] md:text-[15px] leading-[1.75] font-medium mb-5">
        "{data.quote}"
      </p>

      {/* Author */}
      <div className="flex items-center gap-3 pt-4 border-t border-white/[0.04]">
        <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
             style={{
               background: `linear-gradient(135deg, ${data.accentColor}, ${data.accentColor}88)`,
             }}>
          <span className="text-white font-bold text-[10px] tracking-wider">{data.avatar}</span>
        </div>
        <div>
          <h4 className="text-white text-[13px] font-bold tracking-tight">{data.name}</h4>
          <p className="text-zinc-500 text-[11px] font-medium">{data.role}</p>
        </div>
      </div>
    </div>
  );
});

// ─── Marquee Row — pure CSS animation, zero JS cost ───────────────────────────

const MarqueeRow = memo(function MarqueeRow({
  items,
  direction,
}: {
  items: Testimonial[];
  direction: 'left' | 'right';
}) {
  const cls = direction === 'left' ? 'marquee-left' : 'marquee-right';

  return (
    <div className={`marquee-track ${cls}`}>
      {items.map((t, i) => (
        <div key={`a-${i}`} className="px-3">
          <TestimonialCard data={t} />
        </div>
      ))}
      {items.map((t, i) => (
        <div key={`b-${i}`} className="px-3" aria-hidden="true">
          <TestimonialCard data={t} />
        </div>
      ))}
    </div>
  );
});

// ─── Section ──────────────────────────────────────────────────────────────────

export default function TestimonialsSection() {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.fromTo('.testimonials-header',
      { y: 24, opacity: 0 },
      {
        y: 0, opacity: 1, duration: 0.6, ease: 'power3.out',
        scrollTrigger: { trigger: containerRef.current, start: 'top 85%' },
      }
    );

    gsap.fromTo('.marquee-wrapper',
      { opacity: 0, y: 40 },
      {
        y: 0, opacity: 1, duration: 1, ease: 'power3.out',
        scrollTrigger: { trigger: '.marquee-wrapper', start: 'top 95%' },
      }
    );

    // ⚡ Marquee scroll handled by pure CSS @keyframes — zero JS main-thread cost.
  }, { scope: containerRef });

  return (
    <section id="testimonials" ref={containerRef} className="relative py-24 md:py-32 overflow-hidden z-10">
      <div className="max-w-[1400px] mx-auto px-5 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="testimonials-header text-center mb-16 md:mb-20">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1A1F1C] border border-[#273621] w-fit mb-6">
            <div className="w-2 h-2 rounded-full bg-[#C4F500] shadow-[0_0_8px_rgba(196,245,0,0.6)]" />
            <span className="text-[#C4F500] text-[11px] font-bold tracking-[0.15em] uppercase">Trusted by Visionaries</span>
          </div>
          <h2 className="text-[42px] md:text-[54px] lg:text-[66px] font-extrabold text-white leading-[1.05] tracking-[-0.03em] mb-6">
            Autonomous teams. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C4F500] via-[#d4ff4a] to-[#9ABF00]">Impossible results.</span>
          </h2>
          <p className="mt-4 text-[16px] md:text-[18px] text-zinc-400 max-w-[500px] mx-auto">
            See how forward-thinking companies are using Vyxell to dominate their sectors.
          </p>
        </div>

      </div>

      {/* Marquee — full bleed, pure CSS animation */}
      <div className="marquee-wrapper relative w-full flex flex-col gap-6 md:gap-8 overflow-hidden">

        {/* Edge fade masks */}
        <div className="absolute top-0 left-0 w-20 md:w-48 h-full bg-gradient-to-r from-[#0A0C0F] via-[#0A0C0F]/80 to-transparent z-20 pointer-events-none" />
        <div className="absolute top-0 right-0 w-20 md:w-48 h-full bg-gradient-to-l from-[#0A0C0F] via-[#0A0C0F]/80 to-transparent z-20 pointer-events-none" />

        <MarqueeRow items={ROW_1} direction="left" />
        <MarqueeRow items={ROW_2} direction="right" />
      </div>
    </section>
  );
}
