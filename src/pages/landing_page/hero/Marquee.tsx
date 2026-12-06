import type { ReactNode } from 'react';
import { cn } from '../../../utils/cn';

/**
 * Marquee — Pure CSS infinite scroll
 * ⚡ Uses CSS @keyframes instead of GSAP repeat:-1.
 * CSS animations run on the compositor thread, freeing the main thread.
 */

const Marquee = ({
  children,
  reverse = false,
  className = '',
}: {
  children: ReactNode;
  reverse?: boolean;
  className?: string;
}) => {
  return (
    <div className={cn('overflow-hidden py-3 sm:py-4 border-y border-white/5', className)}>
      <style>{`
        @keyframes marquee-hero-left {
          0% { transform: translate3d(0, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        @keyframes marquee-hero-right {
          0% { transform: translate3d(-50%, 0, 0); }
          100% { transform: translate3d(0, 0, 0); }
        }
      `}</style>
      <div
        className="flex whitespace-nowrap gap-10 sm:gap-16 w-max"
        style={{
          animation: `marquee-hero-${reverse ? 'right' : 'left'} 30s linear infinite`,
          willChange: 'transform',
          backfaceVisibility: 'hidden',
        }}
      >
        {/* Two copies for seamless loop */}
        {[0, 1].map((copy) => (
          <div key={copy} className="flex gap-10 sm:gap-16 items-center" aria-hidden={copy === 1 ? true : undefined}>
            {children}
          </div>
        ))}
      </div>
    </div>
  );
};

export default Marquee;
