/**
 * TTS Client — Dashboard Agent Text-to-Speech Service
 *
 * Generates voice audio for agent responses via /api/dashboard_agent/tts
 */

import { supabase } from '../../../../supabase';
import type { VoiceName } from '../../../../types/tts';

interface TTSResult {
  success: boolean;
  audioBase64?: string;
  mimeType?: string;
  error?: string;
}

/**
 * Generate voice audio from text.
 * Accepts an optional AbortSignal to cancel in-flight requests.
 */
export async function generateVoice(
  text: string,
  voice?: VoiceName,
  signal?: AbortSignal,
): Promise<TTSResult> {
  try {
    // Get auth token
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      return { success: false, error: 'Not authenticated' };
    }

    const response = await fetch('/api/dashboard_agent/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ text, voice }),
      signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return {
        success: false,
        error: errorData.error || `HTTP ${response.status}`,
      };
    }

    const data = await response.json();
    return data;

  } catch (err) {
    // Gracefully handle cancellation
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request cancelled' };
    }
    console.error('[TTSClient] Error:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}
