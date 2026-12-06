/**
 * useAgentHistory — Load, save, and clear conversation history
 *
 * Connects to Supabase `dashboard_agent_logs` table via history-store service.
 * Auto-loads history on mount when profileId + pageId are available.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { supabase } from '../../../../supabase/core/client';
import { loadHistory, saveMessage, saveMessages, clearHistory, pruneOldMessages } from '../services/history-store';
import { recoverPendingDrafts } from '../services/draft-persister';
import { reconcileInterruptedMessages } from '../services/interrupted-stream-recovery';
import type { AgentMessage, AgentToolCall } from '../types';

interface UseAgentHistoryOptions {
  profileId: string | null;
  pageId: string | null;
}

interface UseAgentHistoryReturn {
  messages: AgentMessage[];
  setMessages: React.Dispatch<React.SetStateAction<AgentMessage[]>>;
  isLoading: boolean;
  /** Persist a single message to Supabase */
  persistMessage: (message: AgentMessage) => Promise<void>;
  /** Persist multiple messages at once */
  persistMessages: (messages: AgentMessage[]) => Promise<void>;
  /** Clear all history from DB and local state */
  clearAll: () => Promise<void>;
  /** Reload history from Supabase */
  reload: () => Promise<void>;
  /** Guard ref — when true, realtime reloads are suppressed to prevent overwriting in-flight streaming state */
  isStreamingRef: React.MutableRefObject<boolean>;
  /** Always-current messages ref — safe to read from stale closures (e.g. sendMessage useCallback) */
  messagesRef: React.MutableRefObject<AgentMessage[]>;
}

// Module-level in-memory cache for ultra-fast instant renders before localStorage
const inMemoryHistoryCache: Record<string, AgentMessage[]> = {};

/**
 * How much "substance" a message copy carries — used to decide whether the
 * local or the DB version of the same message wins during a merge. The
 * local copy is written on every streamed chunk (draft persister), while
 * the DB draft is only upserted every few seconds — so after a refresh the
 * local copy is usually AHEAD of the DB row and must not be clobbered by it.
 */
function messageRichness(m: AgentMessage): number {
  // Terminal states (success/error) are fully done and carry the most
  // substance — a live terminal tool card must never be reverted by a stale
  // DB echo. `requires_approval` is only partially settled: it can still
  // advance to a terminal state, so it scores lower and must never win a tie
  // against a live success/error (the done→approval→done revert). Running
  // and pending cards score 0 on status, so a settled card always outranks a
  // stale spinner copy.
  const settlementWeight = (s: AgentToolCall['status']): number => {
    if (s === 'success' || s === 'error') return 10;
    if (s === 'requires_approval') return 4;
    return 0;
  };

  let score = m.content?.trim().length ?? 0;
  for (const b of m.contentBlocks ?? []) {
    if ((b.type === 'text' || b.type === 'reasoning') && b.text) score += b.text.length;
    else score += 100; // tool/subagent/question/wait blocks count as substance
    if (b.type === 'tool_group') {
      for (const tc of b.toolCalls) score += settlementWeight(tc.status);
    }
  }
  score += (m.toolCalls?.length ?? 0) * 100;
  for (const tc of m.toolCalls ?? []) score += settlementWeight(tc.status);
  return score;
}

/** Read + reconcile the cached message list straight from localStorage. */
function readCachedMessages(cacheKey: string): AgentMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return reconcileInterruptedMessages(parsed);
  } catch { /* ignore corrupt cache */ }
  return [];
}

// Module-level streaming guard — survives HMR remounts
const isStreamingGuard = { current: false };

export function useAgentHistory({ profileId, pageId }: UseAgentHistoryOptions): UseAgentHistoryReturn {
  // Track current ids to avoid stale closures
  const profileIdRef = useRef(profileId);
  const pageIdRef = useRef(pageId);
  profileIdRef.current = profileId;
  pageIdRef.current = pageId;

  // Cache key generator
  const getCacheKey = useCallback((pid: string, pId: string | null) => {
    return `dashboard_agent_cache_${pid}_${pId || 'global'}`;
  }, []);

  // Synchronous initial state from in-memory cache -> localStorage -> empty
  const [messages, setMessages] = useState<AgentMessage[]>(() => {
    try {
      if (typeof window !== 'undefined' && profileId) {
        // Only load cache for the CURRENT profileId and pageId
        const key = `dashboard_agent_cache_${profileId}_${pageId || 'global'}`;
        const cached = localStorage.getItem(key);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            // Sanitize tool/subagent cards left mid-stream by a refresh so
            // they render as "interrupted" instead of spinning forever.
            const recovered = reconcileInterruptedMessages(parsed);
            inMemoryHistoryCache[key] = recovered;
            return recovered;
          }
        }
      }
    } catch { /* ignore */ }

    // Fallback to profileId-based cache if no cached data found
    if (!profileId) return [];
    const key = `dashboard_agent_cache_${profileId}_${pageId || 'global'}`;

    // 1. In-memory cache (fastest)
    if (inMemoryHistoryCache[key]) {
      return inMemoryHistoryCache[key];
    }

    // 2. LocalStorage (fallback)
    try {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem(key);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const recovered = reconcileInterruptedMessages(parsed);
            inMemoryHistoryCache[key] = recovered; // Populate memory cache
            return recovered;
          }
        }
      }
    } catch { /* ignore */ }
    
    return [];
  });

  // Start with loading=false if we found cache, otherwise true
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!profileId) return false;
    const key = `dashboard_agent_cache_${profileId}_${pageId || 'global'}`;
    return !inMemoryHistoryCache[key] && (typeof window !== 'undefined' && !localStorage.getItem(key));
  });

  // Guard ref — module-level so it survives HMR remounts
  const isStreamingRef = isStreamingGuard as React.MutableRefObject<boolean>;

  // Which conversation (profile+page cache key) the CURRENT `messages` state
  // belongs to. When the user switches page, state still holds the previous
  // page's conversation — without this guard, reload() would treat those old
  // messages as "local truth" and merge the new page's history INTO them.
  const stateKeyRef = useRef<string | null>(
    profileId ? `dashboard_agent_cache_${profileId}_${pageId || 'global'}` : null
  );

  // Always-current messages ref — safe to read from stale closures
  const messagesRef = useRef<AgentMessage[]>(messages);
  messagesRef.current = messages;

  // Load history from Supabase
  const reload = useCallback(async () => {
    const pid = profileIdRef.current;
    if (!pid) {
      // Don't clear messages when profileId is momentarily null (HMR remount).
      // Keep existing cache/localStorage data visible until profileId resolves.
      setIsLoading(false);
      return;
    }

    const cacheKey = getCacheKey(pid, pageIdRef.current);

    // Make sure we show loading only if we have NO messages in state
    // To keep setMessages pure, we do this conditionally outside the functional updater
    // We check the memory cache for our current cacheKey.
    if (!inMemoryHistoryCache[cacheKey] || inMemoryHistoryCache[cacheKey].length === 0) {
      setIsLoading(true);
    }




    try {
      // Sweep orphaned mid-stream drafts BEFORE loading history. Any row
      // marked __draft + older than 30s is the leftover of a tab that
      // died mid-stream — promote it to a final row so the user sees
      // their lost reply on reload.
      await recoverPendingDrafts(pid, pageIdRef.current).catch(() => { /* non-fatal */ });

      const dbHistoryRaw = await loadHistory(pid, pageIdRef.current);
      // Sanitize messages a now-dead loop left mid-stream — UNLESS this tab is
      // the one actively streaming (then its in-memory loop owns the live
      // `running` tool cards and we must not settle them prematurely).
      const dbHistory = isStreamingRef.current
        ? dbHistoryRaw
        : reconcileInterruptedMessages(dbHistoryRaw);
      setMessages((prev) => {
        // ── Stale-load guard ──
        // If the user switched page/profile while this load was in flight,
        // this DB history belongs to the PREVIOUS conversation — drop it.
        // The switch effect already reset state and kicked a fresh reload.
        if (stateKeyRef.current !== null && stateKeyRef.current !== cacheKey) {
          return prev;
        }

        // ── Cold-mount recovery ──
        // After a hard refresh, profileId resolves AFTER the first render, so
        // the useState initializer never got to read the localStorage cache —
        // `prev` is empty even though the cache holds every streamed chunk of
        // an interrupted turn. Seeding from DB alone would silently drop those
        // chunks (the remote draft writer only flushes every few seconds). So
        // when local state is empty, pull the cache NOW and merge it with DB.
        let localBase = prev;
        if (localBase.length === 0) {
          localBase = readCachedMessages(cacheKey);
        }

        // No local state anywhere — seed from DB
        if (localBase.length === 0) return dbHistory;

        // ── Merge strategy: preserve local order (always correct), enrich from DB ──
        // Local `prev` order is authoritative because sendMessage appends messages
        // chronologically. We NEVER reorder — only update data and add truly new
        // DB messages that aren't in local state (from other tabs/devices).

        const dbMap = new Map(dbHistory.map(m => [m.id, m]));
        const now = Date.now();
        const KEEP_LOCAL_MS = 15000;

        // 1. Walk local messages — enrich with DB data, filter invalid local-only
        const updatedLocal: AgentMessage[] = [];
        const seenIds = new Set<string>();

        for (const localMsg of localBase) {
          seenIds.add(localMsg.id);
          const dbMsg = dbMap.get(localMsg.id);

          if (dbMsg) {
            // Exists in both — prefer the RICHER copy, KEEP local position.
            // Richness is measured, not boolean: the local copy is written on
            // every streamed chunk, the DB draft every few seconds — a stale
            // DB row must never clobber newer local chunks after a refresh.
            if (messageRichness(localMsg) > messageRichness(dbMsg)) {
              updatedLocal.push({
                ...dbMsg,
                ...localMsg,
                createdAt: dbMsg.createdAt ?? localMsg.createdAt,
              });
            } else {
              updatedLocal.push(dbMsg);
            }
          } else {
            // Local-only — keep if valid
            const keep = localMsg.isStreaming
              || (localMsg.content && localMsg.content.trim().length > 0)
              || (localMsg.contentBlocks && localMsg.contentBlocks.length > 0)
              || (now - new Date(localMsg.createdAt).getTime()) < KEEP_LOCAL_MS;
            if (keep) updatedLocal.push(localMsg);
          }
        }

        // 2. Find DB messages not in local (from other tabs/devices) and append
        const newFromDb = dbHistory.filter(m => !seenIds.has(m.id));
        const merged = [...updatedLocal, ...newFromDb];
        // Final pass: settle any interrupted cards carried over from local state
        // (e.g. a sibling tab died mid-stream). Skipped while THIS tab streams.
        const finalMessages = isStreamingRef.current
          ? merged
          : reconcileInterruptedMessages(merged);

        // Update local cache quietly
        try {
          inMemoryHistoryCache[cacheKey] = finalMessages;
          localStorage.setItem(cacheKey, JSON.stringify(finalMessages));
        } catch { } // ignore quota errors

        return finalMessages;
      });
    } catch (err) {
      console.error('[useAgentHistory] Failed to load:', err);
      // Don't wipe 'prev' on error to prevent flashing empty state
    } finally {
      // Only the request for the CURRENT conversation may clear the spinner —
      // a stale load finishing after a page switch must not hide the loading
      // state of the fresh reload that's still in flight.
      if (stateKeyRef.current === null || stateKeyRef.current === cacheKey) {
        setIsLoading(false);
      }
    }
  }, []);

  // Auto-load on mount and when profileId/pageId change
  useEffect(() => {
    // ── Conversation switch reset ──
    // On page (or profile) switch, the state still shows the PREVIOUS page's
    // conversation. Swap synchronously to the new conversation's cache BEFORE
    // reloading, so the old messages are never merged into the new page.
    if (profileId) {
      const key = getCacheKey(profileId, pageId);
      if (stateKeyRef.current !== key) {
        stateKeyRef.current = key;
        const cached = inMemoryHistoryCache[key] ?? readCachedMessages(key);
        inMemoryHistoryCache[key] = cached;
        setMessages(cached);
        setIsLoading(cached.length === 0);
      }
    }
    reload();
  }, [profileId, pageId, reload, getCacheKey]);

  // Real-time synchronization (debounced to prevent cascade from pruneOldMessages)
  useEffect(() => {
    const pid = profileId;
    if (!pid) return;

    let reloadTimer: ReturnType<typeof setTimeout> | null = null;
    const debouncedReload = () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        reloadTimer = null;
        // NEVER reload while THIS tab is streaming. The draft persister
        // upserts every ~2.5s and those writes echo back through our own
        // realtime subscription; reloading here would replace the LIVE
        // message (e.g. tool cards already `success`) with the last DB
        // draft snapshot (same cards still `running`) — the
        // done→loading→done flicker. Re-arm and keep deferring until the
        // stream ends, then do exactly one reload to merge final state.
        if (isStreamingRef.current) {
          debouncedReload();
          return;
        }
        reload();
      }, 300);
    };

    // We configure a realtime channel to sync agent logs across devices
    const channelName = `agent_logs_${pid}_${pageId || 'global'}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*', // Listen to INSERT, UPDATE, DELETE
          schema: 'public',
          table: 'dashboard_agent_logs',
          filter: `profile_id=eq.${pid}`,
        },
        (payload) => {
          // Extra filtering for page_id since multi-filter is tricky in realtime string filters
          const recPageId = payload.new ? (payload.new as any).page_id : (payload.old as any).page_id;
          if (pageId && recPageId !== pageId) return;
          if (!pageId && recPageId) return;

          // Suppress realtime reloads while THIS TAB IS streaming to prevent overwriting in-flight state
          if (isStreamingRef.current) {
            // Schedule debounced reload for after streaming completes
            debouncedReload();
            return;
          }

          // Silently reload in the background to merge new changes
          debouncedReload();
        }
      )
      .subscribe();

    // ── Safety reconcile on focus / tab visibility ──
    // Realtime is best-effort: a single dropped postgres_changes event (a
    // backgrounded tab, a socket hiccup) leaves THIS tab frozen on a stale
    // snapshot while another tab has already moved on — the "my two tabs look
    // totally different" symptom. Realtime alone has no fallback here. So
    // whenever the user brings this tab back into focus, re-pull the latest
    // DB state (unless we're mid-stream, which owns the live truth). This
    // mirrors the same safety fallback the Director hooks rely on.
    const reconcileOnFocus = () => {
      if (document.visibilityState === 'hidden') return;
      if (isStreamingRef.current) return; // live stream is the source of truth
      debouncedReload();
    };
    window.addEventListener('focus', reconcileOnFocus);
    document.addEventListener('visibilitychange', reconcileOnFocus);

    return () => {
      // Clear pending debounced reload
      if (reloadTimer) {
        clearTimeout(reloadTimer);
        reloadTimer = null;
      }
      window.removeEventListener('focus', reconcileOnFocus);
      document.removeEventListener('visibilitychange', reconcileOnFocus);
      supabase.removeChannel(channel);
    };
  }, [profileId, pageId, reload]);

  // Persist a single message
  const persistMessage = useCallback(async (message: AgentMessage) => {
    const pid = profileIdRef.current;
    if (!pid) return;

    await saveMessage(message, pid, pageIdRef.current);

    // Also update cache asynchronously to avoid blocking
    setMessages(prev => {
      try {
        const cacheKey = getCacheKey(pid, pageIdRef.current);
        inMemoryHistoryCache[cacheKey] = prev;
        localStorage.setItem(cacheKey, JSON.stringify(prev));
      } catch { }
      return prev;
    });

    // Fire-and-forget prune
    pruneOldMessages(pid, pageIdRef.current).catch(() => { });
  }, [getCacheKey]);

  // Persist multiple messages
  const persistMessages = useCallback(async (msgs: AgentMessage[]) => {
    const pid = profileIdRef.current;
    if (!pid || msgs.length === 0) return;

    await saveMessages(msgs, pid, pageIdRef.current);

    // Also update cache asynchronously to avoid blocking
    setMessages(prev => {
      try {
        const cacheKey = getCacheKey(pid, pageIdRef.current);
        inMemoryHistoryCache[cacheKey] = prev;
        localStorage.setItem(cacheKey, JSON.stringify(prev));
      } catch { }
      return prev;
    });

    pruneOldMessages(pid, pageIdRef.current).catch(() => { });
  }, [getCacheKey]);

  // Clear all history
  const clearAll = useCallback(async () => {
    const pid = profileIdRef.current;
    if (!pid) return;

    const success = await clearHistory(pid, pageIdRef.current);
    if (success) {
      setMessages([]);
      try {
        const cacheKey = getCacheKey(pid, pageIdRef.current);
        delete inMemoryHistoryCache[cacheKey];
        localStorage.removeItem(cacheKey);
      } catch { }
    }
  }, [getCacheKey]);

  return {
    messages,
    setMessages,
    isLoading,
    persistMessage,
    persistMessages,
    clearAll,
    reload,
    isStreamingRef,
    messagesRef,
  };
}
