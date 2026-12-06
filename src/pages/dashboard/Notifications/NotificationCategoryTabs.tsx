/**
 * Notification Category Tabs
 * Horizontally-scrollable filter tabs with drag-to-scroll support
 * and a thin custom scrollbar for visual affordance.
 *
 * Drag logic attaches mousemove/mouseup to `document` so releasing
 * outside the container always ends the drag cleanly.
 */

import React, { useRef, useCallback, useEffect } from 'react';
import { MessageSquare, AlertTriangle, Zap, BarChart3, Bell, CreditCard } from 'lucide-react';
import { cn } from '../../../utils/cn';
import type { NotificationCategory } from '../../../supabase/types/notifications.types';

interface NotificationCategoryTabsProps {
  activeCategory: NotificationCategory | 'all';
  onCategoryChange: (category: NotificationCategory | 'all') => void;
  counts?: Record<NotificationCategory | 'all', number>;
}

const tabs: { id: NotificationCategory | 'all'; label: string; icon: React.ReactNode }[] = [
  { id: 'all', label: 'All', icon: <Bell className="w-3.5 h-3.5" /> },
  { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  { id: 'protocols', label: 'Protocols', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  { id: 'tools', label: 'Tools', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'billing', label: 'Bill', icon: <CreditCard className="w-3.5 h-3.5" /> },
  { id: 'insights', label: 'Insights', icon: <BarChart3 className="w-3.5 h-3.5" /> },
];

/** Dead-zone in px — movement below this is a click, above is a drag */
const DRAG_THRESHOLD = 5;

export function NotificationCategoryTabs({ activeCategory, onCategoryChange, counts }: NotificationCategoryTabsProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef({
    active: false,
    startX: 0,
    scrollLeft: 0,
    hasMoved: false,
  });

  // ── Document-level handlers (only attached while dragging) ──

  const handleDocumentMouseMove = useCallback((e: MouseEvent) => {
    if (!drag.current.active || !scrollRef.current) return;
    const dx = e.pageX - drag.current.startX;
    if (Math.abs(dx) > DRAG_THRESHOLD) {
      drag.current.hasMoved = true;
      scrollRef.current.style.cursor = 'grabbing';
    }
    scrollRef.current.scrollLeft = drag.current.scrollLeft - dx;
  }, []);

  const handleDocumentMouseUp = useCallback(() => {
    drag.current.active = false;
    if (scrollRef.current) {
      scrollRef.current.style.cursor = 'grab';
    }
    document.removeEventListener('mousemove', handleDocumentMouseMove);
    document.removeEventListener('mouseup', handleDocumentMouseUp);
  }, [handleDocumentMouseMove]);

  // Safety cleanup on unmount
  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleDocumentMouseMove);
      document.removeEventListener('mouseup', handleDocumentMouseUp);
    };
  }, [handleDocumentMouseMove, handleDocumentMouseUp]);

  // ── Container-level: start drag on mousedown ──

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (!scrollRef.current) return;
    drag.current = {
      active: true,
      startX: e.pageX,
      scrollLeft: scrollRef.current.scrollLeft,
      hasMoved: false,
    };
    // Attach to document so release anywhere ends drag
    document.addEventListener('mousemove', handleDocumentMouseMove);
    document.addEventListener('mouseup', handleDocumentMouseUp);
  }, [handleDocumentMouseMove, handleDocumentMouseUp]);

  // ── Tab click: only fires if user didn't drag ──

  const handleTabClick = useCallback((tabId: NotificationCategory | 'all') => {
    if (drag.current.hasMoved) return; // was a drag gesture, suppress
    onCategoryChange(tabId);
  }, [onCategoryChange]);

  return (
    <div
      ref={scrollRef}
      onMouseDown={onMouseDown}
      className="flex gap-1.5 overflow-x-auto pb-1.5 -mx-1 px-1 select-none notification-tabs-scroll cursor-grab"
    >
      {tabs.map((tab) => {
        const isActive = activeCategory === tab.id;
        const count = counts?.[tab.id] ?? 0;

        return (
          <button
            key={tab.id}
            onClick={() => handleTabClick(tab.id)}
            draggable={false}
            className={cn(
              'flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-200 border active:scale-[0.96]',
              isActive
                ? 'bg-[#c5f04a]/[0.08] text-[#c5f04a] border-[#c5f04a]/[0.15] shadow-[0_0_12px_rgba(197,240,74,0.06)]'
                : 'bg-white/[0.02] text-neutral-500 border-transparent hover:bg-white/[0.04] hover:text-neutral-300'
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {count > 0 && (
              <span
                className={cn(
                  'flex items-center justify-center min-w-[18px] h-[18px] rounded-full px-1 text-[10px] font-bold',
                  isActive
                    ? 'bg-[#c5f04a]/20 text-[#c5f04a]'
                    : 'bg-white/[0.06] text-neutral-400'
                )}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
