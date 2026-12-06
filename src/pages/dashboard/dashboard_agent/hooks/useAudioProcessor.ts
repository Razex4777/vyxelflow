/**
 * useAudioProcessor — Browser microphone capture + audio playback for Live API
 *
 * Handles:
 * - Mic capture via getUserMedia → PCM 16kHz Int16 → base64 chunks
 * - Audio playback via AudioContext (decode 24kHz PCM from Gemini)
 * - Audio level metering for visualizer
 * - Interruption handling (clear playback queue on VAD interrupt)
 *
 * Audio formats per Gemini Live API spec:
 * - Input: 16-bit PCM, 16kHz, mono
 * - Output: 16-bit PCM, 24kHz, mono
 *
 * Performance optimizations (v2):
 * - Pre-allocated typed arrays to eliminate GC pressure during streaming
 * - Batch-scheduled playback (schedules all queued chunks at once, no recursive onended)
 * - Throttled setState for audio levels (every 3rd frame) to reduce React re-renders
 * - Reuse playback AudioContext across the entire session lifetime
 * - Optimized base64 encoding using Uint8Array.reduce instead of string concatenation
 */

import { useState, useRef, useCallback, useEffect } from 'react';

const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const BUFFER_SIZE = 2048; // Smaller buffer = lower latency (was 4096)

// Throttle audio level updates to every Nth audio frame to reduce re-renders
const LEVEL_UPDATE_INTERVAL = 3;

interface AudioProcessorState {
    isMicActive: boolean;
    isMuted: boolean;
    audioLevel: number; // 0-1 normalized input level
    outputLevel: number; // 0-1 normalized output level
    error: string | null;
}

interface AudioProcessorActions {
    startMic: () => Promise<void>;
    stopMic: () => void;
    toggleMute: () => void;
    playAudioChunk: (base64Data: string) => void;
    clearPlaybackQueue: () => void;
    cleanup: () => void;
}

type OnAudioChunk = (base64Pcm: string) => void;

// ── Pre-allocated lookup table for base64 encoding ──
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function uint8ToBase64(bytes: Uint8Array): string {
    let result = '';
    const len = bytes.length;
    const remainder = len % 3;

    for (let i = 0; i < len - remainder; i += 3) {
        const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
        result +=
            BASE64_CHARS[a >> 2] +
            BASE64_CHARS[((a & 3) << 4) | (b >> 4)] +
            BASE64_CHARS[((b & 15) << 2) | (c >> 6)] +
            BASE64_CHARS[c & 63];
    }
    if (remainder === 1) {
        const a = bytes[len - 1];
        result += BASE64_CHARS[a >> 2] + BASE64_CHARS[(a & 3) << 4] + '==';
    } else if (remainder === 2) {
        const a = bytes[len - 2], b = bytes[len - 1];
        result += BASE64_CHARS[a >> 2] + BASE64_CHARS[((a & 3) << 4) | (b >> 4)] + BASE64_CHARS[(b & 15) << 2] + '=';
    }
    return result;
}

export function useAudioProcessor(onAudioChunk: OnAudioChunk): [AudioProcessorState, AudioProcessorActions] {
    const [state, setState] = useState<AudioProcessorState>({
        isMicActive: false,
        isMuted: false,
        audioLevel: 0,
        outputLevel: 0,
        error: null,
    });

    // Audio context refs
    const audioContextRef = useRef<AudioContext | null>(null);
    const mediaStreamRef = useRef<MediaStream | null>(null);
    const audioWorkletNodeRef = useRef<AudioWorkletNode | null>(null);
    const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const isMutedRef = useRef(false);
    const onAudioChunkRef = useRef(onAudioChunk);

    // Playback refs — single AudioContext reused across all chunks
    const playbackAudioContextRef = useRef<AudioContext | null>(null);
    const playbackQueueRef = useRef<Float32Array[]>([]);
    const isPlayingRef = useRef(false);
    const nextPlayTimeRef = useRef(0);

    // Throttle counters — reduce setState calls during high-frequency audio
    const inputLevelFrameRef = useRef(0);
    const outputLevelFrameRef = useRef(0);

    // Pre-allocated resampling buffer — avoid allocating in hot path
    const resampleBufferRef = useRef<Float32Array | null>(null);

    // Keep ref in sync
    useEffect(() => {
        onAudioChunkRef.current = onAudioChunk;
    }, [onAudioChunk]);

    /**
     * Convert Float32 audio buffer to Int16 PCM, then to base64
     * Optimized: uses pre-allocated lookup table for base64
     */
    const float32ToBase64Pcm = useCallback((float32Array: Float32Array): string => {
        const int16Array = new Int16Array(float32Array.length);
        for (let i = 0; i < float32Array.length; i++) {
            const sample = Math.max(-1, Math.min(1, float32Array[i]));
            int16Array[i] = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
        }
        return uint8ToBase64(new Uint8Array(int16Array.buffer));
    }, []);

    /**
     * Resample audio from sourceRate to targetRate
     * Optimized: reuses buffer when possible
     */
    const resample = useCallback((inputBuffer: Float32Array, sourceRate: number, targetRate: number): Float32Array => {
        if (sourceRate === targetRate) return inputBuffer;
        const ratio = sourceRate / targetRate;
        const outputLength = Math.floor(inputBuffer.length / ratio);

        // Reuse buffer if same length
        let output = resampleBufferRef.current;
        if (!output || output.length !== outputLength) {
            output = new Float32Array(outputLength);
            resampleBufferRef.current = output;
        }

        for (let i = 0; i < outputLength; i++) {
            const srcIndex = i * ratio;
            const low = Math.floor(srcIndex);
            const high = Math.min(low + 1, inputBuffer.length - 1);
            const frac = srcIndex - low;
            output[i] = inputBuffer[low] * (1 - frac) + inputBuffer[high] * frac;
        }
        return output;
    }, []);

    /**
     * Calculate RMS audio level (0-1) — fast path
     */
    const calculateLevel = useCallback((buffer: Float32Array): number => {
        let sum = 0;
        // Sample every 4th sample for speed (negligible accuracy loss)
        const step = 4;
        const len = buffer.length;
        for (let i = 0; i < len; i += step) {
            sum += buffer[i] * buffer[i];
        }
        return Math.sqrt(sum / (len / step));
    }, []);

    /**
     * Start microphone capture
     */
    const startMic = useCallback(async () => {
        try {
            setState(prev => ({ ...prev, error: null }));

            // Request microphone with low-latency constraints
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    channelCount: 1,
                    sampleRate: INPUT_SAMPLE_RATE,
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
            });

            mediaStreamRef.current = stream;

            // Create AudioContext with explicit low-latency hint
            const ctx = new AudioContext({
                sampleRate: INPUT_SAMPLE_RATE,
                latencyHint: 'interactive', // Prioritize low latency over power
            });
            audioContextRef.current = ctx;

            // Create source from mic stream
            const source = ctx.createMediaStreamSource(stream);
            sourceNodeRef.current = source;

            // Modern AudioWorkletNode matching big tech optimization
            const workletCode = `
                class RecorderWorklet extends AudioWorkletProcessor {
                  constructor() {
                    super();
                    this.bufferSize = ${BUFFER_SIZE};
                    this.buffer = new Float32Array(this.bufferSize);
                    this.bytesWritten = 0;
                  }

                  process(inputs, outputs, parameters) {
                    const input = inputs[0];
                    if (input && input.length > 0) {
                      const channelData = input[0];
                      for (let i = 0; i < channelData.length; i++) {
                        this.buffer[this.bytesWritten++] = channelData[i];
                        if (this.bytesWritten >= this.bufferSize) {
                          this.port.postMessage(this.buffer);
                          this.buffer = new Float32Array(this.bufferSize);
                          this.bytesWritten = 0;
                        }
                      }
                    }
                    return true;
                  }
                }
                registerProcessor('recorder-worklet', RecorderWorklet);
            `;
            const blob = new Blob([workletCode], { type: 'application/javascript' });
            const url = URL.createObjectURL(blob);
            await ctx.audioWorklet.addModule(url);
            URL.revokeObjectURL(url);

            const workletNode = new AudioWorkletNode(ctx, 'recorder-worklet');
            audioWorkletNodeRef.current = workletNode;

            workletNode.port.onmessage = (event: MessageEvent) => {
                if (isMutedRef.current) return;

                const inputData = event.data as Float32Array;

                // Throttle audio Level setState to every Nth frame
                inputLevelFrameRef.current++;
                if (inputLevelFrameRef.current >= LEVEL_UPDATE_INTERVAL) {
                    inputLevelFrameRef.current = 0;
                    const level = calculateLevel(inputData);
                    setState(prev => ({ ...prev, audioLevel: Math.min(1, level * 5) }));
                }

                // Resample to 16kHz if needed
                const resampled = ctx.sampleRate !== INPUT_SAMPLE_RATE
                    ? resample(inputData, ctx.sampleRate, INPUT_SAMPLE_RATE)
                    : new Float32Array(inputData);

                // Convert to base64 PCM and send
                const base64Chunk = float32ToBase64Pcm(resampled);
                onAudioChunkRef.current(base64Chunk);
            };

            // Connect: mic → processor → destination (required for processing)
            source.connect(workletNode);
            workletNode.connect(ctx.destination);

            // Pre-warm playback context so first response plays instantly
            if (!playbackAudioContextRef.current || playbackAudioContextRef.current.state === 'closed') {
                playbackAudioContextRef.current = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
            }

            setState(prev => ({ ...prev, isMicActive: true }));
            console.log('[AudioProcessor] 🎤 Microphone started');
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to access microphone';
            console.error('[AudioProcessor] Mic error:', message);
            setState(prev => ({ ...prev, error: message }));
        }
    }, [calculateLevel, float32ToBase64Pcm, resample]);

    /**
     * Stop microphone capture
     */
    const stopMic = useCallback(() => {
        // Disconnect audio nodes
        if (audioWorkletNodeRef.current) {
            audioWorkletNodeRef.current.disconnect();
            audioWorkletNodeRef.current.port.onmessage = null;
            audioWorkletNodeRef.current = null;
        }
        if (sourceNodeRef.current) {
            sourceNodeRef.current.disconnect();
            sourceNodeRef.current = null;
        }

        // Stop media stream tracks
        if (mediaStreamRef.current) {
            for (const track of mediaStreamRef.current.getTracks()) {
                track.stop();
            }
            mediaStreamRef.current = null;
        }

        // Close input audio context
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.close().catch(() => { /* ignore */ });
            audioContextRef.current = null;
        }

        setState(prev => ({
            ...prev,
            isMicActive: false,
            audioLevel: 0,
        }));
        console.log('[AudioProcessor] 🎤 Microphone stopped');
    }, []);

    /**
     * Toggle mute (mic still captures but doesn't send)
     */
    const toggleMute = useCallback(() => {
        isMutedRef.current = !isMutedRef.current;
        setState(prev => ({ ...prev, isMuted: isMutedRef.current }));
    }, []);

    /**
     * Play a base64-encoded PCM audio chunk from Gemini (24kHz, 16-bit, mono)
     * Optimized: batch-schedule all queued chunks in a single animation frame
     */
    const playAudioChunk = useCallback((base64Data: string) => {
        try {
            // Decode base64 to binary
            const binaryStr = atob(base64Data);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) {
                bytes[i] = binaryStr.charCodeAt(i);
            }

            // Convert Int16 PCM to Float32
            const int16Array = new Int16Array(bytes.buffer);
            const float32Array = new Float32Array(int16Array.length);
            for (let i = 0; i < int16Array.length; i++) {
                float32Array[i] = int16Array[i] / 0x8000;
            }

            // Throttled output level update
            outputLevelFrameRef.current++;
            if (outputLevelFrameRef.current >= LEVEL_UPDATE_INTERVAL) {
                outputLevelFrameRef.current = 0;
                const level = calculateLevel(float32Array);
                setState(prev => ({ ...prev, outputLevel: Math.min(1, level * 5) }));
            }

            // Queue for playback
            playbackQueueRef.current.push(float32Array);
            schedulePlayback();
        } catch (err) {
            console.warn('[AudioProcessor] Playback decode error:', err);
        }
    }, [calculateLevel]);

    /**
     * Schedule queued audio for gapless playback
     * Optimized: batch-schedules ALL queued chunks at once instead of
     * recursive onended callbacks (eliminates inter-chunk gaps)
     */
    const schedulePlayback = useCallback(() => {
        if (isPlayingRef.current) return;
        isPlayingRef.current = true;

        const drainQueue = () => {
            const queue = playbackQueueRef.current;
            if (queue.length === 0) {
                isPlayingRef.current = false;
                setState(prev => ({ ...prev, outputLevel: 0 }));
                return;
            }

            // Reuse session-long playback context
            let playbackCtx = playbackAudioContextRef.current;
            if (!playbackCtx || playbackCtx.state === 'closed') {
                playbackCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
                playbackAudioContextRef.current = playbackCtx;
            }

            // Resume if suspended (browser autoplay policy)
            if (playbackCtx.state === 'suspended') {
                playbackCtx.resume().catch(() => { });
            }

            const now = playbackCtx.currentTime;
            let scheduleTime = Math.max(now, nextPlayTimeRef.current);

            // Batch-schedule every chunk currently in the queue
            let lastSource: AudioBufferSourceNode | null = null;
            while (queue.length > 0) {
                const chunk = queue.shift()!;
                const buffer = playbackCtx.createBuffer(1, chunk.length, OUTPUT_SAMPLE_RATE);
                buffer.getChannelData(0).set(chunk);

                const source = playbackCtx.createBufferSource();
                source.buffer = buffer;
                source.connect(playbackCtx.destination);
                source.start(scheduleTime);
                scheduleTime += buffer.duration;
                lastSource = source;
            }

            nextPlayTimeRef.current = scheduleTime;

            // When the LAST scheduled chunk finishes, check for new arrivals
            if (lastSource) {
                lastSource.onended = () => {
                    // If more chunks arrived during playback, drain again
                    if (playbackQueueRef.current.length > 0) {
                        drainQueue();
                    } else {
                        isPlayingRef.current = false;
                        setState(prev => ({ ...prev, outputLevel: 0 }));
                    }
                };
            } else {
                isPlayingRef.current = false;
            }
        };

        drainQueue();
    }, []);

    /**
     * Clear playback queue (called on VAD interruption)
     * Closes and recreates the AudioContext to immediately stop all scheduled audio.
     */
    const clearPlaybackQueue = useCallback(() => {
        playbackQueueRef.current = [];
        isPlayingRef.current = false;
        nextPlayTimeRef.current = 0;

        // Close and recreate the context to immediately stop all scheduled audio
        const ctx = playbackAudioContextRef.current;
        if (ctx && ctx.state !== 'closed') {
            // Close and recreate to immediately stop all scheduled audio
            ctx.close().catch(() => { });
            playbackAudioContextRef.current = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
        }

        setState(prev => ({ ...prev, outputLevel: 0 }));
    }, []);

    /**
     * Full cleanup
     */
    const cleanup = useCallback(() => {
        stopMic();
        clearPlaybackQueue();
        // Now close playback context fully
        if (playbackAudioContextRef.current && playbackAudioContextRef.current.state !== 'closed') {
            playbackAudioContextRef.current.close().catch(() => { });
            playbackAudioContextRef.current = null;
        }
    }, [stopMic, clearPlaybackQueue]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            stopMic();
            // Close playback context on unmount
            if (playbackAudioContextRef.current && playbackAudioContextRef.current.state !== 'closed') {
                playbackAudioContextRef.current.close().catch(() => { });
                playbackAudioContextRef.current = null;
            }
        };
    }, [stopMic]);

    return [
        state,
        { startMic, stopMic, toggleMute, playAudioChunk, clearPlaybackQueue, cleanup },
    ];
}
