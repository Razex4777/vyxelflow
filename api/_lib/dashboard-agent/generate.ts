/**
 * api/dashboard_agent/generate.ts — Vercel Serverless Proxy for Dashboard Agent Gemini Calls
 *
 * Proxies Gemini generateContent requests so the API key stays server-side.
 * Supports both streaming (SSE) and non-streaming modes.
 *
 * POST /api/dashboard_agent/generate
 * Body: { mode: 'stream' | 'nonstream', systemInstruction, history, currentParts, tools?, model?, config? }
 *
 * - stream mode:  returns text/event-stream with SSE chunks
 * - nonstream mode: returns JSON { text, functionCalls }
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { getGeminiApiKey, markKeyRateLimited, maskKey, logKeyRotation } from '../gemini/key-rotator.js';
import { generateNvidiaCompletion, NVIDIA_BACKGROUND_MODEL } from '../nvidia/index.js';


const MAX_DURATION_MS = 300_000; // 5 minutes — matches Vercel maxDuration on the catch-all route
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
// Fallback model when primary is overloaded (503). Must support tools + streaming.
const FALLBACK_MODEL = 'gemini-3.5-flash';

// NOTE: VITE_* env vars are compile-time only (Vite replaces them at build).
// In Node.js serverless runtime, only SUPABASE_URL / NEXT_PUBLIC_* are available.
const supabaseUrl = [
    process.env.SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.VITE_SUPABASE_URL,
].find(v => v && v.startsWith('https://'));

// Service role key preferred, but anon key is sufficient for auth.getUser() JWT validation
const supabaseKey = [
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
].find(v => v && v.length > 20);

interface AgentGenerateBody {
    mode: 'stream' | 'nonstream';
    systemInstruction: string;
    history: Array<{ role: string; parts: unknown[] }>;
    currentParts: unknown[];
    tools?: Array<{ name: string; description: string; parameters?: unknown }>;
    model?: string;
    config?: {
        temperature?: number;
        maxOutputTokens?: number;
        topP?: number;
        topK?: number;
    };
    thinkingConfig?: {
        thinkingLevel?: string;
    };
}

export async function generateHandler(req: VercelRequest, res: VercelResponse) {
    const reqStartTime = Date.now();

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

    // Auth check — require Supabase JWT and validate it
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing authorization header' });
    }

    const token = authHeader.slice(7);

    // Validate JWT with Supabase — fail-closed: reject if auth config is missing
    if (!supabaseUrl || !supabaseKey) {
        console.error('[agent/generate] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
        return res.status(500).json({ error: 'Server authentication configuration is missing' });
    }

    let authenticatedUserId: string;
    // Create a single Supabase client — reused for both auth and token logging
    const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false },
    });
    try {
        const { data: { user }, error: authError } = await supabase.auth.getUser(token);
        if (authError || !user) {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }
        authenticatedUserId = user.id;
    } catch {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }

    // ── Token budget enforcement ──
    // Check billing-cycle-aware token limit BEFORE calling Gemini
    try {
        const { data: budget, error: budgetErr } = await supabase.rpc('check_token_budget', {
            p_user_id: authenticatedUserId,
        });

        if (!budgetErr && budget?.[0]?.is_exceeded) {
            const b = budget[0];
            return res.status(429).json({
                error: 'token_limit_exceeded',
                message: `You've reached your monthly token limit (${Number(b.used_tokens).toLocaleString()} / ${Number(b.monthly_limit).toLocaleString()} tokens). Your limit resets on ${b.billing_cycle_end}.`,
                used: b.used_tokens,
                limit: b.monthly_limit,
                resets_at: b.billing_cycle_end,
            });
        }
    } catch (budgetCheckErr) {
        // Non-blocking: if budget check fails, allow the request through
        console.warn('[agent/generate] Token budget check failed:', budgetCheckErr);
    }

    const apiKeyRaw = getGeminiApiKey();
    if (!apiKeyRaw) {
        console.error('[agent/generate] GEMINI_API_KEYS not set or exhausted');
        return res.status(500).json({ error: 'Server configuration error' });
    }

    try {
        const body = req.body as AgentGenerateBody | { mode: 'ping' };

        // Validate required fields
        if (!body || typeof body !== 'object') {
            return res.status(400).json({ error: 'Invalid request body' });
        }

        // Handle ping mode (for function warming)
        if ('mode' in body && body.mode === 'ping') {
            return res.status(200).json({
                status: 'warm',
                timestamp: new Date().toISOString(),
                message: 'Function is warm and ready'
            });
        }

        const { mode, systemInstruction, currentParts, tools, config } = body as AgentGenerateBody;
        const history = (body as AgentGenerateBody).history || [];

        // Validate mode
        if (mode !== 'stream' && mode !== 'nonstream') {
            return res.status(400).json({ error: 'Invalid mode: must be "stream" or "nonstream"' });
        }

        // Validate systemInstruction
        if (typeof systemInstruction !== 'string' || !systemInstruction.trim()) {
            return res.status(400).json({ error: 'systemInstruction is required and must be a non-empty string' });
        }

        // Validate currentParts
        if (!Array.isArray(currentParts) || currentParts.length === 0) {
            return res.status(400).json({ error: 'currentParts must be a non-empty array' });
        }

        const model = body.model || DEFAULT_MODEL;

        // Build Gemini request payload
        const contents = [
            ...history,
            { role: 'user', parts: currentParts },
        ];

        const generationConfig: Record<string, unknown> = {
            ...(config?.temperature !== undefined && { temperature: config.temperature }),
            maxOutputTokens: config?.maxOutputTokens ?? 8192,
            topP: config?.topP ?? 0.95,
            topK: config?.topK ?? 40,
            // Forward thinking config if provided — enables sequential reasoning
            ...(body.thinkingConfig && { thinkingConfig: body.thinkingConfig }),
        };

        const geminiPayload: Record<string, unknown> = {
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents,
            generationConfig,
        };

        // Add tools if provided — sanitize schemas before sending to Gemini.
        // Skip malformed entries (missing/non-string name) instead of crashing to a 500.
        const validTools = Array.isArray(tools)
            ? tools.filter((t): t is NonNullable<typeof t> =>
                !!t && typeof t === 'object' && typeof t.name === 'string' && t.name.trim().length > 0)
            : [];
        if (validTools.length > 0) {
            // Deduplicate tools by name (last-wins) — Gemini rejects duplicate function names
            const seenNames = new Map<string, typeof validTools[0]>();
            for (const t of validTools) {
                const safeName = t.name.replace(/-/g, '_');
                seenNames.set(safeName, t);
            }

            const deduped = Array.from(seenNames.entries()).map(([safeName, t]) => ({
                name: safeName,
                description: t.description || safeName,
                parameters: sanitizeSchemaForGemini(t.parameters || { type: 'object', properties: {} }),
            }));

            console.log(`[agent/generate] 🔧 Sending ${deduped.length} tools to Gemini: ${deduped.map(t => t.name).join(', ')}`);

            geminiPayload.tools = [{
                function_declarations: deduped,
            }];
            geminiPayload.tool_config = { function_calling_config: { mode: 'AUTO' } };
        }

        if (mode === 'stream') {
            return await handleStream(res, model, geminiPayload, authenticatedUserId, supabase, reqStartTime);
        } else {
            return await handleNonStream(res, model, geminiPayload, authenticatedUserId, supabase, reqStartTime);
        }
    } catch (err) {
        console.error('[agent/generate] Error:', err);
        return res.status(500).json({
            error: err instanceof Error ? err.message : 'Internal server error',
        });
    }
}

/**
 * Try streaming from a specific Gemini model with multi-key rotation.
 * Returns 'success' if stream completed, 'exhausted' if all keys failed,
 * or 'error' for non-retryable errors.
 *
 * CRITICAL: Once SSE headers are written, this function MUST NOT throw.
 * Throwing after headers causes FUNCTION_INVOCATION_FAILED on Vercel.
 *
 * @param preStreamKeepaliveRef  Shared keepalive interval used across phase
 *   fallbacks. Caller creates it; this function only replaces it when needed
 *   and clears it on success/error.
 */
async function tryModelStream(
    res: VercelResponse,
    modelName: string,
    payload: Record<string, unknown>,
    userId: string,
    supabase: any,
    reqStartTime: number,
    maxAttempts: number,
    phase: string,
    preStreamKeepaliveRef: { interval: ReturnType<typeof setInterval> | null },
): Promise<{ status: 'success' | 'exhausted' | 'error'; error?: Error }> {
    let lastError: Error | null = null;

    // If headers were already sent by a prior phase, we cannot fall back to
    // another model — the response is committed. Short-circuit with an
    // SSE-formatted error so the client knows what happened.
    if (res.headersSent) {
        console.warn(`[agent/generate] [${phase}] Headers already sent from prior phase; cannot attempt ${modelName}. Writing SSE error.`);
        try {
            res.write(`data: ${JSON.stringify({ error: { message: `Cannot fall back to ${modelName}: response already committed` } })}\n\n`);
        } catch { /* connection closed */ }
        // Clean up any lingering keepalive from prior phase
        if (preStreamKeepaliveRef.interval) {
            clearInterval(preStreamKeepaliveRef.interval);
            preStreamKeepaliveRef.interval = null;
        }
        return { status: 'error', error: new Error('Headers already sent, phase fallback impossible') };
    }

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const timeElapsed = Date.now() - reqStartTime;
        const remainingTime = MAX_DURATION_MS - timeElapsed;

        // Bail before Vercel kills the container
        if (remainingTime < 3000) {
            console.warn(`[agent/generate] [${phase}] Time exhausted (${timeElapsed}ms). Aborting.`);
            if (preStreamKeepaliveRef.interval) {
                clearInterval(preStreamKeepaliveRef.interval);
                preStreamKeepaliveRef.interval = null;
            }
            return { status: 'error', error: new Error('Execution time exhausted') };
        }

        const apiKey = getGeminiApiKey();
        if (!apiKey) {
            console.warn(`[agent/generate] [${phase}] No API keys available`);
            if (preStreamKeepaliveRef.interval) {
                clearInterval(preStreamKeepaliveRef.interval);
                preStreamKeepaliveRef.interval = null;
            }
            return { status: 'exhausted', error: lastError || new Error('No API keys available') };
        }

        const url = `${GEMINI_API_BASE}/${modelName}:streamGenerateContent?alt=sse&key=${apiKey}`;
        console.log(`[agent/generate] [${phase}] Attempt ${attempt + 1}/${maxAttempts} | model=${modelName} | key=${maskKey(apiKey)}`);

        const controller = new AbortController();
        const abortTimeoutMs = Math.min(290_000, remainingTime - 2000);
        const timeout = setTimeout(() => controller.abort(), abortTimeoutMs);

        // Send SSE headers + start keepalive only on the first attempt of the
        // first phase that actually reaches Gemini. This ensures headers are
        // sent exactly once — the res.headersSent guard above prevents any
        // subsequent phase from re-entering this block.
        if (attempt === 0 && !res.headersSent) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('X-Accel-Buffering', 'no');

            preStreamKeepaliveRef.interval = setInterval(() => {
                try { res.write(': keepalive\n\n'); } catch { /* connection closed */ }
            }, 10_000);
        }

        try {
            const geminiRes = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });

            if (preStreamKeepaliveRef.interval) {
                clearInterval(preStreamKeepaliveRef.interval);
                preStreamKeepaliveRef.interval = null;
            }
            clearTimeout(timeout);

            // ── Rate limited / overloaded → rotate key and retry ──
            if (geminiRes.status === 429 || geminiRes.status === 503) {
                const errText = await geminiRes.text();
                console.warn(`[agent/generate] [${phase}] Key ${maskKey(apiKey)} got ${geminiRes.status}, rotating...`);
                markKeyRateLimited(apiKey);
                logKeyRotation({
                    agent: 'dashboard',
                    model: modelName,
                    key: apiKey,
                    status: geminiRes.status === 429 ? '429' : '503',
                    message: `${phase}: Rate limited → rotating (${attempt + 1}/${maxAttempts}). Raw: ${(errText || '').substring(0, 120)}`,
                });
                lastError = new Error(`Gemini ${geminiRes.status} on ${modelName}`);
                continue; // Next key
            }

            // ── Non-retryable Gemini error (400, 401, etc.) ──
            if (!geminiRes.ok) {
                const errText = await geminiRes.text();
                console.error(`[agent/generate] [${phase}] Gemini ${geminiRes.status}: ${errText.slice(0, 500)}`);

                let detail = `Gemini API error: ${geminiRes.status}`;
                try {
                    const parsed = JSON.parse(errText);
                    const msg = parsed?.error?.message || parsed?.error?.status || '';
                    if (msg) detail = `Gemini ${geminiRes.status}: ${msg.slice(0, 200)}`;
                } catch { /* not JSON */ }

                // 400-level errors are schema/payload issues — retrying won't help
                if (geminiRes.status >= 400 && geminiRes.status < 500 && geminiRes.status !== 429) {
                    return { status: 'error', error: new Error(detail) };
                }
                lastError = new Error(detail);
                continue;
            }

            // ── Success: Stream the response ──
            const reader = geminiRes.body?.getReader();
            if (!reader) {
                lastError = new Error('No response body from Gemini');
                continue;
            }

            // SSE headers already set before fetch to prevent CF proxy timeout.
            // Keepalive continues at 15s intervals for the streaming phase.
            const decoder = new TextDecoder();
            let lastUsageMetadata: any = null;

            const keepaliveInterval = setInterval(() => {
                try { res.write(': keepalive\n\n'); } catch { /* connection closed */ }
            }, 15_000);

            try {
                let sseBuffer = '';
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const chunk = decoder.decode(value, { stream: true });
                    res.write(chunk);

                    // Parse SSE lines to capture usageMetadata
                    sseBuffer += chunk;
                    const lines = sseBuffer.split('\n');
                    sseBuffer = lines.pop() || '';
                    for (const line of lines) {
                        if (line.startsWith('data: ')) {
                            try {
                                const parsed = JSON.parse(line.slice(6));
                                if (parsed?.usageMetadata) lastUsageMetadata = parsed.usageMetadata;
                            } catch { /* partial JSON */ }
                        }
                    }
                }

                // Flush remaining buffer for final usageMetadata
                if (sseBuffer.trim()?.startsWith('data: ')) {
                    try {
                        const parsed = JSON.parse(sseBuffer.trim().slice(6));
                        if (parsed?.usageMetadata) lastUsageMetadata = parsed.usageMetadata;
                    } catch { /* partial */ }
                }
            } catch (streamErr) {
                // Stream error AFTER headers sent — write error as SSE event, don't throw
                console.error(`[agent/generate] [${phase}] Stream read error:`, streamErr);
                try {
                    res.write(`data: ${JSON.stringify({ error: { message: 'Stream interrupted' } })}\n\n`);
                } catch { /* connection already closed */ }
            } finally {
                clearInterval(keepaliveInterval);
                reader.releaseLock();
            }

            // Log token usage BEFORE ending response (Vercel kills after res.end())
            if (lastUsageMetadata && (lastUsageMetadata.totalTokenCount ?? 0) > 0) {
                try {
                    const { error: upsertErr } = await supabase.rpc('upsert_token_usage', {
                        p_user_id: userId,
                        p_source: 'dashboard_agent',
                        p_page_id: null,
                        p_input_tokens: lastUsageMetadata.promptTokenCount ?? 0,
                        p_output_tokens: lastUsageMetadata.candidatesTokenCount ?? 0,
                        p_total_tokens: lastUsageMetadata.totalTokenCount ?? 0,
                    });
                    if (upsertErr) console.warn('[agent/generate] Stream token log failed:', upsertErr.message);
                } catch (logErr) {
                    console.warn('[agent/generate] Stream token log exception:', logErr);
                }
            }

            res.end();
            return { status: 'success' };

        } catch (err) {
            if (preStreamKeepaliveRef.interval) {
                clearInterval(preStreamKeepaliveRef.interval);
                preStreamKeepaliveRef.interval = null;
            }
            clearTimeout(timeout);

            if ((err as Error).name === 'AbortError') {
                console.warn(`[agent/generate] [${phase}] Attempt ${attempt + 1} timed out, rotating...`);
                markKeyRateLimited(apiKey);
                logKeyRotation({
                    agent: 'dashboard',
                    model: modelName,
                    key: apiKey,
                    status: 'timeout',
                    message: `${phase}: Timed out → rotating (${attempt + 1}/${maxAttempts})`,
                });
                lastError = new Error('Gemini request timed out');
                continue;
            }

            lastError = err instanceof Error ? err : new Error(String(err));
            console.warn(`[agent/generate] [${phase}] Attempt ${attempt + 1} failed:`, lastError.message);
            continue;
        }
    }

    // All attempts for this model exhausted — clean up keepalive before
    // returning so the next phase (or error handler) doesn't inherit a leak.
    if (preStreamKeepaliveRef.interval) {
        clearInterval(preStreamKeepaliveRef.interval);
        preStreamKeepaliveRef.interval = null;
    }
    logKeyRotation({
        agent: 'dashboard',
        model: modelName,
        key: 'N/A',
        status: 'all_keys_exhausted',
        message: `${phase}: All ${maxAttempts} attempts exhausted for ${modelName}`,
    });
    return { status: 'exhausted', error: lastError || new Error(`All keys exhausted for ${modelName}`) };
}

/**
 * Streaming mode — Phase-based model fallback with multi-key rotation per phase.
 *
 * Phase 1: Primary model (e.g. gemini-3.5-flash-lite) — up to 5 key rotations
 * Phase 2: Fallback model (e.g. gemini-3.5-flash) — up to 3 key rotations
 * Phase 3: NVIDIA NIM (non-streaming, wrapped as SSE for client compatibility)
 */
async function handleStream(
    res: VercelResponse,
    model: string,
    payload: Record<string, unknown>,
    userId: string,
    supabase: any,
    reqStartTime: number
) {
    // Shared keepalive ref so tryModelStream can create/clear it and
    // subsequent phases inherit the correct state.
    const preStreamKeepaliveRef: { interval: ReturnType<typeof setInterval> | null } = { interval: null };

    // ── Phase 1: Primary model with multi-key rotation ──
    const phase1 = await tryModelStream(res, model, payload, userId, supabase, reqStartTime, 5, 'Phase1-Primary', preStreamKeepaliveRef);
    if (phase1.status === 'success') return;
    if (phase1.status === 'error' && phase1.error?.message?.includes('Execution time exhausted')) {
        // Headers may already be sent — write SSE error instead of JSON status
        if (res.headersSent) {
            try { res.write(`data: ${JSON.stringify({ error: { message: 'Request exceeded maximum Vercel execution time' } })}\n\n`); } catch { /* closed */ }
            res.end();
        } else {
            return res.status(504).json({ error: 'Request exceeded maximum Vercel execution time' });
        }
        return;
    }
    // Non-retryable errors (400-level) — forward directly
    if (phase1.status === 'error') {
        if (res.headersSent) {
            try { res.write(`data: ${JSON.stringify({ error: { message: phase1.error?.message || 'Gemini API error' } })}\n\n`); } catch { /* closed */ }
            res.end();
        } else {
            return res.status(500).json({ error: phase1.error?.message || 'Gemini API error' });
        }
        return;
    }

    // ── Phase 2: Fallback Gemini model with multi-key rotation ──
    if (model !== FALLBACK_MODEL) {
        console.warn(`[agent/generate] Phase 1 exhausted (${model}). Entering Phase 2 → ${FALLBACK_MODEL}...`);
        const phase2 = await tryModelStream(res, FALLBACK_MODEL, payload, userId, supabase, reqStartTime, 3, 'Phase2-Fallback', preStreamKeepaliveRef);
        if (phase2.status === 'success') return;
        if (phase2.status === 'error' && phase2.error?.message?.includes('Execution time exhausted')) {
            if (res.headersSent) {
                try { res.write(`data: ${JSON.stringify({ error: { message: 'Request exceeded maximum Vercel execution time' } })}\n\n`); } catch { /* closed */ }
                res.end();
            } else {
                return res.status(504).json({ error: 'Request exceeded maximum Vercel execution time' });
            }
            return;
        }
        // Other errors from Phase 2 with headers already sent — write SSE error
        if (phase2.status === 'error' && res.headersSent) {
            try { res.write(`data: ${JSON.stringify({ error: { message: phase2.error?.message || 'Gemini API error' } })}\n\n`); } catch { /* closed */ }
            res.end();
            return;
        }
    }

    // ── Phase 3: Groq fallback (non-streaming, wrapped as SSE) ──
    console.warn('[agent/generate] Phase 1+2 exhausted. Entering Phase 3 → Groq fallback...');

    try {
        const groqResult = await fallbackToGroq(payload, userId, supabase);

        if (!res.headersSent) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('Access-Control-Allow-Origin', '*');
        }

        res.write(`data: ${JSON.stringify({
            candidates: [{
                content: {
                    parts: [{ text: groqResult.text }],
                    role: 'model'
                },
                finishReason: 'STOP'
            }],
            usageMetadata: groqResult.tokenUsage
        })}\n\n`);

        res.end();
        return;
    } catch (groqErr) {
        console.error('[agent/generate] Phase 3 Groq fallback failed:', groqErr);
        if (res.headersSent) {
            try { res.write(`data: ${JSON.stringify({ error: { message: 'All AI providers exhausted. Please try again in a moment.' } })}\n\n`); } catch { /* closed */ }
            res.end();
        } else {
            return res.status(503).json({
                error: 'All AI providers exhausted. Please try again in a moment.',
            });
        }
    }
}

/**
 * Try a non-streaming request to a specific Gemini model with multi-key rotation.
 * Returns the result or null if all keys are exhausted.
 */
async function tryModelNonStream(
    modelName: string,
    payload: Record<string, unknown>,
    userId: string,
    supabase: any,
    reqStartTime: number,
    maxAttempts: number,
    phase: string,
): Promise<{
    status: 'success' | 'exhausted' | 'error';
    data?: { text: string; functionCalls: Array<{ name: string; args: Record<string, unknown> }>; tokenUsage?: any; model: string };
    error?: Error;
}> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const timeElapsed = Date.now() - reqStartTime;
        const remainingTime = MAX_DURATION_MS - timeElapsed;

        if (remainingTime < 3000) {
            console.warn(`[agent/generate] [${phase}] Time exhausted (${timeElapsed}ms). Aborting.`);
            return { status: 'error', error: new Error('Execution time exhausted') };
        }

        const apiKey = getGeminiApiKey();
        if (!apiKey) {
            return { status: 'exhausted', error: lastError || new Error('No API keys available') };
        }

        const url = `${GEMINI_API_BASE}/${modelName}:generateContent?key=${apiKey}`;
        console.log(`[agent/generate] [${phase}] Attempt ${attempt + 1}/${maxAttempts} | model=${modelName} | key=${maskKey(apiKey)}`);

        const controller = new AbortController();
        const abortTimeoutMs = Math.min(290_000, remainingTime - 2000);
        const timeout = setTimeout(() => controller.abort(), abortTimeoutMs);

        try {
            const geminiRes = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });

            clearTimeout(timeout);

            // Rate limited → rotate key and retry
            if (geminiRes.status === 429 || geminiRes.status === 503) {
                const errText = await geminiRes.text();
                console.warn(`[agent/generate] [${phase}] Key ${maskKey(apiKey)} got ${geminiRes.status}, rotating...`);
                markKeyRateLimited(apiKey);
                logKeyRotation({
                    agent: 'dashboard',
                    model: modelName,
                    key: apiKey,
                    status: geminiRes.status === 429 ? '429' : '503',
                    message: `${phase}: Rate limited → rotating (${attempt + 1}/${maxAttempts}). Raw: ${(errText || '').substring(0, 120)}`,
                });
                lastError = new Error(`Gemini ${geminiRes.status} on ${modelName}`);
                continue;
            }

            // Non-retryable error
            if (!geminiRes.ok) {
                const errText = await geminiRes.text();
                console.error(`[agent/generate] [${phase}] Gemini ${geminiRes.status}: ${errText.slice(0, 500)}`);

                let detail = `Gemini API error: ${geminiRes.status}`;
                try {
                    const parsed = JSON.parse(errText);
                    const msg = parsed?.error?.message || parsed?.error?.status || '';
                    if (msg) detail = `Gemini ${geminiRes.status}: ${msg.slice(0, 200)}`;
                } catch { /* not JSON */ }

                if (geminiRes.status >= 400 && geminiRes.status < 500 && geminiRes.status !== 429) {
                    return { status: 'error', error: new Error(detail) };
                }
                lastError = new Error(detail);
                continue;
            }

            // Success — parse response
            const data = await geminiRes.json();
            const usage = data.usageMetadata;
            let text = '';
            const functionCalls: Array<{ name: string; args: Record<string, unknown> }> = [];

            if (data.candidates) {
                for (const candidate of data.candidates) {
                    const parts = candidate.content?.parts;
                    if (!parts) continue;
                    for (const part of parts) {
                        if (part.text) text += part.text;
                        if (part.functionCall) {
                            functionCalls.push({
                                name: part.functionCall.name ?? '',
                                args: part.functionCall.args ?? {},
                            });
                        }
                    }
                }
            }

            const tokenUsage = usage ? {
                inputTokens: usage.promptTokenCount ?? 0,
                outputTokens: usage.candidatesTokenCount ?? 0,
                totalTokens: usage.totalTokenCount ?? 0,
                model: modelName,
            } : undefined;

            // Log token usage
            if (tokenUsage && tokenUsage.totalTokens > 0) {
                try {
                    const { error: upsertErr } = await supabase.rpc('upsert_token_usage', {
                        p_user_id: userId,
                        p_source: 'dashboard_agent',
                        p_page_id: null,
                        p_input_tokens: tokenUsage.inputTokens,
                        p_output_tokens: tokenUsage.outputTokens,
                        p_total_tokens: tokenUsage.totalTokens,
                    });
                    if (upsertErr) console.warn('[agent/generate] Token log failed:', upsertErr.message);
                } catch (logErr) {
                    console.warn('[agent/generate] Token log exception:', logErr);
                }
            }

            return { status: 'success', data: { text, functionCalls, tokenUsage, model: modelName } };

        } catch (err) {
            clearTimeout(timeout);
            if ((err as Error).name === 'AbortError') {
                console.warn(`[agent/generate] [${phase}] Attempt ${attempt + 1} timed out, rotating...`);
                markKeyRateLimited(apiKey);
                logKeyRotation({
                    agent: 'dashboard',
                    model: modelName,
                    key: apiKey,
                    status: 'timeout',
                    message: `${phase}: Timed out → rotating (${attempt + 1}/${maxAttempts})`,
                });
                lastError = new Error('Gemini request timed out');
                continue;
            }
            lastError = err instanceof Error ? err : new Error(String(err));
            console.warn(`[agent/generate] [${phase}] Attempt ${attempt + 1} failed:`, lastError.message);
            continue;
        }
    }

    logKeyRotation({
        agent: 'dashboard',
        model: modelName,
        key: 'N/A',
        status: 'all_keys_exhausted',
        message: `${phase}: All ${maxAttempts} attempts exhausted for ${modelName}`,
    });
    return { status: 'exhausted', error: lastError || new Error(`All keys exhausted for ${modelName}`) };
}

/**
 * Non-streaming mode — Phase-based model fallback with multi-key rotation.
 *
 * Phase 1: Primary model — up to 5 key rotations
 * Phase 2: Fallback model — up to 3 key rotations
 * Phase 3: Groq fallback
 */
async function handleNonStream(
    res: VercelResponse,
    model: string,
    payload: Record<string, unknown>,
    userId: string,
    supabase: any,
    reqStartTime: number
) {
    // ── Phase 1: Primary model ──
    const phase1 = await tryModelNonStream(model, payload, userId, supabase, reqStartTime, 5, 'Phase1-Primary');
    if (phase1.status === 'success' && phase1.data) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.status(200).json(phase1.data);
    }
    if (phase1.status === 'error' && phase1.error?.message?.includes('Execution time exhausted')) {
        return res.status(504).json({ error: 'Request exceeded maximum Vercel execution time' });
    }
    if (phase1.status === 'error') {
        return res.status(500).json({ error: phase1.error?.message || 'Gemini API error' });
    }

    // ── Phase 2: Fallback Gemini model ──
    if (model !== FALLBACK_MODEL) {
        console.warn(`[agent/generate] Phase 1 exhausted (${model}, NonStream). Entering Phase 2 → ${FALLBACK_MODEL}...`);
        const phase2 = await tryModelNonStream(FALLBACK_MODEL, payload, userId, supabase, reqStartTime, 3, 'Phase2-Fallback');
        if (phase2.status === 'success' && phase2.data) {
            res.setHeader('Access-Control-Allow-Origin', '*');
            return res.status(200).json({ ...phase2.data, fallback: 'gemini-fallback' });
        }
        if (phase2.status === 'error' && phase2.error?.message?.includes('Execution time exhausted')) {
            return res.status(504).json({ error: 'Request exceeded maximum Vercel execution time' });
        }
    }

    // ── Phase 3: Groq fallback ──
    console.warn('[agent/generate] Phase 1+2 exhausted (NonStream). Entering Phase 3 → Groq fallback...');

    try {
        const groqResult = await fallbackToGroq(payload, userId, supabase);
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.status(200).json({
            text: groqResult.text,
            functionCalls: [],
            tokenUsage: groqResult.tokenUsage,
            fallback: 'groq',
        });
    } catch (groqErr) {
        console.error('[agent/generate] Phase 3 Groq fallback failed (NonStream):', groqErr);
        return res.status(503).json({
            error: 'All AI providers exhausted. Please try again in a moment.',
        });
    }
}

// ═══════════════════════════════════════════════════════════════
// SCHEMA SANITIZER — strips fields Gemini rejects
// ═══════════════════════════════════════════════════════════════

const GEMINI_ALLOWED_SCHEMA_KEYS = new Set([
    'type', 'description', 'properties', 'items', 'required',
    'enum', 'format', 'nullable', 'anyOf', 'oneOf',
]);

/**
 * Groq Fallback for Dashboard Agent
 * Called when all Gemini keys are exhausted or rate-limited
 * Returns simplified response (no tools, no streaming)
 */
async function fallbackToGroq(
    payload: Record<string, unknown>,
    userId: string,
    supabase: any
): Promise<{ text: string; tokenUsage?: any }> {
    if (!process.env.VYXELFLOW_INTERNAL_SECRET) {
        throw new Error('VYXELFLOW_INTERNAL_SECRET not configured — NVIDIA NIM fallback unavailable');
    }

    console.log('[agent/generate] 🚀 Falling back to NVIDIA NIM...');

    // Extract system instruction and messages from payload
    const systemInstruction = (payload.system_instruction as any)?.parts?.[0]?.text || '';
    const contents = (payload.contents as any[]) || [];

    // Convert to Groq format
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'system', content: systemInstruction }
    ];

    for (const content of contents) {
        const role = content.role === 'model' ? 'assistant' : content.role;
        const text = content.parts?.map((p: any) => p.text).filter(Boolean).join('\n') || '';
        if (text) {
            messages.push({ role, content: text });
        }
    }

    // Call NVIDIA NIM via the VyxelFlow gateway (replaced the retired Groq path)
    const result = await generateNvidiaCompletion(messages, {
        model: NVIDIA_BACKGROUND_MODEL,
        temperature: (payload.generationConfig as any)?.temperature ?? 0.7,
        maxTokens: 4096,
        timeoutMs: 25_000,
    });

    if (!result.success || !result.text) {
        throw new Error(`NVIDIA NIM generation failed: ${result.error ?? 'no text'}`);
    }

    console.log(`[agent/generate] ✅ NVIDIA NIM responded (${result.text.length} chars)`);
    // NB: token usage is not logged on this path — the gateway's internal route
    // does not return a usage block. Previously logged as 'dashboard_agent_groq'.

    return {
        text: result.text,
        // The gateway's internal route returns no usage block, so callers see
        // undefined here and skip token accounting for this fallback path.
        tokenUsage: undefined
    };
}

/**
 * Deep-sanitize a JSON Schema for Gemini compatibility.
 * Strips additionalProperties, $schema, default, examples, $ref, etc.
 */
function sanitizeSchemaForGemini(schema: unknown): Record<string, unknown> {
    if (!schema || typeof schema !== 'object') {
        return { type: 'object', properties: {} };
    }

    if (Array.isArray(schema)) {
        return schema.map(item =>
            typeof item === 'object' && item !== null
                ? sanitizeSchemaForGemini(item)
                : item
        ) as unknown as Record<string, unknown>;
    }

    const input = schema as Record<string, unknown>;
    const clean: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(input)) {
        if (!GEMINI_ALLOWED_SCHEMA_KEYS.has(key)) continue;

        if (key === 'properties' && typeof value === 'object' && value !== null) {
            const cleanProps: Record<string, unknown> = {};
            for (const [propName, propVal] of Object.entries(value as Record<string, unknown>)) {
                if (typeof propVal === 'object' && propVal !== null) {
                    const sanitized = sanitizeSchemaForGemini(propVal);
                    // Ensure every property has a type
                    if (!sanitized.type) {
                        sanitized.type = sanitized.enum ? 'string' : 'string';
                    }
                    cleanProps[propName] = sanitized;
                }
            }
            clean[key] = cleanProps;
        } else if (key === 'items' && typeof value === 'object' && value !== null) {
            const sanitizedItems = sanitizeSchemaForGemini(value);
            // Ensure items has a type
            if (!sanitizedItems.type) sanitizedItems.type = 'string';
            clean[key] = sanitizedItems;
        } else if ((key === 'anyOf' || key === 'oneOf') && Array.isArray(value)) {
            clean[key] = value.map(v =>
                typeof v === 'object' && v !== null ? sanitizeSchemaForGemini(v) : v
            );
        } else if (key === 'required') {
            // Gemini rejects empty required arrays
            if (Array.isArray(value) && value.length > 0) {
                clean[key] = value;
            }
            // Skip empty required arrays entirely
        } else if (key === 'enum') {
            // Gemini needs enum values to be strings, not mixed types —
            // normalize numbers/booleans to their string form
            if (Array.isArray(value) && value.length > 0) {
                clean[key] = value.map(v => (typeof v === 'string' ? v : String(v)));
            }
        } else if (key === 'type') {
            if (Array.isArray(value)) {
                // Gemini API ONLY supports string for 'type'
                // If it's an array e.g., ["string", "null"], take the first non-null type
                const nonNullType = value.find(v => v !== 'null');
                clean[key] = nonNullType || 'string';
            } else {
                clean[key] = value;
            }
        } else {
            clean[key] = value;
        }
    }

    // If required references properties that don't exist, filter them
    if (Array.isArray(clean.required) && clean.properties && typeof clean.properties === 'object') {
        const validProps = new Set(Object.keys(clean.properties as Record<string, unknown>));
        clean.required = (clean.required as string[]).filter(r => validProps.has(r));
        if ((clean.required as string[]).length === 0) {
            delete clean.required;
        }
    }

    if (!clean.type) clean.type = 'object';
    if (!clean.properties && clean.type === 'object') clean.properties = {};

    // CRITICAL: Gemini requires 'items' when type is 'array'
    if (clean.type === 'array' && !clean.items) {
        clean.items = { type: 'string' };
    }

    return clean;
}
