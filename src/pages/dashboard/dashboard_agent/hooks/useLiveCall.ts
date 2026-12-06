/**
 * useLiveCall — React hook for Gemini Live API voice call
 *
 * Orchestrates:
 * 1. Fetching an ephemeral token from the server
 * 2. Connecting to Gemini Live API via WebSocket
 * 3. Capturing mic audio and streaming to Gemini
 * 4. Playing back Gemini's audio responses
 * 5. Displaying real-time transcriptions
 * 6. Managing call state (connecting, active, muted, etc.)
 *
 * Architecture notes:
 * - Transcription text is accumulated in REFS (not state) to avoid
 *   React batching race conditions in WebSocket callbacks.
 * - State is mirrored from refs periodically for UI display only.
 * - onVoiceMessage is stored in a ref so endCall can always access it.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase } from '../../../../supabase/core/client';
import { GeminiLiveClient, type LiveCallStatus, type LiveCallConfig } from '../services/live-client';
import { useAudioProcessor } from './useAudioProcessor';
import { useSpeechRecognition } from './useSpeechRecognition';

// ── Types ──

export interface TranscriptionEntry {
    role: 'user' | 'ai';
    text: string;
    timestamp: number;
}

export interface LiveCallState {
    status: LiveCallStatus;
    /** Call duration in seconds */
    duration: number;
    /** Real-time transcription history */
    transcription: TranscriptionEntry[];
    /** Current partial AI transcription being built */
    currentAiText: string;
    /** Current partial user transcription being built */
    currentUserText: string;
    /** Microphone is muted */
    isMuted: boolean;
    /** Audio input level (0-1) for visualizer */
    audioLevel: number;
    /** Audio output level (0-1) for visualizer */
    outputLevel: number;
    /** Error message if any */
    error: string | null;
    /** Selected voice name */
    voiceName: string;
}

export interface LiveCallActions {
    /** Start a new voice call */
    startCall: (config?: LiveCallConfig) => Promise<void>;
    /** End the current call */
    endCall: () => void;
    /** Toggle microphone mute */
    toggleMute: () => void;
    /** Send a text message during the call */
    sendText: (text: string) => void;
    /** Change voice (requires reconnect) */
    setVoice: (voiceName: string) => void;
    /** Clear error state */
    clearError: () => void;
}

// Available voices for the Live API
export const LIVE_VOICES = [
    { id: 'Kore', name: 'Kore', description: 'Firm, authoritative' },
    { id: 'Puck', name: 'Puck', description: 'Energetic, playful' },
    { id: 'Charon', name: 'Charon', description: 'Deep, calm' },
    { id: 'Fenrir', name: 'Fenrir', description: 'Bold, confident' },
    { id: 'Aoede', name: 'Aoede', description: 'Warm, expressive' },
    { id: 'Leda', name: 'Leda', description: 'Clear, professional' },
    { id: 'Orus', name: 'Orus', description: 'Smooth, composed' },
    { id: 'Zephyr', name: 'Zephyr', description: 'Bright, friendly' },
] as const;

export function useLiveCall(): [LiveCallState, LiveCallActions] {
    // ── State (for UI display only) ──
    const [status, setStatus] = useState<LiveCallStatus>('idle');
    const [duration, setDuration] = useState(0);
    const [transcription, setTranscription] = useState<TranscriptionEntry[]>([]);
    const [currentAiText, setCurrentAiText] = useState('');
    const [currentUserText, setCurrentUserText] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [voiceName, setVoiceName] = useState('Kore');

    // ── Refs for transcription accumulation ──
    // CRITICAL: WebSocket callbacks fire OUTSIDE React's render cycle.
    // Using state for accumulation causes batching race conditions where
    // onTurnComplete reads stale/empty state. Refs are synchronous and
    // always contain the latest value.
    const currentAiTextRef = useRef('');
    const currentUserTextRef = useRef('');
    const onVoiceMessageRef = useRef<((role: 'user' | 'assistant', text: string) => void) | undefined>();

    // ── Refs ──
    const liveClientRef = useRef<GeminiLiveClient | null>(null);
    const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const callStartTimeRef = useRef<number>(0);

    // ── Audio Processor ──
    const onAudioChunk = useCallback((base64Pcm: string) => {
        // Stream mic audio to Gemini
        liveClientRef.current?.sendAudio(base64Pcm);
    }, []);

    const [audioState, audioActions] = useAudioProcessor(onAudioChunk);

    const [language, setLanguage] = useState(() => {
        return typeof navigator !== 'undefined' ? navigator.language : 'en-US';
    });

    // ── Speech Recognition (Client-side fallback for user transcription) ──
    // Since Gemini Live API transcription is unreliable, we use browser's Web Speech API
    const speechRecognition = useSpeechRecognition({
        language,
        continuous: true,
        interimResults: true,
        onResult: (transcript, isFinal) => {
            if (isFinal) {
                // Accumulate final transcription in ref
                currentUserTextRef.current += transcript + ' ';
                // Mirror to state for UI display
                setCurrentUserText(currentUserTextRef.current);
                console.log('[useLiveCall] 🎤 User transcription (final):', transcript);
            } else {
                // Show interim results in UI only (don't accumulate)
                setCurrentUserText(currentUserTextRef.current + transcript);
                console.log('[useLiveCall] 🎤 User transcription (interim):', transcript);
            }
        },
        onError: (error) => {
            console.error('[useLiveCall] Speech recognition error:', error);
            // Don't set error state for minor issues like 'no-speech'
            if (error !== 'no-speech' && error !== 'aborted') {
                setError(`Speech recognition: ${error}`);
            }
        },
    });

    // ── Duration Timer ──
    const startDurationTimer = useCallback(() => {
        callStartTimeRef.current = Date.now();
        durationIntervalRef.current = setInterval(() => {
            setDuration(Math.floor((Date.now() - callStartTimeRef.current) / 1000));
        }, 1000);
    }, []);

    const stopDurationTimer = useCallback(() => {
        if (durationIntervalRef.current) {
            clearInterval(durationIntervalRef.current);
            durationIntervalRef.current = null;
        }
    }, []);

    /**
     * Commit accumulated user text to transcription history + main chat.
     * Returns true if there was text to commit.
     */
    const commitUserText = useCallback(() => {
        const text = currentUserTextRef.current.trim();
        if (!text) {
            console.log('[useLiveCall] ⚠️ No user text to commit');
            return false;
        }

        // Reset ref immediately
        currentUserTextRef.current = '';
        setCurrentUserText('');

        // Add to local transcription
        setTranscription(t => [...t, {
            role: 'user',
            text,
            timestamp: Date.now(),
        }]);

        // Push to main chat history (persists to Supabase)
        if (onVoiceMessageRef.current) {
            console.log('[useLiveCall] 📤 Pushing user message to chat:', text.substring(0, 80));
            onVoiceMessageRef.current('user', text);
        } else {
            console.error('[useLiveCall] ❌ onVoiceMessageRef is null!');
        }

        console.log('[useLiveCall] 📝 Committed user text:', text.substring(0, 80));
        return true;
    }, []);

    /**
     * Commit accumulated AI text to transcription history + main chat.
     * Returns true if there was text to commit.
     */
    const commitAiText = useCallback((suffix?: string) => {
        let text = currentAiTextRef.current.trim();
        if (!text) {
            console.log('[useLiveCall] ⚠️ No AI text to commit');
            return false;
        }

        if (suffix) text += suffix;

        // Reset ref immediately
        currentAiTextRef.current = '';
        setCurrentAiText('');

        // Add to local transcription
        setTranscription(t => [...t, {
            role: 'ai',
            text,
            timestamp: Date.now(),
        }]);

        // Push to main chat history (persists to Supabase)
        if (onVoiceMessageRef.current) {
            console.log('[useLiveCall] 📤 Pushing AI message to chat:', text.substring(0, 80));
            onVoiceMessageRef.current('assistant', text);
        } else {
            console.error('[useLiveCall] ❌ onVoiceMessageRef is null!');
        }

        console.log('[useLiveCall] 📝 Committed AI text:', text.substring(0, 80));
        return true;
    }, []);

    /**
     * Fetch an ephemeral token from the server-side endpoint.
     * The API key is securely handled server-side via key-rotator —
     * NEVER exposed to the browser.
     */
    const fetchEphemeralToken = useCallback(async (config: LiveCallConfig): Promise<string> => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
            throw new Error('Not authenticated — sign in to start a voice call');
        }

        const response = await fetch('/api/dashboard_agent/live-token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
                voiceName: config.voiceName || voiceName,
                systemInstruction: config.systemInstruction || '',
            }),
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({ error: 'Token request failed' }));
            throw new Error(errData.error || `Token request failed: ${response.status}`);
        }

        const data = await response.json();
        return data.token;
    }, [voiceName]);

    // ── Start Call ──
    const startCall = useCallback(async (config: LiveCallConfig = {}) => {
        if (status !== 'idle' && status !== 'error') return;

        setError(null);
        setStatus('connecting');
        setTranscription([]);
        setCurrentAiText('');
        setCurrentUserText('');
        currentAiTextRef.current = '';
        currentUserTextRef.current = '';
        setDuration(0);

        try {
            // 1. Build merged config
            const mergedConfig: LiveCallConfig = {
                voiceName: config.voiceName || voiceName,
                temperature: 0.7,
                systemInstruction: config.systemInstruction ||
                    'You are Vyxel, a helpful AI business assistant. ' +
                    'You help users manage their Facebook pages, understand their analytics, ' +
                    'and provide business insights. Be conversational, warm, and concise. ' +
                    'Keep your responses brief since this is a voice conversation.',
                ...config,
            };

            if (config.language) {
                setLanguage(config.language);
            }

            // Store onVoiceMessage callback in ref for endCall access
            onVoiceMessageRef.current = mergedConfig.onVoiceMessage;
            console.log('[useLiveCall] 🔗 onVoiceMessage callback stored:', !!onVoiceMessageRef.current);

            // 2. Fetch ephemeral token from server (API key never touches browser)
            const ephemeralToken = await fetchEphemeralToken(mergedConfig);

            // 3. Create Live Client with callbacks
            const client = new GeminiLiveClient(
                {
                    onAudioData: (data) => {
                        audioActions.playAudioChunk(data);
                    },
                    onOutputTranscription: (text) => {
                        // Accumulate in ref (synchronous, no batching issues)
                        currentAiTextRef.current += text;
                        // Mirror to state for UI display
                        setCurrentAiText(currentAiTextRef.current);

                        console.log('[useLiveCall] 🎤 AI transcription:', text);
                    },
                    onInputTranscription: (text) => {
                        // Accumulate in ref (synchronous, no batching issues)
                        currentUserTextRef.current += text;
                        // Mirror to state for UI display
                        setCurrentUserText(currentUserTextRef.current);

                        console.log('[useLiveCall] 🎤 User transcription:', text);
                    },
                    onStatusChange: (newStatus) => {
                        setStatus(newStatus);
                        if (newStatus === 'active') {
                            startDurationTimer();
                        }
                    },
                    onInterrupted: () => {
                        // Clear playback queue on interruption
                        audioActions.clearPlaybackQueue();

                        // Commit partial user text (user interrupted AI)
                        commitUserText();

                        // Commit partial AI text with [interrupted] tag
                        commitAiText(' [interrupted]');
                    },
                    onTurnComplete: () => {
                        console.log('[useLiveCall] 🔄 Turn complete - committing messages');
                        // Commit user text FIRST (user spoke, then AI responded)
                        const userCommitted = commitUserText();
                        // Then commit AI text
                        const aiCommitted = commitAiText();
                        console.log('[useLiveCall] ✅ Committed:', { user: userCommitted, ai: aiCommitted });
                    },
                    onError: (errMsg) => {
                        setError(errMsg);
                    },
                    onClose: (reason) => {
                        console.log('[useLiveCall] Connection closed:', reason);
                        stopDurationTimer();
                    },
                },
                mergedConfig,
            );

            liveClientRef.current = client;

            // 4. Connect to Gemini
            await client.connect(ephemeralToken);

            // 5. Start microphone
            await audioActions.startMic();

            // 6. Start speech recognition (if supported)
            if (speechRecognition.isSupported) {
                console.log('[useLiveCall] 🎤 Starting speech recognition...');
                speechRecognition.start();
            } else {
                console.warn('[useLiveCall] ⚠️ Speech recognition not supported in this browser');
            }

        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to start call';
            setError(msg);
            setStatus('error');
            stopDurationTimer();
            console.error('[useLiveCall] Start call error:', err);
        }
    }, [status, voiceName, fetchEphemeralToken, audioActions, startDurationTimer, stopDurationTimer, commitUserText, commitAiText]);

    // ── End Call ──
    const endCall = useCallback(() => {
        // Stop speech recognition
        if (speechRecognition.isListening) {
            console.log('[useLiveCall] 🔴 Stopping speech recognition...');
            speechRecognition.stop();
        }

        // Stop mic
        audioActions.stopMic();
        audioActions.clearPlaybackQueue();

        // Disconnect from Gemini
        if (liveClientRef.current) {
            liveClientRef.current.disconnect();
            liveClientRef.current = null;
        }

        // Stop timer
        stopDurationTimer();

        // Commit any remaining text (user first, then AI)
        commitUserText();
        commitAiText();

        setStatus('idle');
    }, [audioActions, stopDurationTimer, commitUserText, commitAiText, speechRecognition]);

    // ── Toggle Mute ──
    const toggleMute = useCallback(() => {
        audioActions.toggleMute();
    }, [audioActions]);

    // ── Send Text ──
    const sendText = useCallback((text: string) => {
        liveClientRef.current?.sendText(text);
    }, []);

    // ── Set Voice ──
    const setVoice = useCallback((name: string) => {
        setVoiceName(name);
    }, []);

    // ── Clear Error ──
    const clearError = useCallback(() => {
        setError(null);
        if (status === 'error') {
            setStatus('idle');
        }
    }, [status]);

    // ── Cleanup on unmount ──
    useEffect(() => {
        return () => {
            if (liveClientRef.current) {
                liveClientRef.current.disconnect();
                liveClientRef.current = null;
            }
            audioActions.cleanup();
            stopDurationTimer();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Compose state ──
    const state: LiveCallState = {
        status,
        duration,
        transcription,
        currentAiText,
        currentUserText,
        isMuted: audioState.isMuted,
        audioLevel: audioState.audioLevel,
        outputLevel: audioState.outputLevel,
        error: error || audioState.error,
        voiceName,
    };

    const actions: LiveCallActions = {
        startCall,
        endCall,
        toggleMute,
        sendText,
        setVoice,
        clearError,
    };

    return [state, actions];
}
