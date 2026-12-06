/**
 * api/dashboard_agent/tts.ts — Dashboard Agent TTS Endpoint
 *
 * Generates voice audio for dashboard agent responses using Gemini TTS.
 * Requires Supabase JWT authentication.
 *
 * POST /api/dashboard_agent/tts
 * Body: { text: string, voice?: string }
 * Headers: Authorization: Bearer <supabase-jwt>
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { generateTTS } from '../gemini/tts/index.js';
import type { VoiceName } from '../gemini/tts/voices.js';

const supabaseUrl = [
  process.env.SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.VITE_SUPABASE_URL,
].find(v => v && v.startsWith('https://'));

const supabaseKey = [
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  process.env.VITE_SUPABASE_ANON_KEY,
].find(v => v && v.length > 20);

interface TTSRequestBody {
  text: string;
  voice?: VoiceName;
}

export async function ttsHandler(req: VercelRequest, res: VercelResponse) {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Auth check
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization header' });
  }

  const token = authHeader.slice(7);

  if (!supabaseUrl || !supabaseKey) {
    console.error('[dashboard_agent/tts] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    return res.status(500).json({ error: 'Server authentication configuration is missing' });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  try {
    const body = req.body as TTSRequestBody;

    if (!body.text || typeof body.text !== 'string' || !body.text.trim()) {
      return res.status(400).json({ error: 'text is required and must be a non-empty string' });
    }

    console.log(`[dashboard_agent/tts] Generating audio for ${body.text.length} chars`);

    // Generate TTS using Gemini
    const result = await generateTTS({
      text: body.text,
      language: 'en_US', // Dashboard agent always uses English
      style: 'professional', // Professional style for business owner
      voiceOverride: body.voice,
    });

    if (!result.success || !result.audioBase64) {
      console.error('[dashboard_agent/tts] Generation failed:', result.error);
      return res.status(500).json({ error: result.error || 'TTS generation failed' });
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json({
      success: true,
      audioBase64: result.audioBase64,
      mimeType: result.mimeType || 'audio/wav',
    });

  } catch (err) {
    console.error('[dashboard_agent/tts] Error:', err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
}
