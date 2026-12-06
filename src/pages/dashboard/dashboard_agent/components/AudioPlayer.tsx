/**
 * AudioPlayer — Beautiful audio player with waveform visualization
 *
 * Features:
 * - Play/pause control
 * - Animated waveform visualization
 * - Progress bar with seek
 * - Time display (current / total)
 * - Playback speed control
 * - Download button
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Download, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../../utils/cn';

interface AudioPlayerProps {
  audioBase64: string;
  mimeType?: string;
  className?: string;
}

export const AudioPlayer = ({ audioBase64, mimeType = 'audio/wav', className }: AudioPlayerProps) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [waveformData, setWaveformData] = useState<number[]>([]);
  const animationFrameRef = useRef<number>();

  // Generate audio URL from base64
  useEffect(() => {
    const url = `data:${mimeType};base64,${audioBase64}`;
    setAudioUrl(url);

    // Generate fake waveform data (in production, you'd analyze the audio)
    const bars = 40;
    const data = Array.from({ length: bars }, () => Math.random() * 0.7 + 0.3);
    setWaveformData(data);

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, [audioBase64, mimeType]);

  // Update current time during playback
  const updateTime = useCallback(() => {
    if (audioRef.current && isPlaying) {
      setCurrentTime(audioRef.current.currentTime);
      animationFrameRef.current = requestAnimationFrame(updateTime);
    }
  }, [isPlaying]);

  useEffect(() => {
    if (isPlaying) {
      animationFrameRef.current = requestAnimationFrame(updateTime);
    }
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isPlaying, updateTime]);

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const togglePlay = () => {
    if (!audioRef.current) return;

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = x / rect.width;
    const newTime = percentage * duration;
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 1.75, 2];
    const currentIndex = rates.indexOf(playbackRate);
    const nextRate = rates[(currentIndex + 1) % rates.length];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = audioUrl;
    link.download = `vyxel-voice-${Date.now()}.wav`;
    link.click();
  };

  const formatTime = (seconds: number) => {
    if (!isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className={cn('flex items-center gap-3 p-3 rounded-xl bg-zinc-900/50 border border-white/[0.08]', className)}>
      <audio
        ref={audioRef}
        src={audioUrl}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        preload="metadata"
      />

      {/* Play/Pause Button */}
      <button
        type="button"
        onClick={togglePlay}
        disabled={!audioUrl}
        className={cn(
          'h-10 w-10 rounded-full flex items-center justify-center flex-shrink-0',
          'bg-blue-600 hover:bg-blue-500 active:bg-blue-700',
          'disabled:bg-zinc-700 disabled:cursor-not-allowed',
          'transition-colors duration-150'
        )}
        aria-label={isPlaying ? 'Pause' : 'Play'}
      >
        {!audioUrl ? (
          <Loader2 className="w-5 h-5 text-white animate-spin" />
        ) : isPlaying ? (
          <Pause className="w-5 h-5 text-white fill-white" />
        ) : (
          <Play className="w-5 h-5 text-white fill-white ml-0.5" />
        )}
      </button>

      {/* Waveform + Progress */}
      <div className="flex-1 min-w-0">
        <div
          className="relative h-12 cursor-pointer group"
          onClick={handleSeek}
          role="slider"
          aria-label="Seek audio"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={currentTime}
        >
          {/* Waveform bars */}
          <div className="absolute inset-0 flex items-center justify-between gap-0.5 px-1">
            {waveformData.map((height, i) => {
              const barProgress = (i / waveformData.length) * 100;
              const isActive = barProgress <= progress;
              return (
                <motion.div
                  key={i}
                  className={cn(
                    'flex-1 rounded-full transition-colors duration-150',
                    isActive ? 'bg-blue-500' : 'bg-zinc-700 group-hover:bg-zinc-600'
                  )}
                  style={{ height: `${height * 100}%` }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: i * 0.01, duration: 0.2 }}
                />
              );
            })}
          </div>

          {/* Progress overlay (invisible, for accessibility) */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `linear-gradient(to right, transparent ${progress}%, transparent ${progress}%)`,
            }}
          />
        </div>

        {/* Time display */}
        <div className="flex items-center justify-between mt-1 px-1">
          <span className="text-xs text-zinc-400 font-mono">
            {formatTime(currentTime)}
          </span>
          <span className="text-xs text-zinc-500 font-mono">
            {formatTime(duration)}
          </span>
        </div>
      </div>

      {/* Playback speed */}
      <button
        type="button"
        onClick={cyclePlaybackRate}
        className={cn(
          'h-8 px-2.5 rounded-lg flex items-center justify-center',
          'bg-white/[0.04] border border-white/[0.08] text-zinc-400',
          'hover:bg-white/[0.08] hover:text-zinc-200',
          'transition-colors duration-150 text-xs font-medium'
        )}
        aria-label={`Playback speed: ${playbackRate}x`}
      >
        {playbackRate}x
      </button>

      {/* Download */}
      <button
        type="button"
        onClick={handleDownload}
        className={cn(
          'h-8 w-8 rounded-lg flex items-center justify-center',
          'bg-white/[0.04] border border-white/[0.08] text-zinc-400',
          'hover:bg-white/[0.08] hover:text-zinc-200',
          'transition-colors duration-150'
        )}
        aria-label="Download audio"
      >
        <Download className="w-4 h-4" />
      </button>
    </div>
  );
};
