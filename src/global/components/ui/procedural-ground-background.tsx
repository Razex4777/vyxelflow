import React, { useEffect, useRef } from 'react';

/**
 * ProceduralGroundBackground
 * 
 * A premium, GPU-composited background featuring:
 * - UnicornStudio animated canvas at the top (800px, masked fade)
 * - Fixed structural vertical beam lines at 1/4 and 3/4 positions
 * - Flowing light beams animated via CSS keyframes (zero JS overhead)
 * 
 * Replaces the old WebGL shader approach for drastically better performance.
 */

/* ── Module-level loading guard ────────────────────────────────── */
let unicornLoadPromise: Promise<void> | null = null;

const UNICORN_INIT_OPTS = { dpi: 0.5, fps: 24, lazyload: true };
const UNICORN_SRC =
  'https://cdn.jsdelivr.net/gh/hiunicornstudio/unicornstudio.js@v2.1.4/dist/unicornStudio.umd.js';

const ProceduralGroundBackground: React.FC = () => {
  const unicornContainerRef = useRef<HTMLDivElement>(null);
  const injectedScriptRef = useRef<HTMLScriptElement | null>(null);

  useEffect(() => {
    const studio = (window as any).UnicornStudio;

    // Already fully loaded — just re-init
    if (studio?.init && studio.isInitialized !== false) {
      studio.init(UNICORN_INIT_OPTS);
      return;
    }

    // Another instance is already loading — wait for it
    if (unicornLoadPromise) {
      unicornLoadPromise.then(() => {
        (window as any).UnicornStudio?.init?.(UNICORN_INIT_OPTS);
      });
      return;
    }

    // First loader — create the script and module-level promise
    (window as any).UnicornStudio = { isInitialized: false };

    const script = document.createElement('script');
    script.src = UNICORN_SRC;
    injectedScriptRef.current = script;

    unicornLoadPromise = new Promise<void>((resolve) => {
      script.onload = () => {
        (window as any).UnicornStudio?.init?.(UNICORN_INIT_OPTS);
        resolve();
      };
      script.onerror = () => resolve(); // resolve anyway to unblock waiters
    });

    document.head.appendChild(script);

    return () => {
      // Only remove if this instance injected the script
      if (injectedScriptRef.current) {
        injectedScriptRef.current.remove();
        injectedScriptRef.current = null;
        unicornLoadPromise = null;
      }
    };
  }, []);

  return (
    <>
      {/* ────────────────────────────────────────────────────
          Layer 1 — UnicornStudio Animated Canvas (Top 800px)
          Masked with a vertical gradient so it fades out 
          seamlessly into the dark body color.
          ──────────────────────────────────────────────────── */}
      <div
        className="unicorn-bg-layer"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '800px',
          zIndex: -10,
          willChange: 'transform',
          containIntrinsicSize: 'auto',
          contain: 'layout style paint',
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 8%, black 90%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 8%, black 90%, transparent 100%)',
        }}
      >
        <div
          ref={unicornContainerRef}
          className="absolute w-full h-full left-0 top-0 -z-10"
          data-us-project="gYGCraBekUyqZWu3BIB5"
          data-us-dpi="0.5"
          data-us-fps="30"
        />
      </div>

      {/* ────────────────────────────────────────────────────
          Layer 2 — Fixed Structural Beam Lines
          Two vertical rails at 25% and 75% with animated 
          light beams flowing downward. Pure CSS, zero JS.
          ──────────────────────────────────────────────────── */}
      <div
        className="beam-lines-container"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          display: 'flex',
          justifyContent: 'center',
          width: '100%',
          maxWidth: '1400px',
          margin: '0 auto',
          opacity: 0.45,
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            borderLeft: '1px solid rgba(255,255,255,0.03)',
            borderRight: '1px solid rgba(255,255,255,0.03)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Left beam rail (25%) */}
          <div
            style={{
              position: 'absolute',
              left: '25%',
              top: 0,
              bottom: 0,
              width: '1px',
              background:
                'linear-gradient(to bottom, transparent, rgba(88,101,242,0.1), transparent)',
              overflow: 'hidden',
            }}
          >
            <div className="beam-line-anim" />
          </div>

          {/* Right beam rail (75%) */}
          <div
            style={{
              position: 'absolute',
              right: '25%',
              top: 0,
              bottom: 0,
              width: '1px',
              background:
                'linear-gradient(to bottom, transparent, rgba(88,101,242,0.1), transparent)',
              overflow: 'hidden',
            }}
          >
            <div className="beam-line-anim beam-line-anim--delayed" />
          </div>
        </div>
      </div>

      {/* Inline styles for beam animation — keeps everything self-contained */}
      <style>{`
        @keyframes verticalBeam {
          0%   { transform: translateY(-100%); opacity: 0; }
          20%  { opacity: 1; }
          80%  { opacity: 1; }
          100% { transform: translateY(200%); opacity: 0; }
        }

        .beam-line-anim {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 50%;
          background: linear-gradient(
            to bottom,
            transparent,
            rgba(88, 101, 242, 0.6),
            transparent
          );
          animation: verticalBeam 4s linear infinite;
          will-change: transform, opacity;
        }

        .beam-line-anim--delayed {
          animation-delay: 2s;
        }
      `}</style>
    </>
  );
};

export default ProceduralGroundBackground;
