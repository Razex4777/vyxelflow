/**
 * QueueRow — One queued message: drag handle, text, inline edit, delete.
 *
 * Rendered inside a framer-motion Reorder.Group (both the inline strip and
 * the management popup). Dragging is handle-only (dragListener={false}) so
 * text selection and the edit textarea keep working normally.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { GripVertical, Pencil, Trash2, Check, X } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { isRTLText } from '../../../../../utils/rtl';
import type { QueuedMessage } from '../../hooks/useMessageQueue';

interface QueueRowProps {
  message: QueuedMessage;
  /** Position in the queue (0 = next to send) */
  position: number;
  /** Total queued messages — bounds keyboard reordering */
  count: number;
  onUpdate: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  /** Keyboard reorder: move this message one step up (-1) or down (+1) */
  onMove: (id: string, direction: -1 | 1) => void;
}

export const QueueRow = ({ message, position, count, onUpdate, onRemove, onMove }: QueueRowProps) => {
  const dragControls = useDragControls();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.text);
  const editRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing) {
      const el = editRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  }, [isEditing]);

  const startEdit = useCallback(() => {
    setDraft(message.text);
    setIsEditing(true);
  }, [message.text]);

  const saveEdit = useCallback(() => {
    if (draft.trim()) onUpdate(message.id, draft);
    setIsEditing(false);
  }, [draft, message.id, onUpdate]);

  const cancelEdit = useCallback(() => {
    setDraft(message.text);
    setIsEditing(false);
  }, [message.text]);

  return (
    <Reorder.Item
      value={message}
      dragListener={false}
      dragControls={dragControls}
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className={cn(
        'group/queuerow flex items-start gap-1.5 rounded-lg border px-2 py-1.5 select-none',
        'bg-white/[0.03] border-white/[0.07]',
        position === 0 && 'border-l-2 border-l-[#c8f534]/50'
      )}
    >
      {/* Drag handle — the ONLY drag surface. Also the keyboard reorder
          control: focus it and use Arrow Up/Down to move the message. */}
      <button
        type="button"
        onPointerDown={(e) => dragControls.start(e)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' && position > 0) {
            e.preventDefault();
            onMove(message.id, -1);
          }
          if (e.key === 'ArrowDown' && position < count - 1) {
            e.preventDefault();
            onMove(message.id, 1);
          }
        }}
        className="shrink-0 mt-0.5 p-0.5 rounded text-zinc-600 hover:text-zinc-300 focus-visible:text-zinc-300 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#c8f534]/50 cursor-grab active:cursor-grabbing touch-none"
        aria-label={`Reorder message ${position + 1} of ${count} — drag, or press Arrow Up/Down`}
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>

      {isEditing ? (
        <>
          <textarea
            ref={editRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                saveEdit();
              }
              if (e.key === 'Escape') cancelEdit();
            }}
            rows={2}
            dir={isRTLText(draft) ? 'rtl' : 'ltr'}
            className="flex-1 min-w-0 bg-transparent border border-white/[0.1] rounded-md px-2 py-1 text-[12px] text-zinc-100 outline-none resize-none focus:border-[#c8f534]/40 scrollbar-thin"
          />
          <div className="flex items-center gap-0.5 shrink-0 mt-0.5">
            <button
              type="button"
              onClick={saveEdit}
              className="p-1 rounded-md text-emerald-400 hover:bg-emerald-500/10 transition-colors"
              aria-label="Save edit"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              className="p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
              aria-label="Cancel edit"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </>
      ) : (
        <>
          <div
            className="flex-1 min-w-0 text-[12px] text-zinc-300 leading-snug py-0.5 truncate"
            dir={isRTLText(message.text) ? 'rtl' : 'ltr'}
            title={message.text}
          >
            {message.text}
          </div>
          {/* Visible on hover, keyboard focus, and touch devices (no hover) */}
          <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover/queuerow:opacity-100 group-focus-within/queuerow:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={startEdit}
              className="p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
              aria-label="Edit queued message"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(message.id)}
              className="p-1 rounded-md text-zinc-500 hover:text-red-300 hover:bg-red-500/10 transition-colors"
              aria-label="Delete queued message"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </>
      )}
    </Reorder.Item>
  );
};
