/**
 * VoiceRecorderInput — Click-to-record voice control bar
 *
 * Shown inline (inside the textarea flex-1 area) while recording or paused.
 * Displays a Siriwave spectrum (matching the call agent), timer, and controls:
 *   pause/resume · cancel · send
 */

import { memo, useRef, useEffect, useState } from 'react';
import { AlertCircle, Pause, Play, X, ArrowUp, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Siriwave from 'react-siriwave';
import type { RecordingState } from '../hooks/useVoiceRecorder';

// ── Types ──

interface VoiceRecorderInputProps {
  state: RecordingState;
  audioLevel: number;
  duration: number;
  error: string | null;
  onSend: () => void;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
}

// ── Helpers ──

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// ── Siriwave Spectrum (mirrors AudioVisualizer in LiveCallOverlay) ──

const RecordingSpectrum = memo(function RecordingSpectrum({
  audioLevel,
  isRecording,
  isPaused,
}: {
  audioLevel: number;
  isRecording: boolean;
  isPaused: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(160);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]) setWidth(Math.max(60, entries[0].contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const amplitude = isPaused
    ? 0.04
    : !isRecording
    ? 0.08
    : 0.15 + Math.pow(audioLevel, 1.2) * 5.0;
  const speed = audioLevel > 0.1 ? 0.2 : 0.05;

  return (
    <div
      ref={containerRef}
      className="flex-1 h-10 flex items-center justify-center overflow-hidden"
      style={{ opacity: isPaused ? 0.35 : 1, transition: 'opacity 0.3s ease' }}
    >
      <div className="opacity-80 mix-blend-screen">
        <Siriwave
          theme="ios9"
          width={width}
          height={44}
          speed={speed}
          amplitude={amplitude}
          autostart={true}
        />
      </div>
    </div>
  );
});

// ══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════════

export const VoiceRecorderInput = memo(function VoiceRecorderInputInner({
  state,
  audioLevel,
  duration,
  error,
  onSend,
  onPause,
  onResume,
  onCancel,
}: VoiceRecorderInputProps) {
  const isRecording = state === 'recording';
  const isPaused = state === 'paused';
  const isActive = isRecording || isPaused;

  return (
    <AnimatePresence mode="wait">

      {/* ── RECORDING / PAUSED ── */}
      {isActive && (
        <motion.div
          key="voice-active"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
          className="flex items-center gap-2 w-full h-10"
        >
          {/* Recording dot + timer */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <motion.div
              className="w-2 h-2 rounded-full bg-red-500"
              animate={
                isPaused
                  ? { opacity: 0.35 }
                  : { scale: [1, 1.4, 1], opacity: [1, 0.4, 1] }
              }
              transition={{ duration: 1, repeat: Infinity, ease: 'easeInOut' }}
            />
            <span className="text-[11px] font-mono text-zinc-400 tabular-nums min-w-[36px]">
              {formatDuration(duration)}
            </span>
          </div>

          {/* Siriwave spectrum */}
          <RecordingSpectrum
            audioLevel={audioLevel}
            isRecording={isRecording}
            isPaused={isPaused}
          />

          {/* Controls */}
          <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
            {/* Pause / Resume */}
            <motion.button
              type="button"
              onClick={isPaused ? onResume : onPause}
              className="h-8 w-8 rounded-lg flex items-center justify-center bg-white/[0.05] border border-white/[0.1] text-zinc-300 hover:bg-white/[0.1] hover:text-white hover:shadow-[0_0_15px_rgba(255,255,255,0.1)] transition-all"
              whileTap={{ scale: 0.88 }}
              aria-label={isPaused ? 'Resume recording' : 'Pause recording'}
            >
              {isPaused
                ? <Play className="w-3.5 h-3.5" />
                : <Pause className="w-3.5 h-3.5" />}
            </motion.button>

            {/* Cancel */}
            <motion.button
              type="button"
              onClick={onCancel}
              className="h-8 w-8 rounded-lg flex items-center justify-center bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 hover:border-red-500/30 hover:text-red-300 hover:shadow-[0_0_15px_rgba(239,68,68,0.2)] transition-all"
              whileTap={{ scale: 0.88 }}
              aria-label="Cancel recording"
            >
              <X className="w-3.5 h-3.5" />
            </motion.button>

            {/* Send */}
            <motion.button
              type="button"
              onClick={onSend}
              className="h-8 w-8 rounded-lg flex items-center justify-center bg-gradient-to-br from-[#c8f534] to-[#dcfc4b] text-zinc-950 shadow-[0_0_15px_rgba(200,245,52,0.3)] hover:shadow-[0_0_20px_rgba(200,245,52,0.5)] transition-all ml-0.5"
              whileTap={{ scale: 0.88 }}
              aria-label="Send voice message"
            >
              <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
            </motion.button>
          </div>
        </motion.div>
      )}

      {/* ── PROCESSING ── */}
      {state === 'processing' && (
        <motion.div
          key="voice-processing"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="flex items-center gap-2 justify-center w-full h-10"
        >
          <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin" />
          <span className="text-xs text-zinc-400">Processing audio…</span>
        </motion.div>
      )}

      {/* ── ERROR ── */}
      {error && state === 'idle' && (
        <motion.div
          key="voice-error"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
          className="flex items-center gap-2 w-full"
        >
          <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
          <span className="text-xs text-red-300">{error}</span>
        </motion.div>
      )}

    </AnimatePresence>
  );
});
