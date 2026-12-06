/**
 * VerticalBeams — Animated vertical line grid background
 * Thin vertical lines span the full viewport width with animated
 * glowing pulses traveling downward, creating a futuristic grid effect.
 *
 * Uses pure CSS animations for GPU-accelerated performance.
 */

import { useMemo } from 'react';

interface BeamConfig {
  /** Position as percentage of container width */
  position: number;
  /** Opacity of the static line (0-1) */
  opacity: number;
  /** Whether this line has an animated pulse */
  hasPulse: boolean;
  /** Animation delay in seconds */
  delay: number;
  /** Animation duration in seconds */
  duration: number;
  /** Pulse color */
  color: string;
}

const DEFAULT_BEAMS: BeamConfig[] = [
  { position: 8, opacity: 0.06, hasPulse: true, delay: 0, duration: 7, color: '#C4F500' },
  { position: 16, opacity: 0.04, hasPulse: false, delay: 0, duration: 0, color: '#C4F500' },
  { position: 25, opacity: 0.07, hasPulse: true, delay: 2.5, duration: 9, color: '#C4F500' },
  { position: 33, opacity: 0.04, hasPulse: false, delay: 0, duration: 0, color: '#C4F500' },
  { position: 42, opacity: 0.05, hasPulse: true, delay: 4, duration: 8, color: '#C4F500' },
  { position: 50, opacity: 0.08, hasPulse: true, delay: 1, duration: 6, color: '#C4F500' },
  { position: 58, opacity: 0.05, hasPulse: true, delay: 3.5, duration: 10, color: '#C4F500' },
  { position: 67, opacity: 0.04, hasPulse: false, delay: 0, duration: 0, color: '#C4F500' },
  { position: 75, opacity: 0.07, hasPulse: true, delay: 5, duration: 7.5, color: '#C4F500' },
  { position: 84, opacity: 0.04, hasPulse: false, delay: 0, duration: 0, color: '#C4F500' },
  { position: 92, opacity: 0.06, hasPulse: true, delay: 1.8, duration: 8.5, color: '#C4F500' },
];

export default function VerticalBeams() {
  const beams = useMemo(() => DEFAULT_BEAMS, []);

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Inject keyframes once */}
      <style>{`
        @keyframes beam-pulse-down {
          0% {
            transform: translateY(-100%);
            opacity: 0;
          }
          5% {
            opacity: 1;
          }
          80% {
            opacity: 1;
          }
          100% {
            transform: translateY(100vh);
            opacity: 0;
          }
        }
      `}</style>

        {beams.map((beam, i) => (
          <div
            key={i}
            className="absolute top-0 bottom-0"
            style={{
              left: `${beam.position}%`,
              width: '1px',
              background: `rgba(196, 245, 0, ${beam.opacity * 0.7})`, // Slightly dimmer static lines so drops stand out more
            }}
          >
            {/* Animated glowing pulse traveling down the line */}
            {beam.hasPulse && (
              <div
                className="absolute left-1/2 -translate-x-1/2"
                style={{
                  width: '2px', // Sharper drop
                  height: '150px', // Longer tail
                  background: `linear-gradient(to bottom, transparent, ${beam.color}10 30%, ${beam.color}80 70%, ${beam.color}ff 100%)`, // Comet-like tail
                  boxShadow: `0 0 15px 2px ${beam.color}40, 0 0 30px 4px ${beam.color}20`,
                  borderRadius: '999px',
                  animation: `beam-pulse-down ${beam.duration}s ${beam.delay}s linear infinite`, // Use linear for consistent falling speed
                  willChange: 'transform',
                }}
              />
            )}
          </div>
        ))}
        
        {/* Subtle top/bottom edge fade to avoid sharp rendering artifacts if scrolling */}
        <div className="absolute inset-0 z-10 pointer-events-none" style={{
          background: 'linear-gradient(to bottom, #0a0f1d 0%, transparent 10%, transparent 90%, #0a0f1d 100%)'
        }} />
      </div>
  );
}
