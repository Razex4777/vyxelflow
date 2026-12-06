import React, { useRef } from 'react';
import { cn } from '@/lib/utils';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

export const BentoGrid = React.forwardRef<HTMLDivElement, { className?: string; children: React.ReactNode }>(({ className, children }, ref) => {
  return (
    <div ref={ref} className={cn('grid auto-rows-[220px] gap-4 md:grid-cols-4 lg:grid-cols-6 lg:gap-6 bento-grid-container', className)}>
      {children}
    </div>
  );
});
BentoGrid.displayName = 'BentoGrid';

export const BentoItem = ({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) => {
  const itemRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const item = itemRef.current;
    if (!item) return;

    // Entrance Animation (ScrollTrigger)
    gsap.fromTo(item, 
      { opacity: 0, y: 50, scale: 0.9 },
      { 
        opacity: 1, 
        y: 0, 
        scale: 1, 
        duration: 0.8, 
        delay: delay * 0.5,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: item,
          start: 'top 90%',
          toggleActions: 'play none none reverse',
        }
      }
    );
  }, { scope: itemRef, dependencies: [delay] });

  return (
    <div
      ref={itemRef}
      className={cn(
        'group relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-zinc-900/90 to-black/90 shadow-2xl transition-colors hover:border-white/20 hover:shadow-[0_0_40px_rgba(212,175,55,0.15)] will-change-transform',
        className
      )}
      style={{ transformStyle: 'preserve-3d' }}
    >
       {/* Animated Ambient Glow */}
       <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-transparent opacity-0 mix-blend-overlay transition-opacity duration-500 group-hover:opacity-100" />
       
      {/* Dynamic Mouse Glow */}
      <div
        ref={glowRef}
        className="pointer-events-none absolute left-1/2 top-1/2 -ml-[300px] -mt-[300px] h-[600px] w-[600px] rounded-full opacity-0 mix-blend-screen"
        style={{
          background: 'radial-gradient(circle closest-side, rgba(255,255,255,0.08), transparent)',
          transform: 'translate3d(0,0,0)'
        }}
      />

      <div className="relative z-10 size-full" style={{ transform: 'translateZ(30px)' }}>
        {children}
      </div>
    </div>
  );
};
