/**
 * PoW Pre-Warm Pool — Background Solver
 * =========================================
 * Solves DeepSeek PoW challenges BEFORE the user sends a message.
 *
 * Architecture (zero-latency for multi-subagent):
 *   1. warmPowPool(count) is called before spawning N subagents
 *   2. Each entry calls /pow/prepare → /pow/solve (CF Worker WASM, ~5ms)
 *   3. Each subagent's generateStream() → consumeCachedPow() pops from pool instantly
 *   4. After consumption, auto-refills the pool for the next message
 *
 * IMPORTANT: Browser pure-JS SHA3 CANNOT solve difficulty=144000.
 * DeepSeek's DeepSeekHashV1 requires the proprietary WASM binary.
 * We offload solving to the CF Worker via /pow/solve endpoint.
 *
 * Benefits:
 *   - Zero wait time at send (PoW already solved)
 *   - Zero CF Worker CPU at completion time (PoW pre-solved)
 *   - Scales to N concurrent subagents (pool pre-fills N entries)
 *   - No Web Worker needed (all I/O based)
 */

// ─── Types ─────────────────────────────────────────────────────────

export interface PowChallenge {
  algorithm: string;
  challenge: string;
  salt: string;
  difficulty: number;
  expire_at: number;
  signature: string;
  target_path?: string;
}

interface CachedPow {
  sessionId: string;
  powResponse: string;
  /** Timestamp when this PoW was solved (for expiry checks) */
  solvedAt: number;
  /** Challenge expiry from DeepSeek */
  expiresAt: number;
}

// ─── Pool State ────────────────────────────────────────────────────

/** Pool of pre-solved PoW entries (FIFO queue) */
const powPool: CachedPow[] = [];

/** Maximum pool size — never pre-warm more than this */
const MAX_POOL_SIZE = 10;

/** In-flight warm count (prevents over-warming) */
let activeWarmCount = 0;

/** How many ms before expiry to consider cache stale */
const EXPIRY_BUFFER_MS = 30_000;

/** Stagger delay between consecutive /pow/prepare calls */
const PREPARE_STAGGER_MS = 1_200;

// ─── Pool Validation ───────────────────────────────────────────────

/** Check if a cached PoW entry is still valid (not expired) */
function isEntryValid(entry: CachedPow): boolean {
  const now = Date.now();
  return now < (entry.expiresAt * 1000) - EXPIRY_BUFFER_MS;
}

/** Prune expired entries from the pool */
function prunePool(): void {
  for (let i = powPool.length - 1; i >= 0; i--) {
    if (!isEntryValid(powPool[i])) {
      powPool.splice(i, 1);
    }
  }
}

// ─── Single Entry Warm (internal) ──────────────────────────────────

/**
 * Warm a single PoW entry via CF Worker and push to pool.
 *
 * Flow: /pow/prepare → { session_id, challenge }
 *       /pow/solve   → { pow_response }
 *       → cache { session_id, pow_response }
 *
 * Returns true on success, false on failure.
 */
async function warmSingleEntry(
  apiBaseUrl: string,
  token: string,
  keyId: string,
): Promise<boolean> {
  activeWarmCount++;
  try {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Key-Id': keyId,
    };

    // Step 1: Fetch challenge + session from CF Worker
    const prepareRes = await fetch(`${apiBaseUrl}/v1/playground/pow/prepare`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });

    if (!prepareRes.ok) {
      console.warn(`[POW-POOL] Prepare failed (${prepareRes.status})`);
      return false;
    }

    const prepareData = await prepareRes.json();
    const { challenge, session_id } = prepareData;

    if (!challenge || !session_id) {
      console.warn('[POW-POOL] Invalid prepare response');
      return false;
    }

    // Step 2: Solve via CF Worker WASM (NOT in browser — pure JS can't handle difficulty=144000)
    const solveRes = await fetch(`${apiBaseUrl}/v1/playground/pow/solve`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ challenge }),
    });

    if (!solveRes.ok) {
      console.warn(`[POW-POOL] Solve failed (${solveRes.status})`);
      return false;
    }

    const solveData = await solveRes.json();
    const { pow_response, solve_time_ms } = solveData;

    if (!pow_response) {
      console.warn('[POW-POOL] Invalid solve response');
      return false;
    }

    console.log(`[POW-POOL] ✅ Entry warmed (solve: ${solve_time_ms}ms, diff: ${challenge.difficulty})`);

    // Step 3: Push to pool
    powPool.push({
      sessionId: session_id,
      powResponse: pow_response,
      solvedAt: Date.now(),
      expiresAt: challenge.expire_at,
    });

    return true;
  } catch (err) {
    console.warn('[POW-POOL] Entry warm failed:', err);
    return false;
  } finally {
    activeWarmCount--;
  }
}

// ─── Public API ────────────────────────────────────────────────────

/**
 * Pre-warm the PoW pool with `count` entries.
 * Entries are fetched + solved sequentially with a stagger delay
 * to avoid hammering DeepSeek's session/challenge endpoints.
 *
 * Safe to call multiple times — only fills up to MAX_POOL_SIZE.
 *
 * @param apiBaseUrl - VyxelFlow gateway URL
 * @param token - Supabase JWT
 * @param keyId - Playground API key ID
 * @param count - Number of entries to pre-warm (default: 1)
 */
export async function warmPowPool(
  apiBaseUrl: string,
  token: string,
  keyId: string,
  count: number = 1,
): Promise<void> {
  prunePool();

  // Calculate how many new entries we actually need
  const currentValid = powPool.length;
  const needed = Math.min(count, MAX_POOL_SIZE) - currentValid - activeWarmCount;

  if (needed <= 0) {
    console.log(`[POW-POOL] 🔋 Pool already has ${currentValid} entries (${activeWarmCount} warming)`);
    return;
  }

  console.log(`[POW-POOL] 🔄 Warming ${needed} entries (pool: ${currentValid}, warming: ${activeWarmCount})`);

  // Warm entries sequentially with stagger to prevent DeepSeek throttling
  let successCount = 0;
  for (let i = 0; i < needed; i++) {
    // Stagger: wait between consecutive prepare calls (except the first)
    if (i > 0) {
      await new Promise(r => setTimeout(r, PREPARE_STAGGER_MS));
    }

    const ok = await warmSingleEntry(apiBaseUrl, token, keyId);
    if (ok) successCount++;
  }

  console.log(`[POW-POOL] 🔋 Pool ready: ${successCount}/${needed} warmed (total: ${powPool.length})`);
}

/**
 * Legacy API — warm a single entry (backward-compatible).
 * Equivalent to warmPowPool(url, token, keyId, 1).
 */
export async function warmPowCache(
  apiBaseUrl: string,
  token: string,
  keyId: string,
): Promise<void> {
  return warmPowPool(apiBaseUrl, token, keyId, 1);
}

/**
 * Consume a pre-solved PoW from the pool. Returns instantly if pool has entries.
 * After consumption, auto-refills the pool for the next message.
 *
 * @returns { sessionId, powResponse } or null if pool is empty
 */
export function consumeCachedPow(
  apiBaseUrl: string,
  token: string,
  keyId: string,
): { sessionId: string; powResponse: string } | null {
  prunePool();

  if (powPool.length === 0) {
    // Pool empty — trigger background warm for next time
    warmSingleEntry(apiBaseUrl, token, keyId).catch(() => {});
    return null;
  }

  // Pop from front (FIFO — oldest first, freshest at back)
  const entry = powPool.shift()!;

  const result = {
    sessionId: entry.sessionId,
    powResponse: entry.powResponse,
  };

  // Auto-refill one entry for the next message (fire and forget)
  warmSingleEntry(apiBaseUrl, token, keyId).catch(() => {});

  return result;
}

/** Current pool size (for diagnostics/logging) */
export function getPoolSize(): number {
  prunePool();
  return powPool.length;
}

/** Destroy worker and clear pool (call on unmount) */
export function destroyPowWorker(): void {
  // No Web Worker to destroy anymore — just clear pool
  powPool.length = 0;
  activeWarmCount = 0;
}
