import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { motion } from 'motion/react';
import { ArrowRight, Play } from 'lucide-react';
import FloatingLines from './FloatingLines';
import DashboardPreview from './dashboard-preview';
import { AnimatedTooltip, AnimatedTooltipItem } from './AnimatedTooltip';
import RotatingText from './RotatingText';
import TextPill from './TextPill';

const ROTATING_WORDS = [
  'Insights',
  'Automation',
  'Intelligence',
  'Analytics',
  'Optimization',
  'Performance',
];

const TEAM_MEMBERS: AnimatedTooltipItem[] = [
  {
    id: 1,
    name: 'John Doe',
    designation: 'CEO & Founder',
    image: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=100&h=100&fit=crop&crop=face',
  },
  {
    id: 2,
    name: 'Sarah Chen',
    designation: 'Head of Product',
    image: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop&crop=face',
  },
  {
    id: 3,
    name: 'Mike Rodriguez',
    designation: 'Lead Engineer',
    image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face',
  },
  {
    id: 4,
    name: 'Emily Park',
    designation: 'Design Director',
    image: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop&crop=face',
  },
];

const Hero = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ delay: 0.3 });

      tl.fromTo('.hero-badge',
        { y: 20, opacity: 0, scale: 0.9 },
        { y: 0, opacity: 1, scale: 1, duration: 0.7, ease: 'back.out(1.5)' }
      )
      .fromTo('.hero-title-line',
        { y: 80, opacity: 0 },
        { y: 0, opacity: 1, duration: 1, stagger: 0.12, ease: 'power4.out' },
        '-=0.3'
      )
      .fromTo('.hero-subtitle',
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, ease: 'power2.out' },
        '-=0.5'
      )
      .fromTo('.hero-cta',
        { y: 15, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, stagger: 0.1, ease: 'power2.out' },
        '-=0.4'
      )
      .fromTo('.hero-social-proof',
        { y: 10, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out' },
        '-=0.3'
      );
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <header
      ref={containerRef}
      className="relative min-h-[100svh] w-full flex flex-col items-center justify-start overflow-hidden bg-[#0a0f1d]"
    >
      {/* ── Animated Background: FloatingLines ── */}
      <div className="absolute inset-0 z-0 opacity-40">
        <FloatingLines
          linesGradient={['#0a1a0d', '#14361a', '#215c2a', '#9ABF00', '#C4F500']}
          enabledWaves={['top', 'middle', 'bottom']}
          lineCount={[2, 3, 2]}
          lineDistance={[10, 7, 8]}
          animationSpeed={0.5}
          interactive={false}
          parallax={false}
          bendRadius={4}
          bendStrength={-0.4}
          mouseDamping={0.04}
          bottomWavePosition={{ x: 2.0, y: -0.7, rotate: -0.8 }}
          middleWavePosition={{ x: 5.0, y: 0.0, rotate: 0.15 }}
          topWavePosition={{ x: 10.0, y: 0.5, rotate: -0.3 }}
        />
      </div>

      {/* Gradient Overlay — ensures text readability */}
      <div className="absolute inset-0 z-[1] bg-gradient-to-b from-[#0a0f1d]/40 via-transparent to-[#0a0f1d]/60 pointer-events-none" />

      {/* ── Hero Content ── */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pt-36 sm:pt-44 pb-8 flex flex-col items-center text-center">

        {/* Badge */}
        <motion.div
          className="hero-badge flex items-center gap-2 px-4 py-1.5 mb-8 rounded-full border border-[#C4F500]/30 bg-[#C4F500]/5 select-none"
        >
          <div className="w-1.5 h-1.5 rounded-full bg-[#C4F500] animate-pulse" />
          <span className="text-[11px] font-semibold tracking-[0.15em] uppercase text-[#C4F500]/80">
            Real-time data
          </span>
        </motion.div>

        {/* Headline */}
        <h1 className="mb-6 max-w-4xl mx-auto">
          <span className="hero-title-line block text-4xl sm:text-5xl md:text-6xl lg:text-[4.5rem] font-bold tracking-tight text-white leading-[1.1]">
            Build deeper connections
          </span>
          <span className="hero-title-line block text-4xl sm:text-5xl md:text-6xl lg:text-[4.5rem] font-bold tracking-tight text-white leading-[1.15]">
            with <TextPill />{' '}
            <span className="bg-gradient-to-r from-[#C4F500] via-[#C4F500]/80 to-[#9ABF00] text-transparent bg-clip-text">
              insights
            </span>
          </span>
        </h1>

        {/* Subtitle */}
        <div className="hero-subtitle max-w-xl text-sm sm:text-base md:text-lg text-neutral-400 font-medium leading-relaxed mb-10 flex flex-wrap items-center justify-center gap-1.5">
          Create stronger relationships with smarter
          <RotatingText
            texts={ROTATING_WORDS}
            mainClassName="font-bold relative"
            elementLevelClassName="text-[#C4F500] drop-shadow-[0_0_15px_rgba(196,245,0,0.4)]"
            staggerFrom="last"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "-120%" }}
            staggerDuration={0.025}
            splitLevelClassName="overflow-hidden pb-0.5 sm:pb-1 md:pb-1"
            transition={{ type: "spring", damping: 30, stiffness: 400 }}
            rotationInterval={2200}
          />
          . Get started now.
        </div>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-4 mb-10 w-full sm:w-auto">
          <a
            href="/waitlist"
            className="hero-cta group relative flex items-center justify-center gap-2.5 px-10 py-4 w-full sm:w-auto bg-gradient-to-b from-[#E2FF66] to-[#C4F500] text-black rounded-full font-extrabold text-[15px] tracking-wide transition-all duration-300 shadow-[0_8px_25px_-5px_rgba(196,245,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.5)] ring-1 ring-[#C4F500]/50 hover:shadow-[0_15px_35px_-5px_rgba(196,245,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.6)] hover:-translate-y-1 active:scale-[0.98] active:translate-y-0 overflow-hidden"
          >
            <span className="relative z-10 drop-shadow-sm">Join Waitlist</span>
            <ArrowRight className="relative z-10 w-4 h-4 transition-transform group-hover:translate-x-0.5 drop-shadow-sm" />
          </a>
          <a
            href="#features"
            className="hero-cta group flex items-center justify-center gap-2.5 px-10 py-4 w-full sm:w-auto rounded-full font-bold text-[15px] tracking-wide text-white bg-gradient-to-b from-zinc-800 to-zinc-900 border border-white/5 transition-all duration-300 shadow-[0_8px_20px_rgba(0,0,0,0.3),inset_0_2px_4px_rgba(255,255,255,0.05)] ring-1 ring-inset ring-white/5 hover:shadow-[0_12px_25px_rgba(0,0,0,0.4),inset_0_2px_4px_rgba(255,255,255,0.1)] hover:-translate-y-1 active:scale-[0.98] active:translate-y-0"
          >
            <Play className="w-3.5 h-3.5 fill-white opacity-70 group-hover:opacity-100 transition-opacity drop-shadow-md" />
            <span className="opacity-90 group-hover:opacity-100 transition-opacity drop-shadow-md">How It Works</span>
          </a>
        </div>

        {/* Social Proof */}
        <div className="hero-social-proof flex flex-col sm:flex-row items-center gap-4 sm:gap-6 mb-16 sm:mb-20">
          {/* Animated Avatars with Tooltips */}
          <div className="flex items-center justify-center pr-2">
            <AnimatedTooltip items={TEAM_MEMBERS} />
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-0.5">
              {[...Array(5)].map((_, i) => (
                <svg key={i} className="w-3 h-3 text-yellow-400 fill-yellow-400" viewBox="0 0 20 20">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
              ))}
            </div>
            <span className="text-[11px] text-neutral-500 font-medium">
              Loved by <span className="text-white font-semibold">2,000+</span> businesses
            </span>
          </div>
        </div>
        

      </div>

      {/* ── Dashboard Preview ── */}
      <div className="relative z-10 w-full px-4 sm:px-6 lg:px-8 pb-16 pt-8">
        <DashboardPreview />
        {/* ── Bottom dark fade — dissolves dashboard into darkness ── */}
        <div className="absolute bottom-0 left-0 w-full h-80 z-20 pointer-events-none" style={{ background: 'linear-gradient(to top, #0a0f1d 0%, #0a0f1d 30%, rgba(10,15,29,0.95) 45%, rgba(10,15,29,0.7) 65%, rgba(10,15,29,0.3) 85%, transparent 100%)' }} />
      </div>
    </header>
  );
};

export default Hero;
