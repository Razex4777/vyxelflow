/**
 * api/dashboard_agent/live-token.ts — Ephemeral Token Generator for Gemini Live API
 *
 * Creates short-lived authentication tokens so the browser can connect
 * directly to Gemini's Live API WebSocket without exposing the API key.
 *
 * POST /api/dashboard_agent/live-token
 * Headers: Authorization: Bearer <supabase_jwt>
 * Returns: { token: string, expiresAt: string, model: string }
 *
 * Security:
 * - Validates Supabase JWT before issuing token
 * - Token valid for 1min start window + 30min session
 * - Token locked to specific model and config
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';
import { getGeminiApiKey } from '../gemini/key-rotator.js';

// The native audio model for Live API — configurable via env
const LIVE_MODEL = process.env.LIVE_MODEL || 'gemini-2.5-flash-native-audio-preview-12-2025';
const GENAI_API_VERSION = process.env.GENAI_API_VERSION || 'v1alpha';

// ── Preview value monitoring ──
const isPreviewModel = LIVE_MODEL.includes('preview');
const isPreviewApiVersion = GENAI_API_VERSION.includes('alpha') || GENAI_API_VERSION.includes('beta');
if (isPreviewModel || isPreviewApiVersion) {
    console.warn(
        `[live-token] ⚠️ PREVIEW CONFIG DETECTED —`,
        `model=${isPreviewModel ? '⚠️' : '✅'} "${LIVE_MODEL}"`,
        `apiVersion=${isPreviewApiVersion ? '⚠️' : '✅'} "${GENAI_API_VERSION}"`,
        `— Monitor for breaking changes and migrate to stable versions when available.`
    );
}

// Supabase config (same pattern as generate.ts)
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

export async function liveTokenHandler(req: VercelRequest, res: VercelResponse) {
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

    // ── Auth: Validate Supabase JWT ──
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing authorization header' });
    }

    if (!supabaseUrl || !supabaseKey) {
        console.error('[live-token] Missing Supabase config');
        return res.status(500).json({ error: 'Server authentication configuration is missing' });
    }

    const token = authHeader.slice(7);
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });

    try {
        const { data: { user }, error: authError } = await supabase.auth.getUser(token);
        if (authError || !user) {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }
    } catch {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }

    // ── Get a Gemini API key for token generation ──
    const geminiApiKey = getGeminiApiKey();
    if (!geminiApiKey) {
        console.error('[live-token] No Gemini API key available');
        return res.status(500).json({ error: 'Server configuration error — no API key' });
    }

    try {
        // Parse optional config from request body
        const body = req.body || {};
        const voiceName = body.voiceName || 'Kore';
        const systemInstruction = body.systemInstruction || '';

        // Create the GoogleGenAI client with the API key
        const ai = new GoogleGenAI({ apiKey: geminiApiKey, httpOptions: { apiVersion: GENAI_API_VERSION } });

        // Ephemeral token expiry: 30min from now
        const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();

        // Build the liveConnectConstraints for the token
        const liveConfig: Record<string, unknown> = {
            responseModalities: ['AUDIO'],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: { voiceName },
                },
            },
        };

        // Only add system instruction if provided (must use parts format)
        if (systemInstruction) {
            liveConfig.systemInstruction = {
                parts: [{ text: systemInstruction }],
            };
        }

        // Create ephemeral token
        const ephemeralToken = await ai.authTokens.create({
            config: {
                uses: 1,
                expireTime,
                liveConnectConstraints: {
                    model: LIVE_MODEL,
                    config: liveConfig,
                },
            },
        });

        console.log(`[live-token] ✅ Ephemeral token created, expires: ${expireTime}`);

        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.status(200).json({
            token: ephemeralToken.name,
            expiresAt: expireTime,
            model: LIVE_MODEL,
            voiceName,
        });
    } catch (err) {
        console.error('[live-token] Error creating ephemeral token:', err);
        return res.status(500).json({
            error: err instanceof Error ? err.message : 'Failed to create ephemeral token',
        });
    }
}
