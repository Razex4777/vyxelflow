/**
 * useMessageQueue — Claude-Code-style send queue for the agent composer.
 *
 * While the agent is busy, sends are captured here instead of being dropped.
 * The moment the agent goes idle (and the composer isn't hard-disabled, e.g.
 * during a Director run), the head of the queue auto-dispatches through the
 * normal send pipeline — one message per turn, in order.
 *
 * Pure state + dispatch logic; all UI (strip, popup, drag reorder) lives in
 * components/MessageQueue.
 */

import { useState, useEffect, useCallback, useRef } from 'react';

export interface QueuedMessage {
  id: string;
  /** Final composed text (skill prefix / reply quote / mention wire format already applied) */
  text: string;
  createdAt: number;
}

interface UseMessageQueueOptions {
  /** True while the agent is working — queue holds until this flips false */
  isBusy: boolean;
  /** True when the composer is hard-disabled (token limit, Director run) — queue holds */
  paused: boolean;
  /** Reports whether the normal pipeline accepted the queued message. */
  dispatch: (text: string) => boolean;
}

/** Delay before auto-dispatching so streaming state fully settles between turns */
const DISPATCH_SETTLE_MS = 400;

/** Failsafe: if a dispatched message never flips isBusy (send rejected
 *  upstream), release the in-flight lock so the queue doesn't deadlock. */
const INFLIGHT_TIMEOUT_MS = 5000;

export function useMessageQueue({ isBusy, paused, dispatch }: UseMessageQueueOptions) {
  const [queue, setQueue] = useState<QueuedMessage[]>([]);

  // Always-fresh dispatch so the auto-dispatch effect never fires a stale closure.
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;

  // In-flight acknowledgement: set when a head dispatches, cleared when isBusy
  // actually flips true (or by the failsafe timeout). Blocks scheduling the
  // NEXT head while isBusy propagation is still in flight — without this, a
  // slow busy update (> settle delay) would double-dispatch in one turn.
  const inflightRef = useRef(false);
  const inflightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isBusy) {
      // Dispatch acknowledged — the turn is running.
      inflightRef.current = false;
      if (inflightTimerRef.current) {
        clearTimeout(inflightTimerRef.current);
        inflightTimerRef.current = null;
      }
    }
  }, [isBusy]);

  const enqueue = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setQueue((q) => [...q, { id: crypto.randomUUID(), text: trimmed, createdAt: Date.now() }]);
  }, []);

  const remove = useCallback((id: string) => {
    setQueue((q) => q.filter((m) => m.id !== id));
  }, []);

  const update = useCallback((id: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setQueue((q) => q.map((m) => (m.id === id ? { ...m, text: trimmed } : m)));
  }, []);

  /** Full-array replace — wired to framer-motion Reorder.Group's onReorder */
  const reorder = useCallback((next: QueuedMessage[]) => {
    setQueue(next);
  }, []);

  const clear = useCallback(() => setQueue([]), []);

  // ── Auto-dispatch ──
  // When idle with messages waiting, send the head after a short settle delay.
  // Dispatch flips isBusy back to true on the next render, which cancels the
  // timer for the rest of the queue until that turn completes — one per turn.
  useEffect(() => {
    if (isBusy || paused || queue.length === 0 || inflightRef.current) return;
    const head = queue[0];
    const timer = setTimeout(() => {
      inflightRef.current = true;
      inflightTimerRef.current = setTimeout(() => {
        console.warn('[MessageQueue] Dispatch has not acknowledged; keeping the queue head locked.');
        inflightTimerRef.current = null;
        // Refs don't re-render — poke the queue identity so the scheduling
        // effect re-runs and the next head isn't stranded after a failed send.
        setQueue((q) => (q.length > 0 ? [...q] : q));
      }, INFLIGHT_TIMEOUT_MS);
      try {
        const accepted = dispatchRef.current(head.text);
        if (!accepted) {
          inflightRef.current = false;
          setQueue((q) => (q.length > 0 ? [...q] : q));
          return;
        }
        setQueue((q) => q.filter((m) => m.id !== head.id));
      } catch {
        inflightRef.current = false;
        setQueue((q) => (q.some((message) => message.id === head.id) ? [...q] : [head, ...q]));
      } finally {
        if (inflightTimerRef.current) {
          clearTimeout(inflightTimerRef.current);
          inflightTimerRef.current = null;
        }
      }
    }, DISPATCH_SETTLE_MS);
    return () => {
      clearTimeout(timer);
      if (inflightTimerRef.current) {
        clearTimeout(inflightTimerRef.current);
        inflightTimerRef.current = null;
      }
    };
  }, [isBusy, paused, queue]);

  return { queue, enqueue, remove, update, reorder, clear };
}
