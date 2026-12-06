/**
 * Function Warmer — Client-Side Serverless Function Warming
 * 
 * Keeps critical Vercel serverless functions warm by making periodic
 * lightweight requests. Reduces cold start latency from 45s to <3s.
 * 
 * Usage:
 *   import { startFunctionWarmer, stopFunctionWarmer } from '@/utils/function-warmer';
 *   
 *   // Start warming when app loads
 *   startFunctionWarmer();
 *   
 *   // Stop warming when app unloads (optional)
 *   stopFunctionWarmer();
 */

const WARM_INTERVAL_MS = 4 * 60 * 1000; // 4 minutes (Vercel functions stay warm for ~5 min)
const ENDPOINTS = [
  '/api/utils?action=keep-warm', // Master warming endpoint (pings all critical functions)
];

let warmingInterval: NodeJS.Timeout | null = null;
let isWarming = false;

/**
 * Ping a single endpoint to keep it warm.
 */
async function pingEndpoint(endpoint: string): Promise<void> {
  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { 'X-Warming-Request': 'true' },
    });

    if (response.ok) {
      const data = await response.json();
      console.log(`[FunctionWarmer] ✅ Warmed: ${endpoint}`, data);
    } else {
      console.warn(`[FunctionWarmer] ⚠️ Warm failed: ${endpoint} (${response.status})`);
    }
  } catch (err) {
    console.warn(`[FunctionWarmer] ❌ Warm error: ${endpoint}`, err instanceof Error ? err.message : err);
  }
}

/**
 * Warm all critical endpoints.
 */
async function warmFunctions(): Promise<void> {
  if (!isWarming) return;

  console.log('[FunctionWarmer] 🔥 Warming functions...');
  
  // Ping all endpoints in parallel
  await Promise.all(ENDPOINTS.map(endpoint => pingEndpoint(endpoint)));
}

/**
 * Start the function warming loop.
 * Safe to call multiple times (idempotent).
 */
export function startFunctionWarmer(): void {
  // Skip warming in development mode (no local serverless functions)
  if (import.meta.env.DEV) {
    console.log('[FunctionWarmer] ⏭️ Skipped (dev mode)');
    return;
  }

  if (warmingInterval) {
    console.log('[FunctionWarmer] Already running');
    return;
  }

  isWarming = true;

  // Warm immediately on start
  warmFunctions();

  // Then warm periodically
  warmingInterval = setInterval(() => {
    warmFunctions();
  }, WARM_INTERVAL_MS);

  console.log(`[FunctionWarmer] 🚀 Started (interval: ${WARM_INTERVAL_MS / 1000}s)`);
}

/**
 * Stop the function warming loop.
 */
export function stopFunctionWarmer(): void {
  if (!warmingInterval) {
    console.log('[FunctionWarmer] Not running');
    return;
  }

  isWarming = false;
  clearInterval(warmingInterval);
  warmingInterval = null;

  console.log('[FunctionWarmer] 🛑 Stopped');
}

/**
 * Check if the warmer is currently running.
 */
export function isWarmerActive(): boolean {
  return isWarming && warmingInterval !== null;
}
