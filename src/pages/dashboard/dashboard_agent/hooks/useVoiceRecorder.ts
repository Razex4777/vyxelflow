/**
 * useVoiceRecorder — Hold-to-record with audio blob + Gemini transcription
 *
 * Flow:
 *  1. Hold mic → record high-quality audio (MediaRecorder, 320kbps opus)
 *  2. Release → audio blob converted to base64
 *  3. onSendVoice(base64, mimeType) called → AgentInput sends to Gemini
 *     as inline audio data with "[User_VOICE]" prefix
 *  4. Gemini transcribes + responds natively (no client-side STT needed)
 *
 * Why not Web Speech API?
 *  In testing, SpeechRecognition returns empty strings — likely due to the
 *  mic being shared with MediaRecorder or network STT being unavailable.
 *  Gemini handles audio natively and is already wired into the pipeline.
 */

import { useState, useRef, useCallback, useEffect } from 'react';

// ── Types ──

export type RecordingState = 'idle' | 'recording' | 'paused' | 'processing';

export interface UseVoiceRecorderOptions {
  /** Called on successful release with raw audio data */
  onSendVoice: (audioBase64: string, mimeType: string) => void;
  /** Minimum hold duration (ms) — shorter = accidental tap (cancelled) */
  minDurationMs?: number;
}

export interface UseVoiceRecorderReturn {
  state: RecordingState;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  pauseRecording: () => void;
  resumeRecording: () => void;
  cancelRecording: () => void;
  audioLevel: number;
  duration: number;
  isSupported: boolean;
  error: string | null;
}

// ══════════════════════════════════════════════════════════════

export function useVoiceRecorder({
  onSendVoice,
  minDurationMs = 500,
}: UseVoiceRecorderOptions): UseVoiceRecorderReturn {
  const [state, setState] = useState<RecordingState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // ── Refs ──
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<BlobPart[]>([]); // Collect audio blob chunks
  const mimeTypeRef = useRef<string>('audio/webm;codecs=opus');
  const startTimeRef = useRef(0);
  // Accumulated recording time (ms) from all segments before the current one.
  // Updated on pause so stopRecording / onstop always sees the full elapsed time.
  const pausedElapsedRef = useRef(0);
  const cancelledRef = useRef(false);
  const isActiveRef = useRef(false);
  const pendingStopRef = useRef(false);
  const onSendRef = useRef(onSendVoice);
  onSendRef.current = onSendVoice;

  const isSupported =
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined';

  // ── Audio Level Metering ──

  const stopMetering = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }
    if (audioCtxRef.current?.state !== 'closed') {
      audioCtxRef.current?.close().catch(() => {});
    }
    audioCtxRef.current = null;
    setAudioLevel(0);
  }, []);

  const startMetering = useCallback((stream: MediaStream) => {
    try {
      const ctx = new AudioContext({ sampleRate: 48000 });
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        setAudioLevel(Math.sqrt(sum / data.length) / 255);
        animFrameRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Metering optional
    }
  }, []);

  // ── Timer ──

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    startTimeRef.current = Date.now();
    pausedElapsedRef.current = 0;
    setDuration(0);
    timerRef.current = setInterval(() => {
      setDuration(Math.floor((pausedElapsedRef.current + Date.now() - startTimeRef.current) / 1000));
    }, 200);
  }, []);

  // ── Stream release ──

  const releaseStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  // ── Convert blob to base64 ──

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        if (typeof result !== 'string' || !result.includes(',')) {
          reject(new Error('[blobToBase64] Invalid reader.result: expected data URL with comma'));
          return;
        }
        // Strip "data:...;base64," prefix
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('[blobToBase64] FileReader error'));
      reader.readAsDataURL(blob);
    });

  // ── START (onPointerDown) ──

  const startRecording = useCallback(async () => {
    if (!isSupported) {
      setError('Recording not supported in this browser');
      return;
    }

    setError(null);
    cancelledRef.current = false;
    pendingStopRef.current = false;
    pausedElapsedRef.current = 0;
    chunksRef.current = [];

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000,
          channelCount: 1,
        },
      });
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow access in browser settings.'
          : 'Could not access microphone. Please check your settings.';
      setError(msg);
      setState('idle');
      return;
    }

    // User already released or cancelled during getUserMedia — bail cleanly
    if (pendingStopRef.current || cancelledRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      pendingStopRef.current = false;
      setState('idle');
      return;
    }

    streamRef.current = stream;

    // Pick best supported codec (opus preferred for voice quality)
    const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
      .find((t) => MediaRecorder.isTypeSupported(t)) || 'audio/webm';
    mimeTypeRef.current = mimeType;

    const recorder = new MediaRecorder(stream, {
      mimeType,
      audioBitsPerSecond: 320_000, // 320kbps — studio quality
    });

    // Collect every chunk into our array
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunksRef.current.push(e.data);
      }
    };

    recorder.onstop = async () => {
      // Use accumulated time (handles pause/resume correctly)
      const totalElapsedMs = pausedElapsedRef.current;

      if (cancelledRef.current || totalElapsedMs < minDurationMs) {
        console.log('[VoiceRecorder] Too short or cancelled — discarding');
        setState('idle');
        setDuration(0);
        return;
      }

      setState('processing');

      try {
        const blob = new Blob(chunksRef.current, { type: mimeTypeRef.current });
        console.log('[VoiceRecorder] Audio blob:', blob.size, 'bytes,', mimeTypeRef.current);

        if (blob.size < 100) {
          console.warn('[VoiceRecorder] Blob too small — discarding');
          setState('idle');
          return;
        }

        const base64 = await blobToBase64(blob);
        console.log('[VoiceRecorder] ✅ Sending audio blob, base64 length:', base64.length);
        onSendRef.current(base64, mimeTypeRef.current);
      } catch (err) {
        console.error('[VoiceRecorder] Failed to process audio:', err);
        setError('Failed to process voice message. Please try again.');
      } finally {
        setState('idle');
        setDuration(0);
      }
    };

    // Small timeslice (250ms) for responsive chunk collection
    recorder.start(250);
    mediaRecorderRef.current = recorder;
    isActiveRef.current = true;

    startMetering(stream);
    startTimer();
    setState('recording');
  }, [isSupported, startMetering, startTimer, minDurationMs]);

  // ── PAUSE ──

  const pauseRecording = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (!isActiveRef.current || mr?.state !== 'recording') return;

    // Accumulate this segment's elapsed time
    pausedElapsedRef.current += Date.now() - startTimeRef.current;

    stopTimer();
    stopMetering();
    mr.pause();
    setState('paused');
  }, [stopTimer, stopMetering]);

  // ── RESUME ──

  const resumeRecording = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (!isActiveRef.current || mr?.state !== 'paused') return;

    mr.resume();
    // Reset segment start for the new recording segment
    startTimeRef.current = Date.now();
    // Restart the timer; it reads pausedElapsedRef + current segment
    timerRef.current = setInterval(() => {
      setDuration(Math.floor((pausedElapsedRef.current + Date.now() - startTimeRef.current) / 1000));
    }, 200);
    if (streamRef.current) startMetering(streamRef.current);
    setState('recording');
  }, [startMetering]);

  // ── STOP — commits and sends audio ──

  const stopRecording = useCallback(() => {
    if (!isActiveRef.current) {
      pendingStopRef.current = true;
      return;
    }
    isActiveRef.current = false;
    cancelledRef.current = false;

    stopTimer();
    stopMetering();

    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      if (mr.state === 'recording') {
        // Flush final segment time before stop so onstop sees the full total
        pausedElapsedRef.current += Date.now() - startTimeRef.current;
        mr.stop();
      } else if (mr.state === 'paused') {
        // Must resume before stopping so the browser fires ondataavailable + onstop
        mr.resume();
        mr.stop();
      }
    }

    // Release stream shortly after so onstop fires cleanly
    setTimeout(() => releaseStream(), 100);
  }, [stopTimer, stopMetering, releaseStream]);

  // ── CANCEL ──

  const cancelRecording = useCallback(() => {
    if (!isActiveRef.current) {
      cancelledRef.current = true;
      pendingStopRef.current = false;
      return;
    }
    isActiveRef.current = false;
    cancelledRef.current = true;
    pausedElapsedRef.current = 0;

    stopTimer();
    stopMetering();

    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      // Must resume a paused recorder before calling stop()
      if (mr.state === 'paused') mr.resume();
      mr.stop();
    }

    setTimeout(() => releaseStream(), 100);
    setDuration(0);
  }, [stopTimer, stopMetering, releaseStream]);

  // ── Cleanup on unmount ──

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      isActiveRef.current = false;
      pausedElapsedRef.current = 0;
      stopTimer();
      stopMetering();
      const mr = mediaRecorderRef.current;
      if (mr?.state !== 'inactive') {
        try {
          if (mr?.state === 'paused') mr.resume();
          mr?.stop();
        } catch { /* ignore */ }
      }
      releaseStream();
    };
  }, [stopTimer, stopMetering, releaseStream]);

  return {
    state,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    cancelRecording,
    audioLevel,
    duration,
    isSupported,
    error,
  };
}
