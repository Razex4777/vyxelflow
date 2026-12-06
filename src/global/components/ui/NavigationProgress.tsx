import { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * NavigationProgress — Premium top-bar loading indicator.
 *
 * Inspired by YouTube, GitHub, and NProgress. Features:
 * - Exponential trickle algorithm (fast start → asymptotic crawl)
 * - Sweeping shine/shimmer effect across the bar
 * - Spinning activity indicator at the leading edge
 * - Subtle drop shadow glow that matches the bar color
 * - Hardware-accelerated CSS transforms for 60fps
 *
 * Integrates with React Router's location changes and works
 * seamlessly with lazy-loaded (Suspense) route transitions.
 */

// ── Configuration ──────────────────────────────────────────────
const BAR_HEIGHT = 2;
const INITIAL_JUMP = 25;           // % — instant first jump
const TRICKLE_INTERVAL = 180;      // ms between trickle steps
const COMPLETION_SPEED = 180;      // ms — snap to 100%
const FADE_DELAY = 250;            // ms — hold at 100% before fading
const FADE_DURATION = 450;         // ms — fade-out animation
const FINISH_DELAY = 500;          // ms — how long to wait before finishing (Suspense heuristic)

// Accent colors — matches the app's indigo/violet palette
const GRADIENT_START = '#6366f1';  // indigo-500
const GRADIENT_MID = '#8b5cf6';    // violet-500
const GRADIENT_END = '#a78bfa';    // violet-400
const GLOW_COLOR = 'rgba(139, 92, 246, 0.55)';

const NavigationProgress = () => {
  const location = useLocation();
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'completing' | 'done'>('idle');
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const prevPathRef = useRef(location.pathname);
  const mountedRef = useRef(true);
  const isFirstRef = useRef(true);

  // ── Timer management ──────────────────────────────────────
  const addTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    if (trickleRef.current) {
      clearInterval(trickleRef.current);
      trickleRef.current = null;
    }
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  // ── Exponential trickle — decelerates as it approaches the ceiling ──
  const getTrickleAmount = (current: number): number => {
    if (current < 30) return Math.random() * 10 + 5;
    if (current < 50) return Math.random() * 5 + 3;
    if (current < 65) return Math.random() * 3 + 1.5;
    if (current < 80) return Math.random() * 2 + 0.5;
    if (current < 90) return Math.random() * 0.8 + 0.2;
    return 0.1; // near-imperceptible crawl
  };

  // ── Start ─────────────────────────────────────────────────
  const start = useCallback(() => {
    clearAllTimers();
    setPhase('loading');
    setProgress(0);

    // Immediate visual feedback — shoot to INITIAL_JUMP
    requestAnimationFrame(() => {
      if (mountedRef.current) setProgress(INITIAL_JUMP);
    });

    // Begin trickle
    let current = INITIAL_JUMP;
    trickleRef.current = setInterval(() => {
      if (!mountedRef.current) return;
      const amount = getTrickleAmount(current);
      current = Math.min(current + amount, 94); // ceiling at 94%
      setProgress(current);

      // Stop interval once we're crawling
      if (current >= 93.5 && trickleRef.current) {
        clearInterval(trickleRef.current);
        trickleRef.current = null;
      }
    }, TRICKLE_INTERVAL);
  }, [clearAllTimers]);

  // ── Finish ────────────────────────────────────────────────
  const finish = useCallback(() => {
    clearAllTimers();
    setPhase('completing');
    setProgress(100);

    // Hold at 100% briefly, then fade
    addTimeout(() => {
      setPhase('done');
      // After fade completes, fully reset
      addTimeout(() => {
        setPhase('idle');
        setProgress(0);
      }, FADE_DURATION);
    }, FADE_DELAY);
  }, [clearAllTimers, addTimeout]);

  // ── React to route changes ────────────────────────────────
  useEffect(() => {
    if (isFirstRef.current) {
      isFirstRef.current = false;
      prevPathRef.current = location.pathname;
      return;
    }

    if (location.pathname === prevPathRef.current) return;
    prevPathRef.current = location.pathname;

    start();

    // Heuristic: finish after Suspense likely resolved
    const finishId = addTimeout(finish, FINISH_DELAY);

    return () => clearTimeout(finishId);
  }, [location.pathname, start, finish, addTimeout]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // ── Don't render when idle ────────────────────────────────
  const isActive = phase !== 'idle';

  // Compute bar transition based on phase
  const getBarTransition = (): string => {
    switch (phase) {
      case 'loading':
        return `transform ${TRICKLE_INTERVAL + 50}ms cubic-bezier(0.4, 0, 0.2, 1)`;
      case 'completing':
        return `transform ${COMPLETION_SPEED}ms ease-out`;
      default:
        return 'none';
    }
  };

  return (
    <>
      {/* ── Container ── */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 99999,
          height: BAR_HEIGHT,
          pointerEvents: 'none',
          opacity: phase === 'done' ? 0 : isActive ? 1 : 0,
          transition: phase === 'done'
            ? `opacity ${FADE_DURATION}ms ease`
            : 'opacity 0.1s ease',
        }}
      >
        {/* ── Progress track (subtle bg) ── */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(99, 102, 241, 0.08)',
          }}
        />

        {/* ── Progress bar (transform-based for GPU acceleration) ── */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            transformOrigin: 'left',
            transform: `scaleX(${progress / 100})`,
            transition: getBarTransition(),
            willChange: 'transform',
            background: `linear-gradient(90deg, ${GRADIENT_START}, ${GRADIENT_MID}, ${GRADIENT_END})`,
            borderRadius: '0 1px 1px 0',
          }}
        >
          {/* ── Sweeping shine effect ── */}
          {phase === 'loading' && (
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.35) 50%, transparent 100%)',
                animation: 'navShine 1.8s ease-in-out infinite',
              }}
            />
          )}
        </div>

        {/* ── Glow shadow beneath the bar ── */}
        <div
          style={{
            position: 'absolute',
            top: BAR_HEIGHT,
            left: 0,
            width: `${progress}%`,
            height: 4,
            background: `linear-gradient(to right, transparent, ${GLOW_COLOR})`,
            filter: 'blur(3px)',
            opacity: phase === 'loading' ? 0.8 : 0,
            transition: 'opacity 0.3s ease, width 0.3s ease',
          }}
        />


      </div>

      {/* ── Keyframes (injected once) ── */}
      <style>{`
        @keyframes navShine {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(200%); }
        }

      `}</style>
    </>
  );
};

export default NavigationProgress;
