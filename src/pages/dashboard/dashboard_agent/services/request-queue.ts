/**
 * Request Queue — Intelligent Concurrency Orchestration for Edge MCP Gateway
 *
 * Prevents Cloudflare Worker 503 overload by controlling concurrent request
 * volume with adaptive throttling, circuit breaker pattern, and priority lanes.
 *
 * ═══════════════════════════════════════════════════════════════
 * Architecture Overview:
 *
 *   Tool Calls → Priority Queue → Concurrency Gate → Edge MCP Worker
 *                     ↑                  ↑
 *              Priority Lanes      Circuit Breaker
 *              (critical first)    (back off on 503)
 *
 * Features:
 *   1. Concurrency limiter  — max N in-flight requests to the worker
 *   2. Priority lanes       — critical tools (search) go first
 *   3. Circuit breaker      — auto back-off after consecutive 503s
 *   4. Adaptive throttle    — widens/narrows concurrency based on health
 *   5. Request staggering   — 50ms delay between dispatches
 *   6. Telemetry            — real-time health metrics for debugging
 * ═══════════════════════════════════════════════════════════════
 */

// ═══════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════

/** Baseline maximum concurrent requests to the Edge MCP Worker */
const BASE_CONCURRENCY = 3;

/** Minimum concurrency the adaptive throttle can shrink to */
const MIN_CONCURRENCY = 1;

/** Maximum concurrency (when health is perfect) */
const MAX_CONCURRENCY = 5;

/** Delay (ms) between dispatching queued requests — prevents burst storms */
const STAGGER_DELAY_MS = 60;

/** Circuit breaker: how many consecutive 503s before tripping */
const CIRCUIT_BREAKER_THRESHOLD = 3;

/** Circuit breaker: how long to stay open before retrying (ms) */
const CIRCUIT_BREAKER_COOLDOWN_MS = 15_000;

/** Health window: how many recent requests to track for adaptive throttle */
const HEALTH_WINDOW_SIZE = 20;

/** 503 retry: max retries for a single request that gets 503'd */
const MAX_503_RETRIES = 2;

/** 503 retry: base delay before retrying (exponential backoff) */
const RETRY_503_BASE_DELAY_MS = 2_000;

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export type RequestPriority = 'critical' | 'normal' | 'low';

interface QueuedRequest<T> {
  id: string;
  priority: RequestPriority;
  execute: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
  enqueuedAt: number;
  retryCount: number;
}

export interface QueueHealthMetrics {
  /** Current number of in-flight requests */
  inFlight: number;
  /** Current number of queued (waiting) requests */
  queued: number;
  /** Current effective concurrency limit */
  concurrencyLimit: number;
  /** Circuit breaker state */
  circuitState: 'closed' | 'open' | 'half-open';
  /** Success rate over recent window (0–1) */
  successRate: number;
  /** Total requests processed since creation */
  totalProcessed: number;
  /** Total 503 errors encountered */
  total503s: number;
  /** Average latency (ms) over recent window */
  avgLatencyMs: number;
}

// ═══════════════════════════════════════════════════════════════
// PRIORITY MAPPING — determines queue ordering
// ═══════════════════════════════════════════════════════════════

const PRIORITY_WEIGHT: Record<RequestPriority, number> = {
  critical: 0,
  normal: 1,
  low: 2,
};

/**
 * Tool name → priority mapping. Tools not listed default to 'normal'.
 * Critical tools are user-facing and latency-sensitive.
 */
const TOOL_PRIORITY_MAP: Record<string, RequestPriority> = {
  // Search tools — user is waiting for results
  vyxel_web_search: 'critical',
  vyxel_news_search: 'critical',
  vyxel_video_search: 'critical',
  vyxel_image_search: 'critical',
  vyxel_science_search: 'critical',
  vyxel_it_search: 'critical',
  vyxel_social_search: 'critical',
  vyxel_maps_search: 'critical',

  // Management/provider tools — important but not urgent
  vyxel_list_providers: 'normal',
  vyxel_manage_providers: 'normal',
};

/** Determine the priority for a given tool name */
export function getToolPriority(toolName: string): RequestPriority {
  return TOOL_PRIORITY_MAP[toolName] ?? 'normal';
}

// ═══════════════════════════════════════════════════════════════
// CIRCUIT BREAKER
// ═══════════════════════════════════════════════════════════════

type CircuitState = 'closed' | 'open' | 'half-open';

class CircuitBreaker {
  private state: CircuitState = 'closed';
  private consecutive503s = 0;
  private lastTripTime = 0;

  /** Record a successful request — resets the failure counter */
  recordSuccess(): void {
    this.consecutive503s = 0;
    if (this.state === 'half-open') {
      console.log('[RequestQueue] 🟢 Circuit breaker CLOSED — recovery confirmed');
      this.state = 'closed';
    }
  }

  /** Record a 503 failure — may trip the breaker */
  record503(): void {
    this.consecutive503s++;
    if (this.consecutive503s >= CIRCUIT_BREAKER_THRESHOLD && this.state === 'closed') {
      this.state = 'open';
      this.lastTripTime = Date.now();
      console.warn(
        `[RequestQueue] 🔴 Circuit breaker OPEN — ${this.consecutive503s} consecutive 503s. ` +
        `Cooling down for ${CIRCUIT_BREAKER_COOLDOWN_MS / 1000}s`
      );
    }
  }

  /** Check if requests should be allowed through */
  canPass(): boolean {
    if (this.state === 'closed') return true;

    if (this.state === 'open') {
      const elapsed = Date.now() - this.lastTripTime;
      if (elapsed >= CIRCUIT_BREAKER_COOLDOWN_MS) {
        this.state = 'half-open';
        console.log('[RequestQueue] 🟡 Circuit breaker HALF-OPEN — testing with one request');
        return true;
      }
      return false;
    }

    // half-open: allow one probe request
    return true;
  }

  get currentState(): CircuitState {
    // Re-check transitioning from open → half-open
    if (this.state === 'open' && Date.now() - this.lastTripTime >= CIRCUIT_BREAKER_COOLDOWN_MS) {
      this.state = 'half-open';
    }
    return this.state;
  }
}

// ═══════════════════════════════════════════════════════════════
// HEALTH TRACKER — sliding window for adaptive throttle
// ═══════════════════════════════════════════════════════════════

interface HealthSample {
  success: boolean;
  latencyMs: number;
  timestamp: number;
}

class HealthTracker {
  private samples: HealthSample[] = [];
  private _total503s = 0;
  private _totalProcessed = 0;

  record(success: boolean, latencyMs: number): void {
    this._totalProcessed++;
    if (!success) this._total503s++;

    this.samples.push({ success, latencyMs, timestamp: Date.now() });
    // Trim to window
    if (this.samples.length > HEALTH_WINDOW_SIZE) {
      this.samples.shift();
    }
  }

  get successRate(): number {
    if (this.samples.length === 0) return 1;
    const successes = this.samples.filter(s => s.success).length;
    return successes / this.samples.length;
  }

  get avgLatencyMs(): number {
    if (this.samples.length === 0) return 0;
    const sum = this.samples.reduce((acc, s) => acc + s.latencyMs, 0);
    return Math.round(sum / this.samples.length);
  }

  get totalProcessed(): number { return this._totalProcessed; }
  get total503s(): number { return this._total503s; }

  /**
   * Compute adaptive concurrency based on recent health.
   * High success rate → widen to MAX_CONCURRENCY
   * Low success rate → shrink to MIN_CONCURRENCY
   */
  get adaptiveConcurrency(): number {
    const rate = this.successRate;
    if (rate >= 0.95) return MAX_CONCURRENCY;
    if (rate >= 0.8) return BASE_CONCURRENCY;
    if (rate >= 0.5) return Math.max(MIN_CONCURRENCY + 1, BASE_CONCURRENCY - 1);
    return MIN_CONCURRENCY;
  }
}

// ═══════════════════════════════════════════════════════════════
// REQUEST QUEUE — Main Orchestrator
// ═══════════════════════════════════════════════════════════════

class RequestQueue {
  private queue: QueuedRequest<unknown>[] = [];
  private inFlight = 0;
  private circuitBreaker = new CircuitBreaker();
  private healthTracker = new HealthTracker();
  private draining = false;
  private idCounter = 0;
  private circuitTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Enqueue a request to be executed respecting concurrency limits.
   *
   * @param execute  — The async function to run
   * @param priority — Queue priority ('critical' | 'normal' | 'low')
   * @returns The result of the execute function
   */
  enqueue<T>(execute: () => Promise<T>, priority: RequestPriority = 'normal'): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const request: QueuedRequest<T> = {
        id: `req_${++this.idCounter}`,
        priority,
        execute,
        resolve,
        reject,
        enqueuedAt: Date.now(),
        retryCount: 0,
      };

      // Insert sorted by priority (critical first, then normal, then low)
      const insertIdx = this.queue.findIndex(
        r => PRIORITY_WEIGHT[r.priority] > PRIORITY_WEIGHT[priority]
      );

      if (insertIdx === -1) {
        this.queue.push(request as QueuedRequest<unknown>);
      } else {
        this.queue.splice(insertIdx, 0, request as QueuedRequest<unknown>);
      }

      // Trigger drain
      this.drain();
    });
  }

  /**
   * Process the queue — dispatches requests up to the concurrency limit.
   * Uses staggered dispatch to avoid burst overload.
   */
  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;

    try {
      while (this.queue.length > 0) {
        const limit = this.healthTracker.adaptiveConcurrency;

        // Wait if at concurrency limit
        if (this.inFlight >= limit) break;

        // Circuit breaker check
        if (!this.circuitBreaker.canPass()) {
          const state = this.circuitBreaker.currentState;
          if (state === 'open') {
            // Don't drain — circuit is open. Will retry when it transitions.
            console.log('[RequestQueue] ⏸️ Circuit open — pausing drain');
            if (!this.circuitTimer) {
              // Schedule a retry after cooldown
              this.circuitTimer = setTimeout(() => {
                this.circuitTimer = null;
                this.draining = false;
                this.drain();
              }, CIRCUIT_BREAKER_COOLDOWN_MS + 500);
            }
            return;
          }
        }

        const request = this.queue.shift();
        if (!request) break;

        this.inFlight++;

        // Stagger: wait a tiny bit before dispatching the next one
        if (this.queue.length > 0) {
          await new Promise(r => setTimeout(r, STAGGER_DELAY_MS));
        }

        // Fire and forget — the request manages its own lifecycle
        this.executeRequest(request).catch(() => { /* handled inside */ });
      }
    } finally {
      this.draining = false;
    }
  }

  /**
   * Execute a single request with 503-specific retry logic.
   */
  private async executeRequest(request: QueuedRequest<unknown>): Promise<void> {
    const startTime = performance.now();

    try {
      const result = await request.execute();
      const latencyMs = performance.now() - startTime;

      // Success path
      this.healthTracker.record(true, latencyMs);
      this.circuitBreaker.recordSuccess();
      this.inFlight--;
      request.resolve(result);

      // Continue draining
      this.draining = false;
      this.drain();
    } catch (error: unknown) {
      const latencyMs = performance.now() - startTime;
      const is503 = this.is503Error(error);

      if (is503 && request.retryCount < MAX_503_RETRIES) {
        // 503 retry with exponential backoff
        request.retryCount++;
        const delay = RETRY_503_BASE_DELAY_MS * Math.pow(2, request.retryCount - 1);

        console.warn(
          `[RequestQueue] 🔄 503 retry ${request.retryCount}/${MAX_503_RETRIES} ` +
          `for ${request.id} in ${delay}ms`
        );

        this.healthTracker.record(false, latencyMs);
        this.circuitBreaker.record503();
        this.inFlight--;

        // Re-enqueue at the front (high priority since it already waited)
        await new Promise(r => setTimeout(r, delay));
        this.queue.unshift(request);
        this.draining = false;
        this.drain();
        return;
      }

      // Final failure
      this.healthTracker.record(false, latencyMs);
      if (is503) this.circuitBreaker.record503();
      this.inFlight--;
      request.reject(error);

      // Continue draining remaining queue
      this.draining = false;
      this.drain();
    }
  }

  /** Detect if an error is a 503 Service Unavailable */
  private is503Error(error: unknown): boolean {
    if (error instanceof Error) {
      return error.message.includes('503') || error.message.includes('Service Unavailable');
    }
    return String(error).includes('503');
  }

  /** Get real-time health metrics */
  getMetrics(): QueueHealthMetrics {
    return {
      inFlight: this.inFlight,
      queued: this.queue.length,
      concurrencyLimit: this.healthTracker.adaptiveConcurrency,
      circuitState: this.circuitBreaker.currentState,
      successRate: this.healthTracker.successRate,
      totalProcessed: this.healthTracker.totalProcessed,
      total503s: this.healthTracker.total503s,
      avgLatencyMs: this.healthTracker.avgLatencyMs,
    };
  }

  /** Reset the queue (e.g., on user logout or page change) */
  reset(): void {
    // Reject all pending requests
    for (const req of this.queue) {
      req.reject(new Error('Queue reset'));
    }
    this.queue = [];
    this.inFlight = 0;
    this.draining = false;
  }
}

// ═══════════════════════════════════════════════════════════════
// SINGLETON EXPORT
// ═══════════════════════════════════════════════════════════════

/** Global request queue — shared across all MCP bridge calls */
export const mcpRequestQueue = new RequestQueue();

// ═══════════════════════════════════════════════════════════════
// BROWSER CONSOLE DEBUG HOOK
// ═══════════════════════════════════════════════════════════════
// Usage: Open browser console → type `window.__mcpQueue()` → see live metrics
//   inFlight, queued, concurrencyLimit, circuitState, successRate, etc.

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__mcpQueue = () => {
    const m = mcpRequestQueue.getMetrics();
    console.table(m);
    return m;
  };
}
