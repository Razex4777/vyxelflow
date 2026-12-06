import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isPrelaunchMode } from '../../../utils/prelaunch';
import './CtaSection.css';

gsap.registerPlugin(ScrollTrigger);

// Same launch gate as the navbar's Get Started button: before launch the CTA
// collects waitlist signups, after launch it opens registration.
const IS_PRELAUNCH_MODE = isPrelaunchMode();

// ─── Dot Pattern SVG for yellow field ─────────────────────────────────────────

const DotPattern = () => (
  <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.12]" aria-hidden="true">
    <defs>
      <pattern id="ctaDots" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.2" fill="#0a0f1d" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#ctaDots)" />
  </svg>
);

// ─── Main CTA Section ─────────────────────────────────────────────────────────

const CtaSection = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.fromTo(cardRef.current,
      { y: 40, opacity: 0, scale: 0.97 },
      {
        y: 0, opacity: 1, scale: 1, duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: containerRef.current, start: 'top 85%' },
      }
    );
  }, { scope: containerRef });

  return (
    <section ref={containerRef} className="relative py-12 md:py-16 lg:py-20 overflow-hidden z-10 px-5 sm:px-6 lg:px-8">
      <div className="max-w-[1400px] w-full mx-auto">
        <div
          ref={cardRef}
          className="cta-card-wrapper relative flex flex-col md:flex-row rounded-[24px] md:rounded-[28px] overflow-hidden border border-white/[0.06]"
        >

          {/* ── Left Panel — Dark ─────────────────────────────── */}
          <div
            className="flex-1 md:flex-[1.3] px-8 py-8 md:px-12 md:py-9 lg:px-16 lg:py-10 flex flex-col justify-center relative overflow-hidden"
            style={{
              background: 'linear-gradient(145deg, #131a16 0%, #0d1117 50%, #0a0f1d 100%)',
              zIndex: 1,
            }}
          >
            {/* Ambient glow top-left */}
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(ellipse_at_top_left,rgba(196,245,0,0.07),transparent_50%)] pointer-events-none" />

            {/* Subtle grid overlay on dark side */}
            <div
              className="absolute inset-0 pointer-events-none opacity-[0.03]"
              style={{
                backgroundImage: 'linear-gradient(rgba(196,245,0,1) 1px, transparent 1px), linear-gradient(90deg, rgba(196,245,0,1) 1px, transparent 1px)',
                backgroundSize: '40px 40px',
              }}
            />

            <h2 className="cta-title text-3xl md:text-4xl lg:text-[44px] font-extrabold tracking-[-0.03em] leading-[1.1] mb-3 md:mb-4 relative z-10 md:pr-14">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C4F500] via-[#e8ff80] to-[#C4F500] cta-title-shimmer">
                Let's Do Great!
              </span>
            </h2>
            <p className="text-zinc-400 text-sm md:text-base lg:text-lg max-w-lg font-medium leading-relaxed relative z-10 md:pr-14">
              Dictum ultrices porttitor amet nec sollicitudin mi molestie
            </p>
          </div>

          {/* ── Right Panel — Bright with dot pattern ─────────── */}
          <div
            className="flex-1 lg:flex-[1] px-8 py-8 md:py-9 lg:py-10 flex flex-col justify-center relative overflow-hidden cta-right-panel"
            style={{
              background: 'linear-gradient(135deg, #C4F500 0%, #b8e600 40%, #a2cc00 100%)',
              zIndex: 2,
            }}
          >
            {/* Dot pattern background */}
            <DotPattern />

            {/* Light reflection */}
            <div className="absolute top-0 right-0 w-full h-full bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.25),transparent_55%)] pointer-events-none" />

            <div className="w-full flex justify-between items-center flex-row gap-4 lg:gap-8 relative z-10 lg:pl-4">

              {/* Avatars & Stats */}
              <div className="flex items-center gap-3 lg:gap-4 min-w-0">
                {/* Overlapping Avatars */}
                <div className="flex -space-x-3 flex-shrink-0">
                  {['YB', 'AB', 'SR'].map((initials, i) => (
                    <div
                      key={i}
                      className="w-10 h-10 lg:w-12 lg:h-12 rounded-full border-[2.5px] border-[#C4F500] flex items-center justify-center flex-shrink-0"
                      style={{
                        background: 'linear-gradient(135deg, #27272a, #18181b)',
                        zIndex: 3 - i,
                        boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                      }}
                    >
                      {i === 2 ? (
                        <div className="w-full h-full flex items-center justify-center bg-black/40 rounded-full relative overflow-hidden">
                          <div className="absolute inset-0 bg-gradient-to-br from-[#8B5CF6]/40 to-transparent" />
                          <span className="text-[#C4F500] font-bold text-lg relative z-10">+</span>
                        </div>
                      ) : (
                        <span className="text-white font-bold text-[11px] lg:text-[13px] tracking-wider">{initials}</span>
                      )}
                    </div>
                  ))}
                </div>

                {/* Text Block */}
                <div className="flex flex-col min-w-0">
                  <span className="text-[#0a0f1d] text-xl lg:text-2xl font-extrabold tracking-tight leading-none mb-0.5">
                    200 k+
                  </span>
                  <span className="text-[#0a0f1d]/60 font-semibold text-[10px] lg:text-[12px] uppercase tracking-[0.12em]">
                    Worldwide clients
                  </span>
                </div>
              </div>

              {/* Button */}
              <Link to={IS_PRELAUNCH_MODE ? '/waitlist' : '/register'} className="group relative whitespace-nowrap flex-shrink-0 inline-flex items-center justify-center gap-2 px-5 lg:px-7 py-2.5 lg:py-3 rounded-full font-bold text-[#0a0f1d] hover:text-[#C4F500] transition-colors duration-300 overflow-hidden outline-none border-2 border-[#0a0f1d]/15 hover:border-[#0a0f1d]">
                {/* Hover fill */}
                <div className="absolute inset-0 bg-[#0a0f1d] transform scale-x-0 origin-center group-hover:scale-x-100 transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] rounded-full" />

                <span className="relative z-10 text-[13px] lg:text-[15px] tracking-wide">{IS_PRELAUNCH_MODE ? 'Join Waitlist' : 'Get Started'}</span>
                <ArrowRight className="w-3.5 h-3.5 lg:w-4 lg:h-4 relative z-10 transform group-hover:translate-x-1 transition-transform duration-300" />
              </Link>

            </div>
          </div>

        </div>
      </div>
    </section>
  );
};

export default CtaSection;
