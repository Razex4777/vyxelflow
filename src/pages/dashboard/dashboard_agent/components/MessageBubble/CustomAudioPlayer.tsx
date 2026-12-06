import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { Play, Pause, Volume2, Mic, Loader2, AlertCircle } from 'lucide-react';
import { cn } from '../../../../../utils/cn';

// ── Inject spectrum bounce keyframes once into <head> ──
const SPECTRUM_STYLE_ID = 'custom-audio-spectrum-keyframes';
function ensureSpectrumKeyframes() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(SPECTRUM_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = SPECTRUM_STYLE_ID;
  style.textContent = `
    @keyframes spectrumBounce {
      0%, 100% { transform: scaleY(0.3); }
      50% { transform: scaleY(1); }
    }
  `;
  document.head.appendChild(style);
}

interface CustomAudioPlayerProps {
  src: string;
  transcription?: string;
}

export function CustomAudioPlayer({ src, transcription }: CustomAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [showVolume, setShowVolume] = useState(false);
  const [error, setError] = useState(false);

  // Inject keyframes on mount
  useEffect(() => { ensureSpectrumKeyframes(); }, []);

  const togglePlay = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
        setIsLoading(false);
      } else {
        setIsLoading(true);
        audioRef.current.play().then(() => {
          setIsPlaying(true);
          setIsLoading(false);
          setError(false);
        }).catch((err) => {
          console.warn('[CustomAudioPlayer] Play failed:', err);
          setIsPlaying(false);
          setIsLoading(false);
          setError(true);
        });
      }
    }
  }, [isPlaying]);

  // Defensive: sync state with the audio element's native events
  const handlePlay = useCallback(() => {
    setIsPlaying(true);
    setIsLoading(false);
    setError(false);
  }, []);
  
  const handlePause = useCallback(() => {
    setIsPlaying(false);
    setIsLoading(false);
  }, []);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setProgress(audioRef.current.currentTime);
      if (audioRef.current.duration && audioRef.current.duration !== duration && Number.isFinite(audioRef.current.duration)) {
        setDuration(audioRef.current.duration);
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setIsLoading(false);
    setProgress(0);
  };
  
  const handleError = () => {
    setIsPlaying(false);
    setIsLoading(false);
    setError(true);
  };

  const handleWaiting = () => {
    setIsLoading(true);
  };

  const handlePlaying = () => {
    setIsLoading(false);
    setIsPlaying(true);
    setError(false);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const time = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setProgress(time);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = Number(e.target.value);
    setVolume(newVolume);
    if (audioRef.current) {
      audioRef.current.volume = newVolume;
    }
  };

  const formatTime = (time: number) => {
    if (!Number.isFinite(time) || isNaN(time)) return '0:00';
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const progressPercent = duration ? (progress / duration) * 100 : 0;

  // Generate waveform bars — each gets a unique random height + animation speed
  const waveformBars = useMemo(() => {
    const bars: { height: number; speed: number }[] = [];
    const barCount = 28;
    for (let i = 0; i < barCount; i++) {
      bars.push({
        height: 20 + Math.random() * 60,
        speed: 0.3 + Math.random() * 0.5, // 0.3s – 0.8s per cycle
      });
    }
    return bars;
  }, []);

  return (
    <div 
      className="relative group"
      onMouseEnter={() => setShowVolume(true)}
      onMouseLeave={() => setShowVolume(false)}
    >
      <audio
        ref={audioRef}
        src={src}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        onPlay={handlePlay}
        onPause={handlePause}
        onError={handleError}
        onWaiting={handleWaiting}
        onPlaying={handlePlaying}
        className="hidden"
      />
      
      <div className="flex flex-col gap-2">
        {/* Main Audio Player Row - FB Messenger Style */}
        <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-gradient-to-br from-[#1a1b23] via-[#15161c] to-[#0d0e12] border border-white/[0.06] shadow-[0_4px_24px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.03)] backdrop-blur-sm">
          {/* Play/Pause Button with mic icon for voice */}
          <button
            type="button"
            onClick={togglePlay}
            disabled={error}
            className={cn(
              "flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-full transition-all duration-300",
              isPlaying 
                ? "bg-[#c5f04a] text-black shadow-[0_0_20px_rgba(197,240,74,0.3)]" 
                : "bg-white/[0.06] hover:bg-white/[0.12] text-white hover:scale-105",
              error && "opacity-50 cursor-not-allowed"
            )}
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {error ? (
              <AlertCircle className="w-4 h-4 text-red-400" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-white" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
          
          {/* Waveform Visualization — real bouncing spectrum bars */}
          <div className="flex-1 flex items-end gap-[2px] h-8">
            {waveformBars.map((bar, i) => (
              <div
                key={i}
                className="w-[3px] rounded-full origin-bottom"
                style={{
                  height: `${bar.height}%`,
                  backgroundColor: isPlaying ? '#c5f04a' : 'rgba(255,255,255,0.25)',
                  opacity: isPlaying ? 1 : 0.5,
                  transition: isPlaying ? 'none' : 'all 0.3s ease',
                  animation: isPlaying
                    ? `spectrumBounce ${bar.speed}s ease-in-out ${i * 0.04}s infinite`
                    : 'none',
                  transformOrigin: 'bottom',
                }}
              />
            ))}
          </div>

          {/* Volume Control - Appears on hover */}
          <div className={cn(
            "flex items-center gap-2 overflow-hidden transition-all duration-300",
            showVolume ? "w-16 opacity-100" : "w-0 opacity-0"
          )}>
            <Volume2 className="w-3.5 h-3.5 text-white/40 flex-shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={handleVolumeChange}
              className="w-full h-1 bg-white/[0.08] rounded-full appearance-none cursor-pointer"
            />
          </div>

          {/* Time Display */}
          <div className="text-[11px] font-medium text-white/40 select-none tabular-nums font-mono min-w-[70px] text-right">
            {formatTime(progress)} / {formatTime(duration)}
          </div>
        </div>

        {/* Hidden seekable progress bar for accessibility */}
        <input
          type="range"
          min={0}
          max={duration || 100}
          value={progress}
          onChange={handleSeek}
          className="w-full h-1 opacity-0 cursor-pointer -mt-2"
        />

        {/* Transcription Display - Like Facebook Messenger */}
        {transcription && (
          <div className="px-4 py-2 rounded-xl bg-white/[0.03] border border-white/[0.04]">
            <div className="flex items-start gap-2">
              <Mic className="w-3 h-3 text-[#c5f04a] mt-0.5 flex-shrink-0" />
              <p className="text-xs text-white/70 leading-relaxed">{transcription}</p>
            </div>
          </div>
        )}
      </div>

      {/* Subtle glow effect when playing */}
      {isPlaying && (
        <div className="absolute inset-0 rounded-2xl bg-[#c5f04a]/5 blur-xl -z-10 animate-pulse" />
      )}
    </div>
  );
}
