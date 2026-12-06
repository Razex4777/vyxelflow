import { createClient } from 'jsr:@supabase/supabase-js@2';
import { beginHeartbeat, finishHeartbeat } from './repository.ts';
import { runSoul } from './processor.ts';
import type { RunCounters, RuntimeEnv } from './types.ts';

function env(): RuntimeEnv {
  return {
    SUPABASE_URL: Deno.env.get('SUPABASE_URL')?.trim() ?? '',
    SUPABASE_SERVICE_ROLE_KEY: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '',
    // Shared secret for the VyxelFlow gateway's internal route (replaces the
    // retired Groq key — the gateway holds the NVIDIA credentials).
    VYXELFLOW_INTERNAL_SECRET: Deno.env.get('VYXELFLOW_INTERNAL_SECRET')?.trim() ?? '',
    GEMINI_API_KEY: Deno.env.get('GEMINI_API_KEY')?.trim(),
    GEMINI_API_KEYS: Deno.env.get('GEMINI_API_KEYS')?.trim(),
  };
}

// The expected digest lives in SOUL_SCHEDULER_SECRET_SHA256 so the scheduler
// secret can be rotated without a redeploy. A missing hash fails closed.
async function schedulerSecretMatches(secret: string): Promise<boolean> {
  const expected = Deno.env.get('SOUL_SCHEDULER_SECRET_SHA256')?.trim().toLowerCase() ?? '';
  if (!secret || expected.length !== 64) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const actual = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  let difference = 0;
  for (let i = 0; i < actual.length; i++) difference |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

Deno.serve(async (request: Request) => {
  if (request.method === 'GET') return Response.json({ status: 'healthy', service: 'anticipatory-soul-v3', timestamp: new Date().toISOString() });
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  const runtime = env();
  if (!await schedulerSecretMatches(request.headers.get('x-cron-secret') ?? '')) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!runtime.SUPABASE_URL || !runtime.SUPABASE_SERVICE_ROLE_KEY || !runtime.VYXELFLOW_INTERNAL_SECRET) {
    return Response.json({ error: 'Missing runtime configuration' }, { status: 500 });
  }

  const started = Date.now();
  const invocationId = crypto.randomUUID();
  const counters: RunCounters = { pages: 0, candidates: 0, sent: 0, escalated: 0, blocked: 0, errors: 0 };
  const db = createClient(runtime.SUPABASE_URL, runtime.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    await beginHeartbeat(db, invocationId);
    const geminiKey = runtime.GEMINI_API_KEY || runtime.GEMINI_API_KEYS?.split(',').map(key => key.trim()).find(Boolean);
    await runSoul(db, runtime.VYXELFLOW_INTERNAL_SECRET, geminiKey, counters);
    await finishHeartbeat(db, invocationId, counters, started);
    return Response.json({ success: true, invocation_id: invocationId, duration_ms: Date.now() - started, ...counters });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    counters.errors += 1;
    await finishHeartbeat(db, invocationId, counters, started, message).catch(() => undefined);
    return Response.json({ success: false, invocation_id: invocationId, error: message, ...counters }, { status: 500 });
  }
});
