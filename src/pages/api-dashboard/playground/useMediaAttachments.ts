/**
 * Playground — Media Attachments Hook
 * ======================================
 * Manages image attachment (via file input) and audio recording (via MediaRecorder).
 */

import { useState, useRef, useCallback } from 'react';

export interface AttachedImage {
  dataUrl: string;
  name: string;
}

export function useMediaAttachments() {
  const [attachedImage, setAttachedImage] = useState<AttachedImage | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* ── Image Selection ── */
  const handleImageSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      setAttachedImage({ dataUrl: reader.result as string, name: file.name });
    };
    reader.readAsDataURL(file);
    e.target.value = ''; // reset so same file can be reselected
  }, []);

  /* ── Audio Recording Toggle ── */
  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Safari doesn't support audio/webm — find a supported MIME type
      const MIME_CANDIDATES = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
      ];
      const supportedMime = MIME_CANDIDATES.find(m => MediaRecorder.isTypeSupported(m));
      const recorderOptions: MediaRecorderOptions = supportedMime ? { mimeType: supportedMime } : {};
      const effectiveMime = supportedMime ?? 'audio/webm';

      const recorder = new MediaRecorder(stream, recorderOptions);
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: effectiveMime });
        setAudioBlob(blob);
        stream.getTracks().forEach(t => t.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      console.error('[MIC] Permission denied or not supported');
    }
  }, [isRecording]);

  /* ── Base64 helper ── */
  const blobToBase64 = useCallback((blob: Blob): Promise<string> =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
      reader.readAsDataURL(blob);
    }), []);

  /* ── Reset all media ── */
  const clearMedia = useCallback(() => {
    setAttachedImage(null);
    setAudioBlob(null);
  }, []);

  return {
    attachedImage,
    setAttachedImage,
    isRecording,
    audioBlob,
    setAudioBlob,
    fileInputRef,
    handleImageSelect,
    toggleRecording,
    blobToBase64,
    clearMedia,
  };
}
