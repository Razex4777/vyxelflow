/**
 * Draft Persister — Crash-Safe Mid-Stream Storage
 * ================================================
 * Goal: when the user refreshes / closes the tab / loses network mid-stream,
 * the assistant message that was being generated must NOT disappear.
 *
 * Strategy (3 layers, cheapest first):
 *
 *   1. localStorage every chunk (debounced 200ms)
 *      → survives browser refresh, tab crash, OS sleep. Free, synchronous,
 *        bounded by the existing per-conversation cache key.
 *
 *   2. Supabase upsert every 2.5s while streaming
 *      → survives device switch and gives realtime cross-tab sync. Marked
 *        with `metadata.__draft = true` so the recovery pass knows the row
 *        was incomplete when written.
 *
 *   3. pagehide / beforeunload flush
 *      → final synchronous localStorage write + a single fire-and-forget
 *        Supabase upsert via the regular client (sendBeacon doesn't speak
 *        Supabase auth so we just fire the fetch and let the browser
 *        carry it through `keepalive`).
 *
 * Recovery on next mount:
 *   - useAgentHistory.reload merges localStorage + DB (already does this)
 *   - We add a "promote drafts" sweep that finalizes any row with
 *     `metadata.__draft = true` AND `created_at < now - 30s`. That covers
 *     the rare case where the tab died before the final upsert landed.
 *
 * This module is provider-agnostic — it owns persistence, not the
 * agentic loop. Feed it AgentMessage updates from `syncMessage` and
 * the `onChunk` callbacks; it handles the rest.
 */

import { supabase } from '../../../../supabase';
import type { AgentMessage } from '../types';
import type {
  DashboardAgentLog,
  DashboardAgentLogInsert,
} from '../../../../supabase/types/dashboard_agent_log.types';

// ─── Tunables ──────────────────────────────────────────────────

/** localStorage flush debounce — small so refresh-mid-stream loses <250ms of tokens. */
const LOCAL_DEBOUNCE_MS = 200;

/** Supabase upsert interval — every N ms while streaming. Kept tight so a
 *  crash loses at most ~2.5s of remote-mirrored tokens (localStorage still
 *  covers the gap on same-device refreshes via its 200ms debounce). */
const REMOTE_INTERVAL_MS = 2_500;

/** A draft row older than this is considered orphaned and gets promoted on mount. */
const STALE_DRAFT_MS = 30_000;

/** localStorage key prefix for the streaming draft buffer. */
const DRAFT_KEY_PREFIX = 'dashboard_agent_draft_';

/** localStorage key prefix for the cached message list (mirrors useAgentHistory). */
const CACHE_KEY_PREFIX = 'dashboard_agent_cache_';

// ─── Types ──────────────────────────────────────────────────────

interface DraftHandle {
  /** Stop all timers and flush a final write. */
  finalize: () => Promise<void>;
  /** Stop without writing — used when the message was cancelled. */
  abort: () => void;
  /** Update the draft message; triggers debounced localStorage + interval Supabase. */
  update: (msg: AgentMessage) => void;
}

interface CreateDraftOptions {
  message: AgentMessage;
  profileId: string;
  pageId: string | null;
}

// ─── Conversion (mirrors history-store.ts to keep DB shape identical) ───

/**
 * Convert an AgentMessage to a Supabase row, marked as a draft.
 * Same shape as history-store.messageToRow but with `metadata.__draft = true`
 * so the recovery pass can identify rows that were written mid-stream.
 */
function messageToDraftRow(
  message: AgentMessage,
  profileId: string,
  pageId: string | null,
): DashboardAgentLogInsert {
  let mediaUrlsForDb: string[] | null = null;
  if (message.mediaAttachments && message.mediaAttachments.length > 0) {
    mediaUrlsForDb = message.mediaAttachments.map((att) => JSON.stringify(att));
  } else if (message.mediaUrls && message.mediaUrls.length > 0) {
    mediaUrlsForDb = message.mediaUrls;
  }

  const metadata: Record<string, unknown> = { ...(message.metadata ?? {}) };
  metadata.__draft = true;
  metadata.__draftAt = Date.now();
  if (message.contentBlocks && message.contentBlocks.length > 0) {
    metadata.__contentBlocks = message.contentBlocks;
  }
  if (message.toolCalls && message.toolCalls.length > 0) {
    metadata.__toolCalls = message.toolCalls;
  }
  if (message.skillsUsed && message.skillsUsed.length > 0) {
    metadata.__skills = message.skillsUsed.map(s => ({
      name: s.name,
      description: s.description,
      content: '',
    }));
  }

  return {
    id: message.id,
    profile_id: profileId,
    page_id: pageId,
    role: message.role,
    content: message.content,
    media_urls: mediaUrlsForDb,
    tools_used: message.toolsUsed?.join(',') ?? null,
    skills_used: message.skillsUsed && message.skillsUsed.length > 0
      ? message.skillsUsed.map(s => s.name)
      : null,
    metadata,
  };
}

// ─── localStorage layer (synchronous, fastest) ──────────────────

function getCacheKey(profileId: string, pageId: string | null): string {
  return `${CACHE_KEY_PREFIX}${profileId}_${pageId || 'global'}`;
}

function getDraftKey(profileId: string, pageId: string | null): string {
  return `${DRAFT_KEY_PREFIX}${profileId}_${pageId || 'global'}`;
}

/**
 * Write the draft to localStorage in two places:
 *   1. The dedicated draft slot — quick lookup on mount for orphan recovery.
 *   2. The cached message list — keeps the existing useAgentHistory cache
 *      hot so the page-refresh path renders the partial message immediately
 *      without waiting for Supabase.
 */
function writeLocalDraft(
  message: AgentMessage,
  profileId: string,
  pageId: string | null,
): void {
  if (typeof window === 'undefined') return;

  try {
    // Slot 1: dedicated draft — used by recoverPendingDrafts() on mount.
    const draftKey = getDraftKey(profileId, pageId);
    localStorage.setItem(draftKey, JSON.stringify({
      message,
      savedAt: Date.now(),
    }));

    // Slot 2: merge into the cached message list so a refresh restores
    // the partial message in its correct position. We read-modify-write
    // because the cache is owned by useAgentHistory, but cross-writing it
    // here means the user sees their work-in-progress immediately on reload.
    const cacheKey = getCacheKey(profileId, pageId);
    const raw = localStorage.getItem(cacheKey);
    let cached: AgentMessage[] = [];
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) cached = parsed;
      } catch { /* ignore corrupt cache */ }
    }

    const idx = cached.findIndex(m => m.id === message.id);
    if (idx === -1) {
      cached.push(message);
    } else {
      cached[idx] = message;
    }
    localStorage.setItem(cacheKey, JSON.stringify(cached));
  } catch (err) {
    // Quota exceeded or storage disabled — non-fatal, just log.
    console.warn('[DraftPersister] localStorage write failed:', err);
  }
}

function clearLocalDraft(profileId: string, pageId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(getDraftKey(profileId, pageId));
  } catch { /* ignore */ }
}

// ─── Supabase layer (async, network-bound) ──────────────────────

async function writeRemoteDraft(
  message: AgentMessage,
  profileId: string,
  pageId: string | null,
): Promise<void> {
  const row = messageToDraftRow(message, profileId, pageId);
  // @ts-ignore: bypass strict Supabase generic inference
  const { error } = await supabase
    .from('dashboard_agent_logs')
    .upsert(row as any, { onConflict: 'id' });
  if (error) {
    console.warn('[DraftPersister] Remote upsert failed:', error.message);
  }
}

// ─── Public API: per-message draft handle ───────────────────────

/**
 * Create a draft persister for a single in-flight assistant message.
 *
 * Call `update(msg)` from every place that mutates the message during
 * streaming (typically `syncMessage` and the `onChunk` callback).
 * Call `finalize()` when the stream ends successfully — this writes
 * the final clean row (without `__draft`) and clears the local draft slot.
 * Call `abort()` if the message is being cancelled and you don't want
 * to persist anything else (the partial content stays in the local
 * cache, but no further DB writes happen).
 */
export function createDraft(opts: CreateDraftOptions): DraftHandle {
  const { profileId, pageId } = opts;
  let current: AgentMessage = opts.message;
  let stopped = false;

  // ── Layer 1: localStorage (debounced) ──
  let localTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleLocal = () => {
    if (stopped) return;
    if (localTimer) clearTimeout(localTimer);
    localTimer = setTimeout(() => {
      localTimer = null;
      writeLocalDraft(current, profileId, pageId);
    }, LOCAL_DEBOUNCE_MS);
  };

  // ── Layer 2: Supabase (interval) ──
  // First write fires immediately so the row exists in DB right away —
  // covers the case where the user closes the tab in the first ~2.5 seconds.
  let remoteTimer: ReturnType<typeof setInterval> | null = null;
  let remoteInFlight = false;
  const fireRemote = async () => {
    if (stopped || remoteInFlight) return;
    remoteInFlight = true;
    try {
      await writeRemoteDraft(current, profileId, pageId);
    } finally {
      remoteInFlight = false;
    }
  };

  // Kick off immediately
  writeLocalDraft(current, profileId, pageId);
  // Don't await — first remote write is fire-and-forget so we don't
  // block the streaming hot path.
  fireRemote().catch(() => { /* logged inside writeRemoteDraft */ });
  remoteTimer = setInterval(fireRemote, REMOTE_INTERVAL_MS);

  // ── Layer 3: pagehide / beforeunload ──
  // pagehide is more reliable on mobile (fires on tab switch + close)
  // and works alongside the keepalive fetch below.
  const flushOnUnload = () => {
    if (stopped) return;
    // Synchronous final localStorage write — this is guaranteed to land
    // because localStorage is sync.
    writeLocalDraft(current, profileId, pageId);

    // Best-effort Supabase upsert. NOTE: supabase-js does NOT set
    // `keepalive: true` on its underlying fetch, so this request can be
    // aborted by the browser when the document unloads — DO NOT rely on
    // it landing. The synchronous `writeLocalDraft` above is the actual
    // durability guarantee; this remote attempt is a bonus that wins
    // when the browser happens to flush in time. Cleaner alternatives
    // if we ever need real unload-time durability:
    //   - call navigator.sendBeacon to a custom edge endpoint that
    //     re-issues the upsert server-side (carries Supabase auth there)
    //   - keep the local draft and rely on `recoverPendingDrafts()` on
    //     the next mount (already implemented)
    try {
      const row = messageToDraftRow(current, profileId, pageId);
      // @ts-ignore: bypass strict Supabase generic inference
      void supabase
        .from('dashboard_agent_logs')
        .upsert(row as any, { onConflict: 'id' });
    } catch { /* best-effort */ }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushOnUnload);
    window.addEventListener('beforeunload', flushOnUnload);
  }

  const cleanup = () => {
    stopped = true;
    if (localTimer) { clearTimeout(localTimer); localTimer = null; }
    if (remoteTimer) { clearInterval(remoteTimer); remoteTimer = null; }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', flushOnUnload);
      window.removeEventListener('beforeunload', flushOnUnload);
    }
  };

  return {
    update(msg: AgentMessage) {
      if (stopped) return;
      // Preserve metadata from the initial message (e.g. __interrupted: false
      // on a resumed turn) across draft updates. syncMessage / pushSnapshot
      // construct fresh objects without metadata, which would otherwise cause
      // draft rows to lose __interrupted: false until the final persist lands.
      current = { ...current, ...msg, metadata: msg.metadata ?? current.metadata };
      scheduleLocal();
    },

    async finalize() {
      // Cancel pending timers — we're about to write the authoritative
      // final row from the caller (useSendMessage.persistMessage), so
      // we don't want a stale draft to overwrite it.
      cleanup();
      // Clear the dedicated draft slot — recoverPendingDrafts ignores
      // anything not in this slot.
      clearLocalDraft(profileId, pageId);
    },

    abort() {
      cleanup();
      // Leave the local cache as-is so the user sees the partial result
      // on reload, but blow away the dedicated draft slot so the
      // recovery pass doesn't think this message needs to be promoted.
      clearLocalDraft(profileId, pageId);
    },
  };
}

// ─── Recovery: promote orphaned drafts on mount ─────────────────

/**
 * Sweep the database for `__draft` rows older than STALE_DRAFT_MS and
 * mark them as final. Called once on mount per (profileId, pageId).
 *
 * "Stale" here means: the tab that was streaming this message died
 * before it could fire the final upsert OR clear the draft flag. The
 * row already has whatever content was buffered when the last interval
 * tick ran (worst case ~2.5s before the crash); promoting it lets the
 * user see what the model produced even though they lost the live
 * connection.
 *
 * We do NOT touch fresh drafts (younger than STALE_DRAFT_MS) because
 * those are likely owned by a still-streaming sibling tab.
 */
export async function recoverPendingDrafts(
  profileId: string,
  pageId: string | null,
): Promise<{ promoted: number }> {
  const cutoff = new Date(Date.now() - STALE_DRAFT_MS).toISOString();

  let query = supabase
    .from('dashboard_agent_logs')
    .select('id, metadata, created_at')
    .eq('profile_id', profileId)
    .lt('created_at', cutoff);

  if (pageId) {
    query = query.eq('page_id', pageId);
  } else {
    query = query.is('page_id', null);
  }

  const { data, error } = await query;
  if (error) {
    console.warn('[DraftPersister] recoverPendingDrafts query failed:', error.message);
    return { promoted: 0 };
  }

  const rows = (data ?? []) as Pick<DashboardAgentLog, 'id' | 'metadata' | 'created_at'>[];
  const orphans = rows.filter(r => {
    const meta = (r.metadata ?? {}) as Record<string, unknown>;
    return meta.__draft === true;
  });

  if (orphans.length === 0) return { promoted: 0 };

  // Promote each orphan: strip __draft + __draftAt from metadata.
  await Promise.all(orphans.map(async (row) => {
    const cleanMeta = { ...(row.metadata as Record<string, unknown>) };
    delete cleanMeta.__draft;
    delete cleanMeta.__draftAt;
    const { error } = await (supabase
      .from('dashboard_agent_logs') as any)
      .update({ metadata: cleanMeta })
      .eq('id', row.id);
    if (error) {
      console.warn(`[DraftPersister] Failed to promote draft ${row.id}:`, error.message);
    }
  }));

  console.log(`[DraftPersister] Recovered ${orphans.length} orphaned draft message(s)`);
  return { promoted: orphans.length };
}

/**
 * Read the dedicated local draft slot. Returns the message if a draft
 * exists, regardless of age — the caller decides whether to display
 * it (typically yes — the user just refreshed and wants to see what
 * was on screen 1 second ago).
 */
export function readLocalDraft(
  profileId: string,
  pageId: string | null,
): { message: AgentMessage; savedAt: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getDraftKey(profileId, pageId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.message && parsed.savedAt) {
      return parsed as { message: AgentMessage; savedAt: number };
    }
  } catch { /* ignore corrupt draft */ }
  return null;
}
