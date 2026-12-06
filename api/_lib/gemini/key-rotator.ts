// api/_lib/gemini/key-rotator.ts

// Initialize globals for Vercel Serverless persistence
const globalAny: any = global;
if (!globalAny.rateLimitedKeys) {
    globalAny.rateLimitedKeys = new Map<string, number>();
}
if (globalAny.roundRobinIndex === undefined) {
    globalAny.roundRobinIndex = 0; // The magic counter for round-robin
}

const rateLimitedKeys: Map<string, number> = globalAny.rateLimitedKeys;

/**
 * Fisher-Yates shuffle algorithm (kept for backward compatibility elsewhere)
 */
export function shuffleArray<T>(array: T[]): T[] {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export function markKeyRateLimited(apiKey: string) {
    rateLimitedKeys.set(apiKey, Date.now() + 60000); // 60s cooldown
}

export function maskKey(apiKey: string): string {
    if (!apiKey || apiKey.length < 15) return apiKey;
    return apiKey.substring(0, 6) + '...' + apiKey.substring(apiKey.length - 3);
}

/**
 * ROUND-ROBIN KEY SELECTOR
 * Rotates to the next key automatically on every single request.
 * If 7 keys, req 1=key1, req 2=key2 ... req 7=key7, req 8=key1
 */
export function getGeminiApiKey(): string | undefined {
    const rawApiKeysStr = process.env.GEMINI_API_KEYS;

    // Fallback if multiple keys aren't configured
    if (!rawApiKeysStr) {
        return process.env.GEMINI_API_KEY;
    }

    const allKeys = rawApiKeysStr.split(',').map(k => k.trim()).filter(Boolean);
    if (allKeys.length === 0) {
        return process.env.GEMINI_API_KEY;
    }

    // Filter out keys that are currently in their 60s 429 timeout penalty box
    const activeKeys = allKeys.filter(key => {
        const timeout = rateLimitedKeys.get(key);
        return !timeout || Date.now() > timeout;
    });

    // If all keys are rate limited, fallback to trying all keys anyway to not drop requests
    const keysToUse = activeKeys.length > 0 ? activeKeys : allKeys;

    // The Round-Robin magic 🪄
    const nextIndex = globalAny.roundRobinIndex % keysToUse.length;
    globalAny.roundRobinIndex++; // Increment globally for the next request

    return keysToUse[nextIndex];
}

// ============================================
// KEY ROTATION LOGGING (Supabase)
// ============================================

interface RotationLogEntry {
    agent: 'messenger' | 'dashboard';
    model: string;
    key: string;
    status: 'ok' | '429' | '503' | 'error' | 'rotated' | 'groq_fallback' | 'all_keys_exhausted' | 'timeout';
    message: string;
    latencyMs?: number;
}

/**
 * Fire-and-forget log entry to key_rotation_logs table.
 * Non-blocking — never throws, never awaited in hot path.
 */
export function logKeyRotation(entry: RotationLogEntry): void {
    const timestamp = new Date().toISOString();
    const masked = maskKey(entry.key);

    // Build a single-line .log format:
    // [2026-03-05T19:30:00Z] [messenger] gemini-3.5-flash | AIzaSy...OYo | ✅ ok | 580ms | "Success"
    const statusEmoji = {
        ok: '✅',
        '429': '🔴',
        '503': '🟡',
        error: '❌',
        rotated: '🔄',
        groq_fallback: '🟠',
        all_keys_exhausted: '💀',
        timeout: '⏱️',
    }[entry.status] || '❓';

    const latencyPart = entry.latencyMs != null ? ` | ${entry.latencyMs}ms` : '';
    const logLine = `[${timestamp}] [${entry.agent}] ${entry.model} | ${masked} | ${statusEmoji} ${entry.status}${latencyPart} | ${entry.message}`;

    // Console log for Vercel function logs
    console.log(`[KeyRotation] ${logLine}`);

    // Fire-and-forget to Supabase
    // Check ALL known Supabase URL env var names (server-side first)
    const supabaseUrl = process.env.SUPABASE_URL
        || process.env.NEXT_PUBLIC_SUPABASE_URL
        || process.env.VITE_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) return;

    fetch(`${supabaseUrl}/rest/v1/key_rotation_logs`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'apikey': serviceKey,
            'Authorization': `Bearer ${serviceKey}`,
            'Prefer': 'return=minimal',
        },
        body: JSON.stringify({
            agent: entry.agent,
            log_entry: logLine,
        }),
    }).catch(() => {
        // Silently ignore — logging should never break the main flow
    });
}
