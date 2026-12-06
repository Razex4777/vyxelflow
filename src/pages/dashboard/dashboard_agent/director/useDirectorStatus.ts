/**
 * useDirectorStatus — a tiny live read of the Director's state for a page, used
 * by the status indicators (navbar Agent button, agent sidebar, agent header).
 * Subscribes to director_settings over realtime and derives a compact status +
 * a live "next review in …" countdown (refreshed every 10 seconds).
 */

import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/supabase/core/client';
import { directorService } from '@/supabase/director';

export type DirectorTone = 'off' | 'idle' | 'running';

export interface DirectorStatus {
  enabled: boolean;
  /** A review is requested/pending — the Director is (about to be) on shift. */
  running: boolean;
  /** e.g. "in 3h 20m" | "in 45s" | "due now" — null when off or running. */
  nextRunLabel: string | null;
  tone: DirectorTone;
  /** Short one-liner for chips: "Off" | "Reviewing…" | "Next in 3h". */
  label: string;
}

const OFF: DirectorStatus = { enabled: false, running: false, nextRunLabel: null, tone: 'off', label: 'Off' };

function fmtIn(ms: number): string {
  if (ms <= 0) return 'due now';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `in ${totalSec}s`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m < 60) return s ? `in ${m}m ${s}s` : `in ${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `in ${h}h ${rem}m` : `in ${h}h`;
}

export function useDirectorStatus(
  pageId: string | null,
  overrides?: { enabled?: boolean; interval?: number },
  /** True while the dashboard agent is streaming a turn. When set, the
   *  "run every" cadence PAUSES — the countdown freezes and a due review is
   *  held — until the agent goes idle (finished or aborted). Mirrors the
   *  fire-effect's isBusy guard in useDirectorAutoRun so the visible timer
   *  matches the actual firing behaviour. */
  isBusy: boolean = false,
): DirectorStatus {
  const [row, setRow] = useState<{ enabled: boolean; interval: number; last: string | null; pending: string | null } | null>(null);
  const [, tick] = useState(0);
  const syncRef = useRef<() => void>(() => {});

  // ── Cadence-pause bookkeeping ──
  // While the agent streams we FREEZE the next-run countdown by pushing the
  // due-time forward by however long the agent has been busy, so it resumes
  // exactly where it left off once idle (streamed time doesn't count toward
  // the interval). `pauseStartRef` marks the current busy span; once it ends
  // its duration folds into `accumulatedPauseRef`.
  const pauseStartRef = useRef<number | null>(null);
  const accumulatedPauseRef = useRef(0);
  const prevLastRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pageId) { setRow(null); syncRef.current = () => {}; return; }
    let cancelled = false;
    const sync = async () => {
      try {
        const d = await directorService.getSettings(pageId);
        if (cancelled) return;
        setRow({ enabled: d.enabled, interval: d.interval_hours, last: d.last_run_at, pending: d.review_requested_at });
      } catch { /* keep last known */ }
    };
    syncRef.current = sync;
    sync();
    const channel = supabase!
      .channel(`director-status-${pageId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'director_settings', filter: `page_id=eq.${pageId}` }, sync)
      .subscribe();
    return () => { cancelled = true; supabase!.removeChannel(channel); };
  }, [pageId]);

  // Re-fetch from DB every 10 seconds AND re-render the countdown.
  // This ensures we never show a stale value even if realtime misses an update.
  // While busy we still re-render so the frozen countdown stays painted.
  useEffect(() => {
    const id = setInterval(() => {
      syncRef.current();
      tick((t) => t + 1);
    }, 10_000);
    return () => clearInterval(id);
  }, []);

  // Track busy transitions to accumulate paused time. When the agent starts
  // streaming we open a pause span; when it stops (finished OR aborted) we fold
  // that span's duration into the accumulated total that offsets the countdown.
  // Done in the RENDER path (not an effect): an effect fires after paint, so
  // the first idle render would compute pausedMs without the just-ended span
  // and the countdown would briefly jump. Idempotent across re-renders — the
  // open span folds exactly once because pauseStartRef nulls on fold.
  if (isBusy) {
    if (pauseStartRef.current === null) pauseStartRef.current = Date.now();
  } else if (pauseStartRef.current !== null) {
    accumulatedPauseRef.current += Date.now() - pauseStartRef.current;
    pauseStartRef.current = null;
  }

  // Apply pending overrides from DirectorMode (unsaved local state).
  const effectiveEnabled = overrides?.enabled ?? row?.enabled ?? false;
  const effectiveInterval = overrides?.interval ?? row?.interval ?? 24;

  if (!row || !effectiveEnabled) {
    accumulatedPauseRef.current = 0;
    pauseStartRef.current = null;
    return OFF;
  }

  // A completed review moves last_run_at → the cadence restarts from that new
  // anchor, so clear the accumulated pause offset (and re-open a span if the
  // agent is still busy, e.g. the review itself is still streaming).
  if (row.last !== prevLastRef.current) {
    prevLastRef.current = row.last;
    accumulatedPauseRef.current = 0;
    pauseStartRef.current = isBusy ? Date.now() : null;
  }

  // A review is stamped in the DB. If the agent is busy it is HELD (the fire
  // effect won't run it mid-stream) — surface that instead of "Reviewing…".
  if (row.pending) {
    return isBusy
      ? { enabled: true, running: false, nextRunLabel: null, tone: 'idle', label: 'Paused · agent busy' }
      : { enabled: true, running: true, nextRunLabel: null, tone: 'running', label: 'Reviewing…' };
  }

  // Push the due-time forward by the total time the agent has been busy so the
  // countdown FREEZES while streaming (the growing live span cancels the ticking
  // clock) and resumes when idle.
  const pausedMs =
    accumulatedPauseRef.current +
    (isBusy && pauseStartRef.current !== null ? Date.now() - pauseStartRef.current : 0);
  const nextMs = row.last
    ? new Date(row.last).getTime() + effectiveInterval * 3600_000 + pausedMs - Date.now()
    : 0;
  const nextRunLabel = fmtIn(nextMs);
  return {
    enabled: true,
    running: false,
    nextRunLabel,
    tone: 'idle',
    label: isBusy ? `Paused · ${nextRunLabel}` : `Next ${nextRunLabel}`,
  };
}
