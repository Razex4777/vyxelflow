/**
 * LiveCallVisualizer — Siriwave-based audio level visualizer for live calls
 *
 * Renders an iOS-9-style waveform that responds to input/output audio levels.
 * Uses react-siriwave for the animation and ResizeObserver for responsive sizing.
 */

import { useState, useRef, useEffect, memo } from 'react';
import Siriwave from 'react-siriwave';

interface LiveCallVisualizerProps {
  inputLevel: number;
  outputLevel: number;
  isActive: boolean;
  isMuted: boolean;
}

export const LiveCallVisualizer = memo(function LiveCallVisualizerInner({
  inputLevel,
  outputLevel,
  isActive,
  isMuted,
}: LiveCallVisualizerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 250, height: 80 });

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        setDimensions({ width: entries[0].contentRect.width + 40, height: 80 });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const combinedLevel = Math.max(inputLevel, outputLevel);
  const amplitude = (!isActive || isMuted) ? 0.1 : 0.15 + (Math.pow(combinedLevel, 1.2) * 5.0);
  const speed = combinedLevel > 0.1 ? 0.2 : 0.05;

  return (
    <div ref={containerRef} className="w-full h-full flex items-center justify-center relative overflow-visible">
      <div className="absolute inset-0 flex items-center justify-center opacity-80 mix-blend-screen scale-y-[1.2]">
        <Siriwave
          theme="ios9"
          width={dimensions.width}
          height={dimensions.height}
          speed={speed}
          amplitude={amplitude}
          autostart={true}
        />
      </div>
    </div>
  );
});
