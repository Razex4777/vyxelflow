/**
 * useVoiceGeneration — Hook for generating voice audio from text
 *
 * Handles TTS generation for assistant messages when voice mode is enabled.
 */

import { useState, useCallback, useRef } from 'react';
import { generateVoice } from '../services/tts-client';

interface VoiceGenerationState {
  isGenerating: boolean;
  error: string | null;
}

export function useVoiceGeneration() {
  const [state, setState] = useState<VoiceGenerationState>({
    isGenerating: false,
    error: null,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Generate voice audio from text
   * Returns audio data or null if generation fails
   */
  const generate = useCallback(async (text: string): Promise<{ audioBase64: string; mimeType: string } | null> => {
    console.log('[useVoiceGeneration] 🎤 Starting voice generation for text:', text.substring(0, 100));

    // Cancel any in-progress generation
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();

    setState({ isGenerating: true, error: null });

    try {
      const result = await generateVoice(text, undefined, abortControllerRef.current.signal);

      console.log('[useVoiceGeneration] API response:', result);

      if (!result.success || !result.audioBase64) {
        console.error('[useVoiceGeneration] ❌ Generation failed:', result.error);
        setState({ isGenerating: false, error: result.error || 'Voice generation failed' });
        return null;
      }

      console.log('[useVoiceGeneration] ✅ Voice generated successfully');
      setState({ isGenerating: false, error: null });
      return {
        audioBase64: result.audioBase64,
        mimeType: result.mimeType || 'audio/wav',
      };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      console.error('[useVoiceGeneration] ❌ Exception:', errorMsg);
      setState({ isGenerating: false, error: errorMsg });
      return null;
    }
  }, []);

  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setState({ isGenerating: false, error: null });
  }, []);

  return {
    ...state,
    generate,
    cancel,
  };
}
