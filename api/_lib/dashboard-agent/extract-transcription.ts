/**
 * extract-transcription.ts — API endpoint for extracting transcriptions from thinking text
 * 
 * Uses NVIDIA NIM to parse Live API thinking text into clean user/assistant messages.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { extractTranscriptionFromThinking } from '../nvidia/transcription-extractor.js';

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

export async function extractTranscriptionHandler(req: VercelRequest, res: VercelResponse) {
    // Only allow POST
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    // Auth check — same Supabase JWT guard as the other dashboard-agent handlers
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing authorization header' });
    }

    if (!supabaseUrl || !supabaseKey) {
        console.error('[extract-transcription] Missing Supabase config');
        return res.status(500).json({ error: 'Server authentication configuration is missing' });
    }

    const token = authHeader.slice(7);
    try {
        const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
        const { data: { user }, error: authError } = await supabase.auth.getUser(token);
        if (authError || !user) {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }
    } catch (err) {
        // Only auth rejection (authError / missing user) returns 401 above.
        // Unexpected exceptions (network, Supabase outage) should surface as 500,
        // not masquerade as an invalid token.
        console.error('[extract-transcription] Unexpected error during auth:', err);
        return res.status(500).json({ error: 'Server error during authentication' });
    }

    try {
        const { thinkingText } = req.body;

        if (!thinkingText || typeof thinkingText !== 'string') {
            return res.status(400).json({ error: 'Missing or invalid thinkingText' });
        }

        // Extract transcriptions via NVIDIA NIM
        const result = await extractTranscriptionFromThinking(thinkingText);

        return res.status(200).json(result);
    } catch (error) {
        console.error('[extract-transcription] Error:', error);
        return res.status(500).json({ 
            error: 'Failed to extract transcription',
            userMessage: null,
            assistantMessage: null,
        });
    }
}
