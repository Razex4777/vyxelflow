import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

let supabaseClient: SupabaseClient<Database> | null = null;

// ============================================================
// CUSTOM MEMORY MUTEX
// Replaces navigator.locks to fix Opera GX tracker-blocker and
// Vite HMR deadlock issues. Uses FIFO queue with timeout.
// ============================================================

interface MutexEntry {
  busy: boolean;
  queue: Array<{ resolve: () => void; reject: (err: Error) => void }>;
}
const mutexes: Record<string, MutexEntry> = {};

/**
 * Force-release ALL held mutexes. Breaks deadlocks caused by
 * background tab throttling corrupting lock state.
 */
function forceReleaseAllMutexes(): void {
  for (const name of Object.keys(mutexes)) {
    const mutex = mutexes[name];
    if (mutex.busy) {
      for (const waiter of mutex.queue) {
        waiter.reject(new Error(`[Lock] Force-released "${name}" — tab recovery`));
      }
      mutex.queue = [];
      mutex.busy = false;
    }
  }
}

async function processLevelLock<R>(
  name: string,
  acquireTimeout: number,
  fn: () => Promise<R>
): Promise<R> {
  const timeoutMs = typeof acquireTimeout === 'number' && acquireTimeout > 0 ? acquireTimeout : 10000;

  if (!mutexes[name]) {
    mutexes[name] = { busy: false, queue: [] };
  }
  const mutex = mutexes[name];

  if (mutex.busy) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = mutex.queue.findIndex((w) => w.resolve === resolve);
        if (idx !== -1) mutex.queue.splice(idx, 1);
        reject(new Error(`[Lock] "${name}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      mutex.queue.push({
        resolve: () => { clearTimeout(timer); resolve(); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });
    });
  }

  mutex.busy = true;
  try {
    return await fn();
  } finally {
    if (mutex.queue.length > 0) {
      const next = mutex.queue.shift()!;
      next.resolve();
    } else {
      mutex.busy = false;
    }
  }
}

// ============================================================
// SHARED PROMISE DEDUP + VISIBILITY RECOVERY STATE
// ============================================================
let sharedUserPromise: Promise<any> | null = null;
let userClearTimer: ReturnType<typeof setTimeout> | null = null;
let sharedSessionPromise: Promise<any> | null = null;
let sessionClearTimer: ReturnType<typeof setTimeout> | null = null;

function clearSharedPromises(): void {
  sharedUserPromise = null;
  sharedSessionPromise = null;
  if (userClearTimer) { clearTimeout(userClearTimer); userClearTimer = null; }
  if (sessionClearTimer) { clearTimeout(sessionClearTimer); sessionClearTimer = null; }
}

// ============================================================
// AUTH CALL TIMEOUT WRAPPER
// If getUser/getSession hangs (stuck lock), falls back to the
// cached session from localStorage so the app doesn't freeze.
// ============================================================

const AUTH_TIMEOUT_MS = 5000; // 5 seconds max for any auth call

/**
 * Read Supabase session from localStorage synchronously.
 * Returns a mock response matching getSession()'s shape.
 */
function readCachedSession(): { data: { session: any }; error: null } | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed?.access_token && parsed?.user) {
          return { data: { session: parsed }, error: null };
        }
      }
    }
  } catch {}
  return null;
}

/**
 * Wrap an auth promise with a timeout. If it hangs, return
 * a fallback from localStorage cache instead of blocking forever.
 */
function withAuthTimeout<T>(
  promise: Promise<T>,
  fallbackFn: () => T | null,
  label: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const fallback = fallbackFn();
      if (fallback) {
        console.warn(`[supabase-client] ${label} timed out after ${AUTH_TIMEOUT_MS}ms — using cached session`);
        resolve(fallback);
      } else {
        console.warn(`[supabase-client] ${label} timed out and no cached session available`);
        // Return empty result instead of hanging forever
        resolve({ data: { session: null, user: null }, error: null } as any);
      }
      // Force-clear locks so future calls don't also hang
      forceReleaseAllMutexes();
      clearSharedPromises();
    }, AUTH_TIMEOUT_MS);

    promise.then(
      (value) => {
        if (!settled) { settled = true; clearTimeout(timer); resolve(value); }
      },
      (err) => {
        if (!settled) { settled = true; clearTimeout(timer); reject(err); }
      }
    );
  });
}

// ============================================================
// CLIENT INITIALIZATION
// ============================================================

if (supabaseUrl && supabaseAnonKey) {
  try {
    supabaseClient = createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        lock: processLevelLock,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });

    // ── Patch getUser ─────────────────────────────────────
    const originalGetUser = supabaseClient.auth.getUser.bind(supabaseClient.auth);
    supabaseClient.auth.getUser = async (jwt?: string) => {
      if (jwt) return originalGetUser(jwt);
      if (sharedUserPromise) return sharedUserPromise;

      // Wrap the actual call with a timeout so it never hangs
      sharedUserPromise = withAuthTimeout(
        originalGetUser(),
        () => {
          // Fallback: build user from cached session
          const cached = readCachedSession();
          if (cached?.data?.session?.user) {
            return { data: { user: cached.data.session.user }, error: null } as any;
          }
          return null;
        },
        'getUser()'
      );

      try {
        return await sharedUserPromise;
      } finally {
        if (userClearTimer) clearTimeout(userClearTimer);
        userClearTimer = setTimeout(() => { sharedUserPromise = null; }, 100);
      }
    };

    // ── Patch getSession ──────────────────────────────────
    const originalGetSession = supabaseClient.auth.getSession.bind(supabaseClient.auth);
    supabaseClient.auth.getSession = async () => {
      if (sharedSessionPromise) return sharedSessionPromise;

      // Wrap the actual call with a timeout so it never hangs
      sharedSessionPromise = withAuthTimeout(
        originalGetSession(),
        () => readCachedSession() as any,
        'getSession()'
      );

      try {
        return await sharedSessionPromise;
      } finally {
        if (sessionClearTimer) clearTimeout(sessionClearTimer);
        sessionClearTimer = setTimeout(() => { sharedSessionPromise = null; }, 100);
      }
    };

    // ── Tab Visibility Recovery ───────────────────────────
    // When the tab comes back from background, force-clear all
    // stuck locks and caches, then re-sync auth state.
    if (typeof document !== 'undefined') {
      let lastHiddenAt = 0;

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          lastHiddenAt = Date.now();
          return;
        }

        // Tab just became visible again
        const hiddenMs = lastHiddenAt > 0 ? Date.now() - lastHiddenAt : 0;

        // Only recover after 2+ seconds hidden (avoids false positives)
        if (hiddenMs < 2000) return;

        console.log(`[supabase-client] 🔄 Tab recovered after ${Math.round(hiddenMs / 1000)}s — resetting auth state`);

        // 1. Force-release any stuck mutexes
        forceReleaseAllMutexes();

        // 2. Clear stale shared promises
        clearSharedPromises();

        // 3. Force a token refresh — getSession() alone won't refresh an expired
        //    access token, so we use refreshSession() which uses the refresh token
        //    to get a fresh access token. This prevents random logouts when the
        //    tab was backgrounded long enough for the access token to expire.
        setTimeout(() => {
          if (supabaseClient) {
            supabaseClient.auth.refreshSession().catch((err) => {
              console.warn('[supabase-client] Post-recovery refreshSession failed:', err);
              // Last resort: at least re-sync listeners with getSession()
              supabaseClient?.auth.getSession().catch(() => {});
            });
          }
        }, 50);
      });
    }

  } catch (err) {
    console.warn('[supabase-client] Failed to create client:', err);
  }
} else {
  console.warn('[supabase-client] Missing Supabase env vars — client not initialized');
}

// ============================================================
// EXPORTS
// ============================================================

export function getSupabase(): SupabaseClient<Database> | null {
  return supabaseClient;
}

export const supabase = supabaseClient;

/** Get avatar URL from Supabase Storage, proxied via Cloudflare */
export const getAvatarUrl = (path: string | null) => {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  if (!supabaseClient) return null;
  const rawUrl = supabaseClient.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  return getCloudflareProxiedUrl(rawUrl);
};

/** Rewrite Supabase storage URLs to use Cloudflare CDN proxy */
export const getCloudflareProxiedUrl = (originalUrl: string | null) => {
  if (!originalUrl) return null;
  if (originalUrl.includes('waqdkbrgsxkanfgdzbqg.supabase.co/storage/v1/object/public/')) {
    return originalUrl.replace(
      'waqdkbrgsxkanfgdzbqg.supabase.co',
      'storage.vyxelflow.com'
    );
  }
  return originalUrl;
};
