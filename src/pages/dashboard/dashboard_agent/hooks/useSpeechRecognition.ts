/**
 * useSpeechRecognition.ts — Browser Speech Recognition Hook
 * 
 * Provides client-side speech-to-text using the Web Speech API.
 * This is a fallback solution since Gemini Live API transcription is unreliable.
 * 
 * Features:
 * - Real-time speech recognition
 * - Continuous listening mode
 * - Interim and final results
 * - Language configuration
 * - Auto-restart on errors
 */

import { useEffect, useRef, useCallback, useState } from 'react';

// Web Speech API types (not in TypeScript by default)
interface SpeechRecognitionEvent extends Event {
    results: SpeechRecognitionResultList;
    resultIndex: number;
}

interface SpeechRecognitionErrorEvent extends Event {
    error: string;
    message: string;
}

interface SpeechRecognition extends EventTarget {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    start(): void;
    stop(): void;
    abort(): void;
    onresult: ((event: SpeechRecognitionEvent) => void) | null;
    onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
    onend: (() => void) | null;
    onstart: (() => void) | null;
}

interface SpeechRecognitionConstructor {
    new(): SpeechRecognition;
}

declare global {
    interface Window {
        SpeechRecognition?: SpeechRecognitionConstructor;
        webkitSpeechRecognition?: SpeechRecognitionConstructor;
    }
}

export interface UseSpeechRecognitionOptions {
    /** Language code (e.g., 'en-US', 'ar-SA', 'fr-FR') */
    language?: string;
    /** Enable continuous listening (auto-restart) */
    continuous?: boolean;
    /** Enable interim (partial) results */
    interimResults?: boolean;
    /** Callback for final transcription results */
    onResult?: (transcript: string, isFinal: boolean) => void;
    /** Callback for errors */
    onError?: (error: string) => void;
}

export interface UseSpeechRecognitionReturn {
    /** Whether speech recognition is supported in this browser */
    isSupported: boolean;
    /** Whether recognition is currently active */
    isListening: boolean;
    /** Start listening */
    start: () => void;
    /** Stop listening */
    stop: () => void;
    /** Current transcript (interim + final) */
    transcript: string;
    /** Last error message */
    error: string | null;
}

/**
 * Hook for browser-based speech recognition
 */
export function useSpeechRecognition(
    options: UseSpeechRecognitionOptions = {}
): UseSpeechRecognitionReturn {
    const {
        language = 'en-US',
        continuous = true,
        interimResults = true,
        onResult,
        onError,
    } = options;

    const recognitionRef = useRef<SpeechRecognition | null>(null);
    const isListeningRef = useRef(false);
    const restartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onResultRef = useRef(onResult);
    const onErrorRef = useRef(onError);

    const [isListening, setIsListening] = useState(false);
    const [transcript, setTranscript] = useState('');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        onResultRef.current = onResult;
        onErrorRef.current = onError;
    }, [onResult, onError]);

    // Check if Web Speech API is supported
    const isSupported = typeof window !== 'undefined' &&
        (!!window.SpeechRecognition || !!window.webkitSpeechRecognition);

    // Initialize speech recognition
    useEffect(() => {
        if (!isSupported) {
            console.warn('[SpeechRecognition] Web Speech API not supported in this browser');
            return;
        }

        const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognitionAPI) return;

        const recognition = new SpeechRecognitionAPI();
        recognition.continuous = continuous;
        recognition.interimResults = interimResults;
        recognition.lang = language;

        // Handle results
        recognition.onresult = (event: SpeechRecognitionEvent) => {
            let interimTranscript = '';
            let finalTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; i++) {
                const result = event.results[i];
                const transcriptPart = result[0].transcript;

                if (result.isFinal) {
                    finalTranscript += transcriptPart + ' ';
                } else {
                    interimTranscript += transcriptPart;
                }
            }

            // Update local state
            if (finalTranscript) {
                setTranscript(prev => prev + finalTranscript);
                console.log('[SpeechRecognition] 🎤 Final:', finalTranscript.trim());
                onResultRef.current?.(finalTranscript.trim(), true);
            } else if (interimTranscript) {
                console.log('[SpeechRecognition] 🎤 Interim:', interimTranscript);
                onResultRef.current?.(interimTranscript, false);
            }
        };

        // Handle errors
        recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
            console.error('[SpeechRecognition] ❌ Error:', event.error, event.message);
            setError(event.error);
            onErrorRef.current?.(event.error);

            // Don't auto-restart on certain errors
            if (event.error === 'no-speech' || event.error === 'aborted') {
                isListeningRef.current = false;
                setIsListening(false);
            }
        };

        // Handle end (auto-restart if continuous)
        recognition.onend = () => {
            console.log('[SpeechRecognition] 🔴 Recognition ended, isListening:', isListeningRef.current);
            // Only auto-restart if we're supposed to be listening
            if (continuous && isListeningRef.current) {
                console.log('[SpeechRecognition] 🔄 Auto-restarting...');
                if (restartTimeoutRef.current) {
                    clearTimeout(restartTimeoutRef.current);
                }
                // Small delay before restart to avoid rapid restart loops
                restartTimeoutRef.current = setTimeout(() => {
                    if (recognitionRef.current && isListeningRef.current) {
                        try {
                            recognitionRef.current.start();
                        } catch (err) {
                            console.warn('[SpeechRecognition] Failed to restart:', err);
                            isListeningRef.current = false;
                            setIsListening(false);
                        }
                    }
                }, 100);
            } else {
                isListeningRef.current = false;
                setIsListening(false);
            }
        };

        // Handle start
        recognition.onstart = () => {
            console.log('[SpeechRecognition] 🟢 Recognition started');
            isListeningRef.current = true;
            setIsListening(true);
            setError(null);
        };

        recognitionRef.current = recognition;

        return () => {
            if (restartTimeoutRef.current) {
                clearTimeout(restartTimeoutRef.current);
                restartTimeoutRef.current = null;
            }
            if (recognitionRef.current) {
                recognitionRef.current.stop();
                recognitionRef.current = null;
            }
        };
    }, [isSupported, language, continuous, interimResults]);

    // Start recognition
    const start = useCallback(() => {
        if (!recognitionRef.current || isListeningRef.current) {
            console.log('[SpeechRecognition] ⚠️ Cannot start - already listening or no recognition');
            return;
        }

        try {
            setTranscript('');
            setError(null);
            isListeningRef.current = true;
            recognitionRef.current.start();
        } catch (err) {
            const errorMsg = err instanceof Error ? err.message : 'Failed to start recognition';
            console.error('[SpeechRecognition] Start error:', errorMsg);
            setError(errorMsg);
            onError?.(errorMsg);
            isListeningRef.current = false;
        }
    }, [onError]);

    // Stop recognition
    const stop = useCallback(() => {
        if (!recognitionRef.current || !isListeningRef.current) {
            console.log('[SpeechRecognition] ⚠️ Cannot stop - not listening');
            return;
        }

        if (restartTimeoutRef.current) {
            clearTimeout(restartTimeoutRef.current);
            restartTimeoutRef.current = null;
        }

        try {
            isListeningRef.current = false;
            recognitionRef.current.stop();
            setIsListening(false);
        } catch (err) {
            console.error('[SpeechRecognition] Stop error:', err);
        }
    }, []);

    return {
        isSupported,
        isListening,
        start,
        stop,
        transcript,
        error,
    };
}
