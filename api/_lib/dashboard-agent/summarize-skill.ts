import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { getGeminiApiKey, markKeyRateLimited, maskKey, logKeyRotation } from '../gemini/key-rotator.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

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

// Helper for single request attempt
async function attemptGeminiSummary(apiKey: string, requestBody: any): Promise<any> {
    const response = await fetch(`${GEMINI_API_BASE}/${DEFAULT_MODEL}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        let errText = '';
        try { errText = await response.text(); } catch { /* ignore */ }
        throw new Error(`Gemini API Error: ${response.status} - ${errText}`);
    }

    const data = await response.json();
    return data;
}

export async function summarizeSkillHandler(req: VercelRequest, res: VercelResponse) {
    if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        return res.status(204).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing authorization header' });
    }

    if (!supabaseUrl || !supabaseKey) {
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

    try {
        const { name, description, files } = req.body;

        if (!files || typeof files !== 'object') {
            return res.status(400).json({ error: 'Invalid files payload' });
        }

        // Bounds: cap file count and per-file size so oversized payloads can't
        // inflate the Gemini prompt (cost + timeout risk). Content is truncated,
        // not rejected — a summary from partial content is still useful.
        const MAX_FILES = 20;
        const MAX_CHARS_PER_FILE = 30_000;
        const fileEntries = Object.entries(files);
        if (fileEntries.length > MAX_FILES) {
            return res.status(400).json({ error: `Too many files: max ${MAX_FILES} allowed` });
        }

        const filesData = fileEntries
            .map(([filename, content]) => {
                const text = typeof content === 'string' ? content : String(content ?? '');
                const bounded = text.length > MAX_CHARS_PER_FILE
                    ? text.slice(0, MAX_CHARS_PER_FILE) + '\n…[truncated]'
                    : text;
                return `--- FILE: ${filename} ---\n${bounded}\n`;
            })
            .join('\n');

        const systemInstruction = `You are an expert AI system architect analyzing an AI Custom Skill.
Provide a JSON response with the following fields:
1. "name": A short 3-5 word suggested name for the skill.
2. "description": A brief 1-2 sentence description (max 200 chars).
3. "category": A concise 1-2 word category like "Automation", "Support", "Finance", "DevOps", "Analysis", etc.
4. "summary": A well-structured Markdown summary under 400 words explaining use-case, what it does, and integrations/instructions.`;

        const requestBody = {
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents: [
                {
                    role: 'user',
                    parts: [{ text: `Skill Name: ${name}\nDescription: ${description}\n\n${filesData}` }]
                }
            ],
            generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 2048,
                response_mime_type: "application/json"
            }
        };

        const maxRetries = 5;
        let lastError: Error | null = null;
        let generatedJson: any = null;

        for (let attempt = 0; attempt < maxRetries; attempt++) {
            const apiKey = getGeminiApiKey();
            if (!apiKey) {
                console.warn('[summarize-skill] No Gemini API keys remaining.');
                break;
            }

            try {
                console.log(`[summarize-skill] Attempt ${attempt + 1}/${maxRetries} with key ${maskKey(apiKey)}`);
                const data = await attemptGeminiSummary(apiKey, requestBody);
                const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

                if (text) {
                    generatedJson = JSON.parse(text);
                    break;
                } else {
                    throw new Error('Empty response or missing text part in candidates');
                }
            } catch (err: any) {
                lastError = err;
                console.warn(`[summarize-skill] Attempt ${attempt + 1} failed:`, err.message);

                const errMsg = err.message.toLowerCase();
                const isRateLimit = errMsg.includes('429') || errMsg.includes('too many') || errMsg.includes('quota');
                const isServerError = errMsg.includes('503') || errMsg.includes('500');

                if (isRateLimit || isServerError) {
                    markKeyRateLimited(apiKey);
                    logKeyRotation({
                        agent: 'dashboard',
                        model: DEFAULT_MODEL,
                        key: apiKey,
                        status: isRateLimit ? '429' : '503',
                        message: `Summarize: Rotating key due to ${isRateLimit ? 'rate limit' : 'server error'} (attempt ${attempt + 1}/${maxRetries})`,
                    });
                }
            }
        }

        if (generatedJson) {
            return res.status(200).json(generatedJson);
        }

        return res.status(500).json({
            error: 'Failed to generate summary after all retries',
            details: lastError?.message || 'AI services temporarily unavailable'
        });

    } catch (err) {
        console.error('[summarize-skill] Error:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
