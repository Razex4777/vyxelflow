/**
 * Studio · WaveSpeed AI client
 * ─────────────────────────────────────────────────────────────────────────
 * Typed wrapper around https://api.wavespeed.ai/api/v3 for two models:
 *   - google/nano-banana-2/text-to-image      (no refs — pure prompt)
 *   - google/nano-banana-2/edit               (1-14 reference image URLs)
 *
 * Both endpoints share the same async lifecycle:
 *   1. POST /api/v3/google/nano-banana-2/{text-to-image|edit}
 *      → { code: 200, data: { id, status: 'created', urls: { get } } }
 *   2. Poll  GET  /api/v3/predictions/{id}/result
 *      until data.status === 'completed' | 'failed'
 *   3. data.outputs[] = signed image URLs (Cachecloud CDN, short TTL)
 *
 * Razex Xelite — single-purpose, no SDK, no MCP. Resolution defaults to
 * `1k` (cheapest tier per the user's request — keeps free credits going
 * a lot further). All 14 aspect ratios exposed so the AI director can
 * pick the right frame for posts / stories / ads.
 */

// ─── Types ────────────────────────────────────────────────────────────
export const WAVESPEED_ASPECT_RATIOS = [
    '1:1', '3:2', '2:3', '3:4', '4:3', '4:5', '5:4',
    '9:16', '16:9', '21:9', '1:4', '4:1', '1:8', '8:1',
] as const;
export type WaveSpeedAspectRatio = typeof WAVESPEED_ASPECT_RATIOS[number];

export const WAVESPEED_RESOLUTIONS = ['0.5k', '1k', '2k', '4k'] as const;
export type WaveSpeedResolution = typeof WAVESPEED_RESOLUTIONS[number];

export type WaveSpeedTaskStatus = 'created' | 'processing' | 'completed' | 'failed';

export interface WaveSpeedGenerateInput {
    /** Required. Free-form prompt. */
    prompt: string;
    /** Up to 14 publicly-accessible HTTPS image URLs. If provided, uses the /edit endpoint. */
    referenceImages?: string[];
    /** Default '1:1'. */
    aspectRatio?: WaveSpeedAspectRatio;
    /** Default '1k' (cheapest). */
    resolution?: WaveSpeedResolution;
    /** Output mime. Default 'png'. */
    outputFormat?: 'png' | 'jpeg';
    /** Enable Google web search grounding. Default false. Adds ~$0.014/image. */
    enableWebSearch?: boolean;
    /** Enable Google image search grounding. Default false. Adds ~$0.014/image. */
    enableImageSearch?: boolean;
}

export interface WaveSpeedSubmitResponse {
    code: number;
    message: string;
    data: {
        id: string;
        status: WaveSpeedTaskStatus;
        urls?: { get?: string };
    };
}

export interface WaveSpeedResultResponse {
    code: number;
    message: string;
    data: {
        id: string;
        model: string;
        status: WaveSpeedTaskStatus;
        outputs: string[];
        urls?: { get?: string };
        error?: string;
        timings?: { inference?: number };
    };
}

export interface WaveSpeedResult {
    taskId: string;
    status: WaveSpeedTaskStatus;
    /** Signed image URLs from Cachecloud CDN. Download promptly — they expire. */
    images: string[];
    /** Total wall-clock time including polling, in ms. */
    durationMs: number;
    /** Model-side inference time reported by WaveSpeed, in ms. */
    inferenceMs: number | null;
    /** How many poll cycles we performed. */
    pollCount: number;
    /** Last raw payload we saw — useful for debugging. */
    rawFinal: WaveSpeedResultResponse | null;
}

// ─── Constants ────────────────────────────────────────────────────────
const WAVESPEED_BASE = 'https://api.wavespeed.ai/api/v3';
const T2I_ENDPOINT = `${WAVESPEED_BASE}/google/nano-banana-2/text-to-image`;
const EDIT_ENDPOINT = `${WAVESPEED_BASE}/google/nano-banana-2/edit`;
const RESULT_URL = (id: string) => `${WAVESPEED_BASE}/predictions/${encodeURIComponent(id)}/result`;

const DEFAULT_TIMEOUT_MS = 120_000;        // overall ceiling — Nano Banana 2 takes ~30-50s at 1k
const DEFAULT_POLL_INTERVAL_MS = 1_500;
const DEFAULT_INITIAL_DELAY_MS = 1_000;
const REQUEST_TIMEOUT_MS = 25_000;         // per-call timeout

// ─── Helpers ──────────────────────────────────────────────────────────
function getApiKey(): string {
    const key = process.env.WAVESPEED_API_KEY;
    if (!key) throw new Error('WAVESPEED_API_KEY is not configured');
    return key;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } finally {
        clearTimeout(timeout);
    }
}

function authHeaders(): Record<string, string> {
    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getApiKey()}`,
        Accept: 'application/json',
    };
}

function sanitizeBody(input: WaveSpeedGenerateInput): Record<string, unknown> {
    const body: Record<string, unknown> = {
        prompt: input.prompt.slice(0, 3000),
        aspect_ratio: input.aspectRatio ?? '1:1',
        resolution: input.resolution ?? '1k',
        output_format: input.outputFormat ?? 'png',
        enable_sync_mode: false,
    };
    if (input.enableWebSearch) body.enable_web_search = true;
    if (input.enableImageSearch) body.enable_image_search = true;
    if (input.referenceImages?.length) {
        // /edit endpoint requires `images` (array of HTTPS URLs, max 14)
        body.images = input.referenceImages.slice(0, 14);
    }
    return body;
}

// ─── Public API ───────────────────────────────────────────────────────

/** Submit a Nano Banana 2 task and return the task_id. */
export async function submitNanoBanana2(input: WaveSpeedGenerateInput): Promise<WaveSpeedSubmitResponse> {
    if (!input.prompt || input.prompt.length < 2) {
        throw new Error('WaveSpeed: prompt must be at least 2 characters');
    }
    const useEdit = !!input.referenceImages?.length;
    const url = useEdit ? EDIT_ENDPOINT : T2I_ENDPOINT;
    const body = sanitizeBody(input);

    const res = await fetchWithTimeout(
        url,
        { method: 'POST', headers: authHeaders(), body: JSON.stringify(body) },
        REQUEST_TIMEOUT_MS,
    );

    const text = await res.text();
    if (!res.ok) {
        throw new Error(`WaveSpeed submit failed (${res.status}): ${text.slice(0, 400)}`);
    }
    let parsed: WaveSpeedSubmitResponse;
    try {
        parsed = JSON.parse(text) as WaveSpeedSubmitResponse;
    } catch {
        throw new Error(`WaveSpeed submit returned non-JSON body: ${text.slice(0, 200)}`);
    }
    if (parsed.code !== 200 || !parsed.data?.id) {
        throw new Error(`WaveSpeed submit error: ${parsed.message || text.slice(0, 200)}`);
    }
    return parsed;
}

/** Fetch the current state of a submitted task. */
export async function getNanoBanana2Result(taskId: string): Promise<WaveSpeedResultResponse> {
    const res = await fetchWithTimeout(
        RESULT_URL(taskId),
        { method: 'GET', headers: { Authorization: `Bearer ${getApiKey()}`, Accept: 'application/json' } },
        REQUEST_TIMEOUT_MS,
    );

    const text = await res.text();
    if (!res.ok) {
        throw new Error(`WaveSpeed get-result failed (${res.status}): ${text.slice(0, 400)}`);
    }
    try {
        return JSON.parse(text) as WaveSpeedResultResponse;
    } catch {
        throw new Error(`WaveSpeed get-result returned non-JSON body: ${text.slice(0, 200)}`);
    }
}

/**
 * One-shot orchestrator: submit → poll → return image URLs.
 * Throws on timeout or task FAILED.
 */
export async function generateAndWait(
    input: WaveSpeedGenerateInput,
    opts: {
        timeoutMs?: number;
        pollIntervalMs?: number;
        initialDelayMs?: number;
        onUpdate?: (status: WaveSpeedTaskStatus, pollCount: number) => void;
    } = {},
): Promise<WaveSpeedResult> {
    const start = Date.now();
    const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const pollIntervalMs = opts.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    const initialDelayMs = opts.initialDelayMs ?? DEFAULT_INITIAL_DELAY_MS;

    const submitted = await submitNanoBanana2(input);
    const taskId = submitted.data.id;
    opts.onUpdate?.(submitted.data.status, 0);

    if (initialDelayMs > 0) await new Promise((r) => setTimeout(r, initialDelayMs));

    let pollCount = 0;
    let last: WaveSpeedResultResponse | null = null;

    while (true) {
        if (Date.now() - start > timeoutMs) {
            throw new Error(`WaveSpeed timeout after ${Date.now() - start}ms (task_id=${taskId})`);
        }

        pollCount++;
        try {
            last = await getNanoBanana2Result(taskId);
        } catch {
            // transient error — keep polling unless we're past the timeout
            opts.onUpdate?.('processing', pollCount);
            await new Promise((r) => setTimeout(r, pollIntervalMs));
            continue;
        }

        opts.onUpdate?.(last.data.status, pollCount);

        if (last.data.status === 'completed') {
            return {
                taskId,
                status: 'completed',
                images: last.data.outputs ?? [],
                durationMs: Date.now() - start,
                inferenceMs: last.data.timings?.inference ?? null,
                pollCount,
                rawFinal: last,
            };
        }
        if (last.data.status === 'failed') {
            throw new Error(`WaveSpeed task FAILED: ${last.data.error || `(task_id=${taskId})`}`);
        }

        await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
}
