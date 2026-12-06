/**
 * SidebarTooltip — Portal-based tooltip for sidebar nav items.
 *
 * Regular `.kb-tooltip` tooltips get clipped by the sidebar's
 * overflow-hidden/auto scroll container. This component uses
 * ReactDOM.createPortal + position: fixed to render the tooltip
 * outside the sidebar entirely, calculating its position from
 * the trigger element's bounding rect.
 *
 * Supports `position` prop: 'right' (default) | 'bottom'.
 *
 * Usage:
 *   <div className="group relative">
 *     <SomeIcon />
 *     <SidebarTooltip>Dashboard</SidebarTooltip>
 *     <SidebarTooltip position="bottom">Below me</SidebarTooltip>
 *   </div>
 *
 * Razex Xelite — KB design system, #c5f04a accent, z-[9999].
 */

import { useState, useRef, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type TooltipPosition = 'right' | 'bottom';

interface SidebarTooltipProps {
  /** Tooltip content text. */
  children: ReactNode;
  /** Where to place the tooltip relative to the trigger. Default: 'right'. */
  position?: TooltipPosition;
  /** Gap between the trigger and the tooltip (px). Default: 8. */
  offset?: number;
}

/** Compute fixed coords + transform based on position variant. */
function getPositionStyles(
  rect: DOMRect,
  position: TooltipPosition,
  offset: number,
): { top: number; left: number; transform: string } {
  switch (position) {
    case 'bottom':
      return {
        top: rect.bottom + offset,
        left: rect.left + rect.width / 2,
        transform: 'translateX(-50%)',
      };
    case 'right':
    default:
      return {
        top: rect.top + rect.height / 2,
        left: rect.right + offset,
        transform: 'translateY(-50%)',
      };
  }
}

export function SidebarTooltip({ children, position = 'right', offset = 8 }: SidebarTooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [styles, setStyles] = useState<{ top: number; left: number; transform: string } | null>(null);
  const parentRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const parentEl = parentRef.current?.parentElement;
    if (!parentEl) return;

    const show = () => {
      const rect = parentEl.getBoundingClientRect();
      setStyles(getPositionStyles(rect, position, offset));
      setIsVisible(true);
    };

    const hide = () => setIsVisible(false);

    parentEl.addEventListener('mouseenter', show);
    parentEl.addEventListener('mouseleave', hide);
    parentEl.addEventListener('focusin', show);
    parentEl.addEventListener('focusout', hide);

    return () => {
      parentEl.removeEventListener('mouseenter', show);
      parentEl.removeEventListener('mouseleave', hide);
      parentEl.removeEventListener('focusin', show);
      parentEl.removeEventListener('focusout', hide);
    };
  }, [offset, position]);

  return (
    <>
      {/* Invisible anchor to find the parent element */}
      <span ref={parentRef} className="hidden" aria-hidden />

      {isVisible && styles && createPortal(
        <span
          className="sidebar-portal-tooltip"
          style={{
            position: 'fixed',
            top: styles.top,
            left: styles.left,
            transform: styles.transform,
            zIndex: 99999,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            borderRadius: '0.5rem',
            padding: '0.375rem 0.625rem',
            fontSize: '10px',
            fontWeight: 500,
            background: '#0a0b0d',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            color: '#d4d4d8',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)',
          }}
        >
          {children}
        </span>,
        document.body,
      )}
    </>
  );
}
