/**
 * NVIDIA NIM Client — background-task fallback
 * ─────────────────────────────────────────────────────────────────────────
 * Replaces the dead Groq layer (every GROQ_MODELS alias pointed at
 * `qwen/qwen3-32b`, which now 404s, so every Groq call failed and burned a
 * round-trip before falling back to Gemini).
 *
 * Role: FALLBACK, not primary. Gemini 3.5 Flash-Lite answers these tasks in
 * ~0.7s; NIM's value is its 40 RPM free tier vs Gemini's 15 RPM, so it covers
 * the rate-limit / outage case rather than the happy path.
 *
 * Calls the api-vyxelflow CF worker's INTERNAL service-to-service route with
 * the VYXELFLOW_INTERNAL_SECRET shared secret — the same proven pattern as
 * the TTS annotator's Kimi provider. No user API key involved.
 *
 * ⚠️ Model choice matters here. `stepfun-ai/step-3.7-flash` was measured at
 * ~13s on a one-line sentiment task because it is a REASONING model that
 * emits `reasoning_content` before the answer — and it returns EMPTY content
 * when max_tokens is too small for that reasoning to finish. Hence:
 *   • a non-reasoning default model, and
 *   • generous max_tokens on every call.
 */

const GATEWAY_URL = process.env.VYXELFLOW_GATEWAY_URL || 'https://api-vyxelflow.confirmily-mcp.workers.dev';

/**
 * Default model for background tasks.
 *
 * Measured 2026-07-21 against the live account key — NIM entitlements have
 * degraded and most curated models are unusable:
 *   moonshotai/kimi-k2.6 ............ 404 (no longer entitled)
 *   openai/gpt-oss-120b ............. timeout >30s
 *   z-ai/glm-5.2 .................... timeout >30s
 *   meta/llama-4-maverick ........... timeout >30s
 *   minimaxai/minimax-m3 ............ works, ~13.5s
 *   stepfun-ai/step-3.7-flash ....... works, but its reasoning phase is
 *                                     unbounded: 1.3s on a one-word task,
 *                                     25s-empty on JSON generation, >40s on
 *                                     sentiment.
 *
 * step-3.7-flash is the fastest when it behaves and is the model already used
 * by the dashboard agent, so it is the default — but nothing here is on a
 * latency-critical path: this whole module is a FALLBACK that only runs when
 * Gemini (~0.7s) is unavailable, and every caller treats failure as "skip".
 */
export const NVIDIA_BACKGROUND_MODEL = 'stepfun-ai/step-3.7-flash';

/** Slower but steadier alternative when step-3.7-flash misbehaves. */
export const NVIDIA_ALT_MODEL = 'minimaxai/minimax-m3';

/** Default ceiling. Must stay generous: a reasoning model that runs out of
 *  budget mid-thought returns an EMPTY string with finish_reason "stop". */
const DEFAULT_MAX_TOKENS = 2048;
/** Generous — these models reason before answering. Callers on a user-facing
 *  path should pass a shorter timeout rather than lowering this default.
 *
 *  Measured 2026-07-21 on real task prompts: step-3.7-flash took up to 23s on
 *  sentiment and minimax-m3 up to 25s on JSON generation. A 20s ceiling cut
 *  off completions that were about to succeed, so the fallback failed for a
 *  reason unrelated to the model's own reliability. */
const DEFAULT_TIMEOUT_MS = 30_000;

export interface NvidiaMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface NvidiaCompletionOptions {
    model?: string;
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
}

export interface NvidiaCompletionResult {
    success: boolean;
    text: string;
    error?: string;
}

/** Whether the NIM fallback is usable (internal shared secret present). */
export function isNvidiaAvailable(): boolean {
    return !!process.env.VYXELFLOW_INTERNAL_SECRET;
}

/**
 * Run a non-streaming chat completion through the VyxelFlow gateway.
 * Never throws — returns `success: false` so callers can fall through.
 */
export async function generateNvidiaCompletion(
    messages: NvidiaMessage[],
    options: NvidiaCompletionOptions = {},
): Promise<NvidiaCompletionResult> {
    const internalSecret = process.env.VYXELFLOW_INTERNAL_SECRET;
    if (!internalSecret) {
        return { success: false, text: '', error: 'VYXELFLOW_INTERNAL_SECRET not set' };
    }

    const {
        model = NVIDIA_BACKGROUND_MODEL,
        temperature = 0.3,
        maxTokens = DEFAULT_MAX_TOKENS,
        timeoutMs = DEFAULT_TIMEOUT_MS,
    } = options;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(`${GATEWAY_URL}/v1/internal/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${internalSecret}`,
            },
            body: JSON.stringify({
                model,
                messages,
                temperature,
                max_tokens: maxTokens,
                stream: false,
            }),
            signal: controller.signal,
        });

        if (!response.ok) {
            const errText = await response.text().catch(() => '');
            return { success: false, text: '', error: `${response.status}: ${errText.slice(0, 120)}` };
        }

        const data = await response.json() as {
            choices?: Array<{ message?: { content?: string | null } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim() || '';

        // A reasoning model that exhausts its budget mid-thought returns an
        // empty string with finish_reason "stop" — treat that as a failure so
        // the caller falls through instead of parsing "".
        if (!text) return { success: false, text: '', error: 'empty completion' };

        return { success: true, text };
    } catch (err) {
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        return {
            success: false,
            text: '',
            error: isTimeout ? `timeout after ${timeoutMs}ms` : (err instanceof Error ? err.message : 'unknown'),
        };
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Strip chain-of-thought wrappers some open models emit before the answer.
 * Kept from the Groq layer — `<think>` tags would otherwise break JSON.parse.
 */
export function stripThinkTags(text: string): string {
    return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}
