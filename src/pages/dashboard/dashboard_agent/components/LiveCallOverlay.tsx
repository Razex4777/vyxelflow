/**
 * LiveCallOverlay — Full-screen voice call UI overlay
 *
 * Video-call-style interface for the voice call feature.
 * Shows audio waveform visualizer, real-time transcriptions,
 * call duration, mute toggle, and end call controls.
 */

import { useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff, MicOff, Mic, X, Loader2 } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { LiveCallState, LiveCallActions } from '../hooks/useLiveCall';

interface LiveCallOverlayProps {
    state: LiveCallState;
    actions: LiveCallActions;
}

/** Format seconds to MM:SS */
function formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export const LiveCallOverlay = ({ state, actions }: LiveCallOverlayProps) => {
    const transcriptionEndRef = useRef<HTMLDivElement>(null);
    const isActive = state.status === 'active';
    const isConnecting = state.status === 'connecting' || state.status === 'reconnecting';
    const isVisible = state.status !== 'idle';

    // Auto-scroll transcription
    useEffect(() => {
        transcriptionEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [state.transcription, state.currentAiText, state.currentUserText]);

    // Handle ESC key to end call
    const handleKeyDown = useCallback((e: KeyboardEvent) => {
        if (e.key === 'Escape' && isActive) {
            actions.endCall();
        }
    }, [isActive, actions]);

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown]);

    return (
        <AnimatePresence>
            {isVisible && (
                <motion.div
                    className="fixed inset-0 z-[100] flex items-center justify-center"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                >
                    {/* Backdrop */}
                    <div className="absolute inset-0 bg-black/90 backdrop-blur-xl" />

                    {/* Main card */}
                    <motion.div
                        className={cn(
                            'relative z-10 w-full max-w-md mx-4',
                            'bg-gradient-to-b from-zinc-900/95 to-zinc-950/95',
                            'border border-white/[0.08] rounded-3xl',
                            'shadow-2xl shadow-black/50',
                            'overflow-hidden',
                        )}
                        initial={{ scale: 0.9, y: 20 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.9, y: 20 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    >
                        {/* Header */}
                        <div className="px-6 pt-6 pb-2 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className={cn(
                                    'w-10 h-10 rounded-full flex items-center justify-center',
                                    isActive ? 'bg-emerald-500/20 border border-emerald-500/30'
                                        : isConnecting ? 'bg-amber-500/20 border border-amber-500/30'
                                            : 'bg-red-500/20 border border-red-500/30',
                                )}>
                                    {isConnecting ? (
                                        <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
                                    ) : isActive ? (
                                        <Phone className="w-5 h-5 text-emerald-400" />
                                    ) : (
                                        <PhoneOff className="w-5 h-5 text-red-400" />
                                    )}
                                </div>
                                <div>
                                    <div className="text-sm font-semibold text-zinc-100">
                                        Vyxel Voice
                                    </div>
                                    <div className={cn(
                                        'text-xs',
                                        isActive ? 'text-emerald-400' :
                                            isConnecting ? 'text-amber-400' :
                                                'text-red-400'
                                    )}>
                                        {isConnecting ? 'Connecting...' :
                                            isActive ? `Active · ${formatDuration(state.duration)}` :
                                                state.status === 'error' ? 'Connection Error' :
                                                    'Disconnected'}
                                    </div>
                                </div>
                            </div>

                            {/* Close button (only during error/idle) */}
                            {(state.status === 'error') && (
                                <button
                                    type="button"
                                    onClick={() => { actions.clearError(); }}
                                    className="h-8 w-8 rounded-lg bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-zinc-400 hover:text-zinc-200 transition-colors"
                                    aria-label="Close"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>

                        {/* Audio Visualizer */}
                        <div className="px-6 py-8">
                            <AudioVisualizer
                                inputLevel={state.audioLevel}
                                outputLevel={state.outputLevel}
                                isActive={isActive}
                                isMuted={state.isMuted}
                            />
                        </div>

                        {/* Error message */}
                        {state.error && (
                            <div className="mx-6 mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20">
                                <p className="text-xs text-red-400">{state.error}</p>
                            </div>
                        )}

                        {/* Transcription display */}
                        <div className="mx-6 mb-4">
                            <div className="h-32 overflow-y-auto rounded-xl bg-black/30 border border-white/[0.06] p-3 scrollbar-thin scrollbar-thumb-white/10">
                                {state.transcription.length === 0 && !state.currentAiText && !state.currentUserText && (
                                    <div className="h-full flex items-center justify-center">
                                        <p className="text-xs text-zinc-600 italic">
                                            {isConnecting ? 'Establishing connection...' :
                                                isActive ? 'Start speaking...' :
                                                    'Transcription will appear here'}
                                        </p>
                                    </div>
                                )}

                                {state.transcription.map((entry, i) => (
                                    <div key={`${entry.timestamp}-${i}`} className="mb-2 last:mb-0">
                                        <span className={cn(
                                            'text-[10px] font-medium uppercase tracking-wider',
                                            entry.role === 'user' ? 'text-blue-400' : 'text-emerald-400'
                                        )}>
                                            {entry.role === 'user' ? 'You' : 'AI'}
                                        </span>
                                        <p className="text-xs text-zinc-300 mt-0.5 leading-relaxed">
                                            {entry.text}
                                        </p>
                                    </div>
                                ))}

                                {/* Current partial user text */}
                                {state.currentUserText && (
                                    <div className="mb-2">
                                        <span className="text-[10px] font-medium uppercase tracking-wider text-blue-400">
                                            You
                                        </span>
                                        <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed italic">
                                            {state.currentUserText}
                                        </p>
                                    </div>
                                )}

                                {/* Current partial AI text */}
                                {state.currentAiText && (
                                    <div className="mb-2">
                                        <span className="text-[10px] font-medium uppercase tracking-wider text-emerald-400">
                                            AI
                                        </span>
                                        <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed italic">
                                            {state.currentAiText}
                                            <span className="inline-block w-1 h-3 bg-emerald-400/60 animate-pulse ml-0.5 align-middle" />
                                        </p>
                                    </div>
                                )}

                                <div ref={transcriptionEndRef} />
                            </div>
                        </div>

                        {/* Controls */}
                        <div className="px-6 pb-6 flex items-center justify-center gap-4">
                            {/* Mute toggle */}
                            {isActive && (
                                <motion.button
                                    type="button"
                                    onClick={actions.toggleMute}
                                    className={cn(
                                        'h-14 w-14 rounded-full flex items-center justify-center transition-all duration-200',
                                        state.isMuted
                                            ? 'bg-red-500/20 border-2 border-red-500/40 text-red-400 hover:bg-red-500/30'
                                            : 'bg-white/[0.08] border-2 border-white/[0.12] text-zinc-300 hover:bg-white/[0.12]',
                                    )}
                                    whileTap={{ scale: 0.9 }}
                                    aria-label={state.isMuted ? 'Unmute' : 'Mute'}
                                >
                                    {state.isMuted ? (
                                        <MicOff className="w-5 h-5" />
                                    ) : (
                                        <Mic className="w-5 h-5" />
                                    )}
                                </motion.button>
                            )}

                            {/* End Call / Retry */}
                            {isActive || isConnecting ? (
                                <motion.button
                                    type="button"
                                    onClick={actions.endCall}
                                    className={cn(
                                        'h-16 w-16 rounded-full flex items-center justify-center',
                                        'bg-red-600 hover:bg-red-500 text-white',
                                        'shadow-lg shadow-red-600/30',
                                        'transition-colors duration-200',
                                    )}
                                    whileTap={{ scale: 0.9 }}
                                    aria-label="End call"
                                >
                                    <PhoneOff className="w-6 h-6" />
                                </motion.button>
                            ) : state.status === 'error' ? (
                                <motion.button
                                    type="button"
                                    onClick={() => actions.startCall()}
                                    className={cn(
                                        'h-16 px-6 rounded-full flex items-center gap-2',
                                        'bg-emerald-600 hover:bg-emerald-500 text-white',
                                        'shadow-lg shadow-emerald-600/30',
                                        'transition-colors duration-200 text-sm font-medium',
                                    )}
                                    whileTap={{ scale: 0.95 }}
                                >
                                    <Phone className="w-5 h-5" />
                                    Retry
                                </motion.button>
                            ) : null}
                        </div>

                        {/* Voice indicator */}
                        {isActive && (
                            <div className="px-6 pb-4 text-center">
                                <p className="text-[10px] text-zinc-600 uppercase tracking-wider">
                                    Voice: {state.voiceName} · Press ESC to end
                                </p>
                            </div>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

// ── Audio Visualizer Component ──

interface AudioVisualizerProps {
    inputLevel: number;
    outputLevel: number;
    isActive: boolean;
    isMuted: boolean;
}

const VISUALIZER_BARS = 24;

const AudioVisualizer = ({ inputLevel, outputLevel, isActive, isMuted }: AudioVisualizerProps) => {
    const combinedLevel = Math.max(inputLevel, outputLevel);
    const isOutputDominant = outputLevel > inputLevel;

    return (
        <div className="flex items-center justify-center gap-[3px] h-20">
            {Array.from({ length: VISUALIZER_BARS }).map((_, i) => {
                // Create a wave pattern based on bar position and audio level
                const center = VISUALIZER_BARS / 2;
                const distFromCenter = Math.abs(i - center) / center;
                const baseHeight = 0.1;

                let height: number;
                if (!isActive || isMuted) {
                    // Idle/muted: subtle breathing animation (CSS handles this)
                    height = baseHeight + 0.05 * Math.sin(i * 0.5);
                } else {
                    // Active: dynamic based on audio level
                    const levelInfluence = combinedLevel * (1 - distFromCenter * 0.7);
                    height = baseHeight + levelInfluence * 0.9;
                }

                const barHeight = Math.max(4, Math.min(80, height * 80));

                return (
                    <motion.div
                        key={i}
                        className={cn(
                            'w-[3px] rounded-full transition-colors duration-300',
                            !isActive ? 'bg-zinc-700' :
                                isMuted ? 'bg-red-500/40' :
                                    isOutputDominant ? 'bg-emerald-400' : 'bg-blue-400',
                        )}
                        animate={{
                            height: barHeight,
                            opacity: isActive ? (0.4 + height * 0.6) : 0.3,
                        }}
                        transition={{
                            height: {
                                type: 'spring',
                                stiffness: 400,
                                damping: 20,
                            },
                            opacity: { duration: 0.15 },
                        }}
                    />
                );
            })}
        </div>
    );
};
