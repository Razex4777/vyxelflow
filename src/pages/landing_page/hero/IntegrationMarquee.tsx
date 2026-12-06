import { useRef, useState, useCallback } from 'react';

/* ────────────────────────────────────────────────
 * Integration logos data (Only massive icons)
 * ──────────────────────────────────────────────── */
const INTEGRATIONS = [
  { name: 'WhatsApp',  src: '/assets/marquee/whatsapp.svg' },
  { name: 'Meta',      src: '/assets/marquee/meta.svg' },
  { name: 'Facebook',  src: '/assets/marquee/facebook.svg' },
  { name: 'Instagram', src: '/assets/marquee/instagram.svg' },
  { name: 'X',         src: '/assets/marquee/x.svg' },
  { name: 'Telegram',  src: '/assets/marquee/telegram.svg' },
  { name: 'PayPal',    src: '/assets/marquee/paypal.svg' },
  { name: 'Chargily',  src: '/assets/marquee/chargily.svg' },
  { name: 'MCP',       src: '/assets/marquee/mcp.svg' },
  { name: 'AI Expert', src: '/assets/marquee/ai.svg' },
];

/* ────────────────────────────────────────────────
 * Massive Sleek Logo Card (No container)
 * ──────────────────────────────────────────────── */
const LogoCard = ({ name, src }: { name: string; src: string }) => (
  // We use padding on X to space them nicely instead of margin, to make hover bounds larger
  <div className="group/logo relative flex flex-col items-center justify-center px-8 sm:px-12 md:px-16 lg:px-20 shrink-0 cursor-pointer select-none">
    
    {/* SVG Wrapper with complex CSS filters for hover state */}
    {/* By default (no hover anywhere): 30% opacity, grayscale, slight blur to blend with bg */}
    {/* When ANY is hovered: Others go to 10% opacity, heavy grayscale, heavy blur */}
    {/* When THIS is hovered: Fully opaque, colored, crisp, massive scale up, glow */}
    <div className="relative flex items-center justify-center transition-all duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)]
      opacity-40
      group-hover/logo:!opacity-100 group-hover/logo:scale-[1.35] group-hover/logo:-translate-y-4
      group-hover/track:opacity-15
      z-10 group-hover/logo:z-50
    ">
      <img
        src={src}
        alt={`${name} integration`}
        className="w-16 h-16 sm:w-20 sm:h-20 lg:w-28 lg:h-28 object-contain opacity-60 group-hover/logo:opacity-100 transition-opacity duration-300"
        loading="lazy"
        draggable={false}
      />
      {/* Intense glow behind the hovered logo */}
      <div className="absolute inset-0 bg-white/20 blur-[50px] rounded-full opacity-0 group-hover/logo:opacity-100 transition-opacity duration-700 pointer-events-none" />
    </div>

    {/* Typography Label */}
    <span className="absolute -bottom-8 md:-bottom-12 opacity-0 group-hover/logo:opacity-100 group-hover/logo:translate-y-0 translate-y-6 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] text-[10px] sm:text-xs md:text-sm font-bold tracking-[0.25em] uppercase text-white/90 whitespace-nowrap z-50 pointer-events-none">
      {name}
    </span>
  </div>
);

/* ────────────────────────────────────────────────
 * Pure CSS Infinite Marquee
 * ⚡ Replaced GSAP repeat:-1 with CSS @keyframes.
 * CSS animations run on compositor thread = zero main-thread cost.
 * ──────────────────────────────────────────────── */
const IntegrationMarquee = () => {
  const [paused, setPaused] = useState(false);

  const handleMouseEnter = useCallback(() => setPaused(true), []);
  const handleMouseLeave = useCallback(() => setPaused(false), []);

  return (
    <div className="relative w-full py-8 sm:py-16 bg-transparent">

      <style>{`
        @keyframes integration-scroll {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
      `}</style>

      {/* Decorative intro text */}
      <div className="text-center mb-16 sm:mb-24 px-4 relative z-20">
        <h2 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold text-white tracking-tighter mix-blend-plus-lighter">
          Connect your{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C4F500] via-[#C4F500]/80 to-[#9ABF00] opacity-90">
            entire stack
          </span>
        </h2>
        <p className="mt-4 sm:mt-6 text-sm sm:text-base md:text-lg text-neutral-400/80 max-w-xl mx-auto font-medium tracking-wide">
          One unified AI engine. Every platform you depend on.
        </p>
      </div>

      {/* Marquee Track Group */}
      <div
        className="group/track relative z-30 w-full overflow-hidden"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <div
          className="flex items-center"
          style={{
            width: 'max-content',
            animation: 'integration-scroll 30s linear infinite',
            animationPlayState: paused ? 'paused' : 'running',
            willChange: 'transform',
            backfaceVisibility: 'hidden',
          }}
        >
          {/* Two copies for seamless loop */}
          {[...INTEGRATIONS, ...INTEGRATIONS].map((integration, i) => (
            <LogoCard key={`marquee-${integration.name}-${i}`} {...integration} />
          ))}
        </div>
      </div>
      
    </div>
  );
};

export default IntegrationMarquee;
