/**
 * useDirectorAutoRun — the bridge between the Director's schedule and the chat.
 *
 * The edge-director cron (or a "Run now" from the config tab) stamps
 * `review_requested_at` on the page's director_settings row. This hook lives
 * inside the dashboard agent chat: when it sees a fresh pending flag AND the
 * chat is idle + ready, it auto-sends the director prompt as a normal message
 * (so the agent runs the review inline with its own tools), then clears the
 * flag. That's the whole "I log in and find it streaming" experience.
 *
 * Fire-once guarantees:
 *  • Every stamp we've handled is remembered (firedRef Set) — a stamp can never
 *    fire twice, even if realtime re-reports it or the chat goes busy→idle.
 *  • The send fn is held in a ref so its identity changing across renders never
 *    re-triggers the fire effect.
 *
 * Multi-tab safety:
 *  • `consumeReview` uses an atomic conditional UPDATE (`.eq('review_requested_at', stamp)`)
 *    that returns whether the claim succeeded. Only the tab that wins the claim
 *    actually fires the review. The other tab sees 0 rows updated and backs off.
 *  • `directorRunningRef` prevents re-firing within the same tab while a review
 *    is actively streaming.
 *  • `cancelDirectorReview` (exposed for the Stop button) does an unconditional
 *    clear so clicking Stop kills both the stream AND any pending DB flag.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/supabase/core/client';
import { directorService, DEFAULT_DIRECTOR_PROMPT } from '@/supabase/director';
import type { SendMessageOptions } from '../types';

export function useDirectorAutoRun(
  pageId: string | null,
  isReady: boolean,
  isBusy: boolean,
  sendDirectorMessage: (options: SendMessageOptions) => void,
  onStatusChange?: (running: boolean) => void,
) {
  const [pendingAt, setPendingAt] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string>(DEFAULT_DIRECTOR_PROMPT);
  const [triggerType, setTriggerType] = useState<'scheduled' | 'manual' | null>(null);
  /** Every review_requested_at we've already handled — dedup across re-reads. */
  const firedRef = useRef<Set<string>>(new Set());
  /** Latest send fn, kept off the fire effect's dep list. */
  const sendRef = useRef(sendDirectorMessage);
  sendRef.current = sendDirectorMessage;
  /** True while a Director-initiated review is actively running. Prevents the
   *  next cron stamp from interrupting the current review before it completes. */
  const directorRunningRef = useRef(false);
  /** Page ID ref for the cancel function (stable identity). */
  const pageIdRef = useRef(pageId);
  pageIdRef.current = pageId;
  /** True when a Director review is pending, claiming, or running. Used by
   *  stopWithDirectorCancel to avoid clearing Director state on normal stops. */
  const directorActiveRef = useRef(false);
  /** Incremented by cancelDirectorReview — the fire effect checks this token
   *  after the async claim to detect cancellation during the claim window. */
  const cancelTokenRef = useRef(0);
  /** Latest sync fn, so the safety-poll interval always calls the current one. */
  const syncRef = useRef<() => void>(() => {});

  // Watch the page's director settings for a pending review request. A stamp we
  // already fired is never surfaced as pending again.
  useEffect(() => {
    if (!pageId) { setPendingAt(null); syncRef.current = () => {}; return; }
    firedRef.current = new Set(); // fresh dedup per page
    let cancelled = false;

    const sync = async () => {
      try {
        const s = await directorService.getSettings(pageId);
        if (cancelled) return;
        setPrompt(s.system_instruction?.trim() || DEFAULT_DIRECTOR_PROMPT);
        const at = s.enabled ? s.review_requested_at : null;
        setTriggerType(s.trigger_type ?? null);
        const newPending = at && !firedRef.current.has(at) ? at : null;
        setPendingAt(newPending);
        if (newPending) {
          directorActiveRef.current = true;
          onStatusChange?.(true);
        }
      } catch { /* keep last known */ }
    };
    syncRef.current = sync;
    sync();

    const channel = supabase!
      .channel(`director-run-${pageId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'director_settings', filter: `page_id=eq.${pageId}` }, sync)
      .subscribe();
    return () => { cancelled = true; syncRef.current = () => {}; supabase!.removeChannel(channel); };
  }, [pageId]);

  // Safety poll — re-read director_settings every 10s even if realtime misses
  // the cron's UPDATE. WITHOUT this, a single dropped postgres_changes event
  // (backgrounded tab, socket hiccup) leaves the flag stamped in the DB but
  // `pendingAt` stale here, so the review never auto-fires — the "Review due
  // now" chip shows (useDirectorStatus polls) while the chat sits stuck.
  // This mirrors the same fallback useDirectorStatus already relies on.
  useEffect(() => {
    const id = setInterval(() => syncRef.current(), 10_000);
    return () => clearInterval(id);
  }, []);

  // Reset the Director running flag when the agent goes idle. This allows the
  // next queued review (if any) to fire once the current one is fully done.
  // `pendingAt` is in deps so a stale ref (e.g., send failed without isBusy
  // ever going true) is cleared when the next stamp arrives, preventing deadlock.
  // Must run BEFORE the fire effect so the ref is cleared before the fire
  // effect re-evaluates on the same isBusy/pendingAt transition.
  useEffect(() => {
    if (!isBusy && directorRunningRef.current) {
      directorRunningRef.current = false;
      if (!pendingAt) {
        directorActiveRef.current = false;
        onStatusChange?.(false);
      }
    }
  }, [isBusy, pendingAt]);

  // Fire when a fresh request is pending and the chat is free to run it.
  // Uses an atomic DB-level claim to prevent multi-tab double-firing.
  useEffect(() => {
    if (!pageId || !pendingAt || !isReady || isBusy) return;
    if (directorRunningRef.current) return; // A previous Director review is still running
    if (firedRef.current.has(pendingAt)) { setPendingAt(null); return; }

    // Snapshot the cancel token + page so we can detect a REAL cancellation
    // (Stop button bumps cancelTokenRef; page switch changes pageIdRef) after
    // the async claim resolves. We deliberately do NOT use an effect-cleanup
    // `cancelled` flag here: `setPendingAt(null)` below re-triggers this effect
    // and would run that cleanup — falsely cancelling our own in-flight claim
    // and silently swallowing the send on a SUCCESSFUL claim.
    const myCancelToken = cancelTokenRef.current;
    const consumedAt = pendingAt;
    setPendingAt(null);
    directorActiveRef.current = true; // claiming in flight
    onStatusChange?.(true);

    // ── Atomic DB claim — prevents multi-tab double-firing ──
    // consumeReview does a conditional UPDATE that only succeeds if the stamp
    // still matches. If another tab already claimed it, this returns false and
    // we abort without sending. This is the cross-tab lock.
    (async () => {
      let claimed = false;
      try {
        claimed = await directorService.consumeReview(pageId, consumedAt);
      } catch {
        // Transient DB error — don't dedupe, allow retry
        directorActiveRef.current = false;
        onStatusChange?.(false);
        return;
      }
      // ── Stale-state guard FIRST — before ANY firedRef write ──
      // If the page switched or Stop was clicked while claiming, bail without
      // touching firedRef: it now points at the NEW page's fresh dedupe Set,
      // so writing this (old-page) stamp into it would pollute that page.
      if (myCancelToken !== cancelTokenRef.current || pageIdRef.current !== pageId) {
        directorActiveRef.current = false;
        onStatusChange?.(false);
        return;
      }
      if (!claimed) {
        // Another tab already claimed this stamp — dedupe (page still matches)
        // and back off.
        firedRef.current.add(consumedAt);
        directorActiveRef.current = false;
        onStatusChange?.(false);
        return;
      }
      // ── We won the claim — fire the review ──
      firedRef.current.add(consumedAt);
      directorRunningRef.current = true;

      // Prepend trigger-type context so the agent knows the review type.
      // PDF export is now handled client-side (auto-export on completion).
      const triggerLine = triggerType === 'manual'
        ? '[Director Context] This is a MANUAL "Run Now" review.\n\n'
        : '[Director Context] This is a SCHEDULED review.\n\n';
      sendRef.current({
        text: triggerLine + prompt,
        hideUserBubble: true,
        metadata: {
          __directorContext: true,
          triggerType: triggerType ?? 'scheduled',
        },
      });
    })();
  }, [pageId, pendingAt, isReady, isBusy, prompt, triggerType]);

  /**
   * Cancel any pending Director review and clear the DB flag.
   * Called when the user clicks the Stop button — ensures the DB flag is
   * cleared so the realtime subscription doesn't re-fire immediately.
   */
  const cancelDirectorReview = useCallback(async () => {
    directorRunningRef.current = false;
    directorActiveRef.current = false;
    onStatusChange?.(false);
    cancelTokenRef.current++; // invalidate any in-flight claim
    setPendingAt(null);
    const pid = pageIdRef.current;
    if (pid) {
      try {
        await directorService.consumeReview(pid); // unconditional clear
      } catch { /* best effort */ }
    }
  }, []);

  return { cancelDirectorReview, directorActiveRef };
}
