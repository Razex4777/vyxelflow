/**
 * AutoTextarea — a textarea that grows with its content.
 * ─────────────────────────────────────────────────────────────────────────
 * Starts at `minRows` and expands (up to `maxRows`) as the user types, so long
 * answers are never cramped into a tiny box. Manual vertical drag-resize stays
 * available for anyone who wants even more room.
 *
 * Razex Xelite — drop-in replacement for a plain <textarea>; forwards every
 * native prop + ref, so styling and handlers work exactly as before.
 */
import { forwardRef, useCallback, useLayoutEffect, useRef } from 'react';
import type { TextareaHTMLAttributes } from 'react';

interface AutoTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
    /** Minimum visible rows before growth kicks in. Default 2. */
    minRows?: number;
    /** Cap growth so a huge paste can't take over the screen. Default 16. */
    maxRows?: number;
}

/** Approx line height in px for the text sizes used across the KB modals. */
const LINE_HEIGHT = 20;

export const AutoTextarea = forwardRef<HTMLTextAreaElement, AutoTextareaProps>(
    function AutoTextarea({ minRows = 2, maxRows = 16, value, onChange, style, ...rest }, ref) {
        const innerRef = useRef<HTMLTextAreaElement | null>(null);

        // Merge the forwarded ref with our own so the parent still gets access.
        const setRefs = useCallback((node: HTMLTextAreaElement | null) => {
            innerRef.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) (ref as React.MutableRefObject<HTMLTextAreaElement | null>).current = node;
        }, [ref]);

        const resize = useCallback(() => {
            const el = innerRef.current;
            if (!el) return;
            // Reset height so scrollHeight reflects the true content height, then
            // clamp between minRows and maxRows.
            el.style.height = 'auto';
            const min = minRows * LINE_HEIGHT;
            const max = maxRows * LINE_HEIGHT;
            el.style.height = `${Math.min(Math.max(el.scrollHeight, min), max)}px`;
            el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
        }, [minRows, maxRows]);

        // Re-fit whenever the value changes (typing, paste, or programmatic set).
        useLayoutEffect(() => { resize(); }, [value, resize]);

        return (
            <textarea
                ref={setRefs}
                value={value}
                onChange={(e) => { onChange?.(e); resize(); }}
                rows={minRows}
                style={{ resize: 'vertical', ...style }}
                {...rest}
            />
        );
    },
);
