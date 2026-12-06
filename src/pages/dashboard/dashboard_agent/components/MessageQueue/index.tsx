/**
 * MessageQueue — Claude-Code-style queued-messages UI above the composer.
 *
 *   • ≤ GROUP_THRESHOLD items → inline strip: each row draggable (handle),
 *     editable, deletable, sent in order when the agent finishes.
 *   • > GROUP_THRESHOLD items → collapses to one compact group chip
 *     ("5 queued · next: …") that opens a management popup with the full
 *     drag/edit/delete list and a clear-all.
 *
 * State lives in hooks/useMessageQueue; this is presentation + interactions.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import { ListOrdered, ChevronRight, Trash2, X } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import type { QueuedMessage } from '../../hooks/useMessageQueue';
import { QueueRow } from './QueueRow';

/** Above this many queued messages the strip collapses into a group chip */
const GROUP_THRESHOLD = 3;

interface MessageQueueProps {
  queue: QueuedMessage[];
  onReorder: (next: QueuedMessage[]) => void;
  onUpdate: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

export const MessageQueue = ({ queue, onReorder, onUpdate, onRemove, onClear }: MessageQueueProps) => {
  const [popupOpen, setPopupOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const grouped = queue.length > GROUP_THRESHOLD;

  const restoreFocus = useCallback(() => {
    const opener = returnFocusRef.current;
    const fallback = document.querySelector<HTMLElement>('[data-message-queue-focus-fallback]');
    const target = opener?.isConnected ? opener : fallback?.isConnected ? fallback : null;
    target?.focus();
    returnFocusRef.current = null;
  }, []);

  // Stale-state guard: if the queue drains (all sent / cleared), close the
  // popup so a later above-threshold queue doesn't inherit an open dialog.
  useEffect(() => {
    if (queue.length === 0) setPopupOpen(false);
  }, [queue.length]);

  // Dialog focus management: remember the opener, focus the dialog on open,
  // and return focus when it closes.
  useEffect(() => {
    if (popupOpen) {
      returnFocusRef.current = document.activeElement as HTMLElement | null;
      dialogRef.current?.focus();
    } else {
      restoreFocus();
    }
  }, [popupOpen, restoreFocus]);

  useEffect(() => () => restoreFocus(), [restoreFocus]);

  /** Keyboard reorder (QueueRow drag handle, Arrow Up/Down) */
  const move = useCallback((id: string, direction: -1 | 1) => {
    const index = queue.findIndex((m) => m.id === id);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= queue.length) return;
    const next = [...queue];
    [next[index], next[target]] = [next[target], next[index]];
    onReorder(next);
  }, [queue, onReorder]);

  /** Escape closes; Tab wraps focus inside the dialog (simple focus trap) */
  const handleDialogKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      setPopupOpen(false);
      return;
    }
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
      'button, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (document.activeElement === dialogRef.current) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  if (queue.length === 0) return null;

  return (
    <div className="px-3 pt-2">
      {/* Header line — count + clear all (inline mode only) */}
      {!grouped && (
        <div className="flex items-center justify-between mb-1 px-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 inline-flex items-center gap-1">
            <ListOrdered className="w-3 h-3 text-[#c8f534]/70" />
            Queued — sends when Vyxel finishes
          </span>
          {queue.length > 1 && (
            <button
              type="button"
              onClick={onClear}
              className="text-[10px] text-zinc-600 hover:text-red-300 transition-colors"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {grouped ? (
        /* ── Group chip — many queued, manage in popup ── */
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => setPopupOpen(true)}
          className={cn(
            'w-full flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors',
            'bg-[#c8f534]/[0.04] border-[#c8f534]/20 hover:bg-[#c8f534]/[0.08]'
          )}
        >
          <ListOrdered className="w-3.5 h-3.5 text-[#c8f534] shrink-0" />
          <span className="text-[12px] font-semibold text-zinc-200 shrink-0 tabular-nums">
            {queue.length} queued
          </span>
          <span className="text-[11px] text-zinc-500 truncate flex-1 min-w-0">
            next: {queue[0].text}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
        </motion.button>
      ) : (
        /* ── Inline strip — drag to reorder, edit, delete ── */
        <Reorder.Group
          axis="y"
          values={queue}
          onReorder={onReorder}
          className="space-y-1"
        >
          <AnimatePresence initial={false}>
            {queue.map((m, i) => (
              <QueueRow
                key={m.id}
                message={m}
                position={i}
                count={queue.length}
                onUpdate={onUpdate}
                onRemove={onRemove}
                onMove={move}
              />
            ))}
          </AnimatePresence>
        </Reorder.Group>
      )}

      {/* ── Management popup ── */}
      <AnimatePresence>
        {popupOpen && (
          <motion.div
            key="queue-popup"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => setPopupOpen(false)}
          >
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="queue-popup-title"
              tabIndex={-1}
              onKeyDown={handleDialogKeyDown}
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#17181e] shadow-2xl overflow-hidden outline-none"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Popup header */}
              <div className="flex items-center gap-2 px-4 py-3 border-b border-white/[0.06]">
                <ListOrdered className="w-4 h-4 text-[#c8f534]" />
                <span id="queue-popup-title" className="text-sm font-semibold text-zinc-100 flex-1">
                  Queued messages
                  <span className="ml-1.5 text-[11px] font-normal text-zinc-500 tabular-nums">
                    {queue.length}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => { onClear(); setPopupOpen(false); }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-500 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={() => setPopupOpen(false)}
                  className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Popup body — full reorderable list */}
              <div className="max-h-[50vh] overflow-y-auto scrollbar-thin p-3">
                {queue.length === 0 ? (
                  <div className="py-8 text-center text-[12px] text-zinc-500">
                    Queue is empty
                  </div>
                ) : (
                  <Reorder.Group axis="y" values={queue} onReorder={onReorder} className="space-y-1.5">
                    <AnimatePresence initial={false}>
                      {queue.map((m, i) => (
                        <QueueRow
                          key={m.id}
                          message={m}
                          position={i}
                          count={queue.length}
                          onUpdate={onUpdate}
                          onRemove={onRemove}
                          onMove={move}
                        />
                      ))}
                    </AnimatePresence>
                  </Reorder.Group>
                )}
              </div>

              {/* Popup footer */}
              <div className="px-4 py-2.5 border-t border-white/[0.06] text-[10px] text-zinc-600">
                Messages send one per turn, top to bottom, when Vyxel finishes working. Drag the handle to reorder.
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
