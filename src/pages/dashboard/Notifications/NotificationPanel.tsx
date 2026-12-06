/**
 * Notification Panel
 * Slide-down panel from navbar with notification list,
 * grouping dropdown, and drag-scrollable category tabs.
 */

import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCheck, Inbox, ChevronDown, Users, Calendar, List } from 'lucide-react';
import CrystalLoader from '../../../global/components/ui/CrystalLoader';
import { useNotifications } from '../../../hooks/useNotifications';
import { NotificationItem } from './NotificationItem';
import { NotificationCategoryTabs } from './NotificationCategoryTabs';
import { EmptyState } from './EmptyState';
import { cn } from '../../../utils/cn';

type GroupingMode = 'none' | 'sender' | 'date';

interface NotificationPanelProps {
  isOpen: boolean;
  onClose: () => void;
  bellRef?: React.RefObject<HTMLButtonElement>;
}

const GROUPING_OPTIONS: { value: GroupingMode; label: string; icon: React.ReactNode }[] = [
  { value: 'none', label: 'No grouping', icon: <List className="w-3.5 h-3.5" /> },
  { value: 'sender', label: 'By sender', icon: <Users className="w-3.5 h-3.5" /> },
  { value: 'date', label: 'By date', icon: <Calendar className="w-3.5 h-3.5" /> },
];

export function NotificationPanel({ isOpen, onClose, bellRef }: NotificationPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const {
    notifications,
    allNotifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    dismiss,
    fetchMore,
    hasMore,
    filterCategory,
    setFilterCategory,
  } = useNotifications();

  const [grouping, setGrouping] = useState<GroupingMode>('none');
  const [groupDropdownOpen, setGroupDropdownOpen] = useState(false);
  const groupDropdownRef = useRef<HTMLDivElement>(null);

  // Close panel on outside click / escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target as Node) &&
        bellRef?.current &&
        !bellRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose, bellRef]);

  // Close group dropdown on outside click
  useEffect(() => {
    if (!groupDropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (groupDropdownRef.current && !groupDropdownRef.current.contains(e.target as Node)) {
        setGroupDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [groupDropdownOpen]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0, messages: 0, protocols: 0, tools: 0, billing: 0, insights: 0, system: 0 };
    allNotifications.forEach((n) => {
      if (!n.is_read) {
        counts.all += 1;
        if (n.category) counts[n.category] = (counts[n.category] || 0) + 1;
      }
    });
    return counts;
  }, [allNotifications]);

  // ── Grouping logic ──
  const groupedNotifications = useMemo(() => {
    if (grouping === 'none') return null; // flat list

    if (grouping === 'sender') {
      const buckets = new Map<string, typeof notifications>();
      for (const n of notifications) {
        const key = n.sender_name || n.sender_psid || '__unknown__';
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key)!.push(n);
      }
      return Array.from(buckets.entries()).map(([label, items]) => ({
        label: label === '__unknown__' ? 'System' : label,
        items,
      }));
    }

    // date grouping
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStart = todayStart - 86_400_000;
    const weekStart = todayStart - 7 * 86_400_000;

    const buckets = new Map<string, typeof notifications>();
    for (const n of notifications) {
      const ts = new Date(n.created_at).getTime();
      let label = 'Older';
      if (ts >= todayStart) label = 'Today';
      else if (ts >= yesterdayStart) label = 'Yesterday';
      else if (ts >= weekStart) label = 'This Week';

      if (!buckets.has(label)) buckets.set(label, []);
      buckets.get(label)!.push(n);
    }
    return Array.from(buckets.entries()).map(([label, items]) => ({ label, items }));
  }, [notifications, grouping]);

  const selectedGroupOption = GROUPING_OPTIONS.find((o) => o.value === grouping)!;

  const handleGroupSelect = useCallback((mode: GroupingMode) => {
    setGrouping(mode);
    setGroupDropdownOpen(false);
  }, []);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Mobile backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="lg:hidden fixed inset-0 z-[99999] bg-black/60"
          />
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className={cn(
              "z-[100000] bg-[#141416] border border-neutral-800 rounded-xl shadow-2xl overflow-hidden",
              "fixed top-[54px] left-2 right-2 max-h-[75vh]",
              "sm:left-auto sm:right-2 sm:w-[380px]",
              "lg:absolute lg:right-0 lg:left-auto lg:top-full lg:mt-2 lg:w-[420px] lg:max-h-[70vh]"
            )}
          >
          {/* ── Sticky Header ── */}
          <div className="sticky top-0 bg-[#141416] border-b border-neutral-800 p-4 z-10">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-white">
                Notifications
                {unreadCount > 0 && (
                  <span className="ml-2 px-2 py-0.5 text-sm bg-blue-500 text-white rounded-full">
                    {unreadCount}
                  </span>
                )}
              </h2>

              <div className="flex items-center gap-2">
                {/* Group By Dropdown */}
                <div ref={groupDropdownRef} className="relative">
                  <button
                    onClick={() => setGroupDropdownOpen((p) => !p)}
                    className={cn(
                      'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 border',
                      grouping !== 'none'
                        ? 'bg-[#c5f04a]/[0.08] text-[#c5f04a] border-[#c5f04a]/[0.15]'
                        : 'text-neutral-400 border-neutral-700 hover:bg-white/[0.04] hover:text-neutral-200'
                    )}
                  >
                    {selectedGroupOption.icon}
                    <span className="hidden sm:inline">{selectedGroupOption.label}</span>
                    <ChevronDown className={cn('w-3 h-3 transition-transform', groupDropdownOpen && 'rotate-180')} />
                  </button>

                  <AnimatePresence>
                    {groupDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -4, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.95 }}
                        transition={{ duration: 0.1 }}
                        className="absolute right-0 top-full mt-1.5 w-40 bg-[#1c1c20] border border-neutral-700 rounded-lg shadow-xl z-50 overflow-hidden"
                      >
                        {GROUPING_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            onClick={() => handleGroupSelect(opt.value)}
                            className={cn(
                              'flex items-center gap-2 w-full px-3 py-2 text-xs font-medium transition-colors',
                              grouping === opt.value
                                ? 'bg-[#c5f04a]/[0.08] text-[#c5f04a]'
                                : 'text-neutral-400 hover:bg-white/[0.04] hover:text-white'
                            )}
                          >
                            {opt.icon}
                            {opt.label}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Mark all read */}
                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="flex items-center gap-1.5 text-sm text-neutral-400 hover:text-white transition-colors"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span className="hidden sm:inline">Mark all read</span>
                  </button>
                )}
              </div>
            </div>

            {/* Category Tabs (now with drag-to-scroll) */}
            <NotificationCategoryTabs
              activeCategory={filterCategory}
              onCategoryChange={setFilterCategory}
              counts={categoryCounts}
            />
          </div>

          {/* ── Notification List ── */}
          <div className="overflow-y-auto max-h-[calc(70vh-120px)]">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <CrystalLoader size={24} />
              </div>
            ) : notifications.length === 0 ? (
              <EmptyState />
            ) : groupedNotifications ? (
              /* Grouped view */
              <div className="divide-y divide-neutral-800/50">
                {groupedNotifications.map((group) => (
                  <div key={group.label}>
                    <div className="sticky top-0 bg-[#18181b] px-4 py-2 border-b border-neutral-800/30 z-[5]">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                        {group.label}
                      </span>
                      <span className="ml-2 text-[11px] text-neutral-600">
                        {group.items.length}
                      </span>
                    </div>
                    {group.items.map((notification) => (
                      <NotificationItem
                        key={notification.id}
                        notification={notification}
                        onMarkAsRead={markAsRead}
                        onDismiss={dismiss}
                      />
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              /* Flat view */
              <div className="divide-y divide-neutral-800">
                {notifications.map((notification) => (
                  <NotificationItem
                    key={notification.id}
                    notification={notification}
                    onMarkAsRead={markAsRead}
                    onDismiss={dismiss}
                  />
                ))}
              </div>
            )}

            {hasMore && !isLoading && notifications.length > 0 && (
              <div className="p-4 text-center">
                <button
                  onClick={fetchMore}
                  className="text-sm text-neutral-400 hover:text-white transition-colors"
                >
                  Load more
                </button>
              </div>
            )}
          </div>

          {/* Open Inbox footer */}
          <div className="sticky bottom-0 bg-[#141416] border-t border-neutral-800 p-3 z-10">
            <button
              onClick={() => {
                onClose();
                navigate('/dashboard/notifications');
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-[#c5f04a] hover:text-[#d4ff5a] bg-[#c5f04a]/[0.06] hover:bg-[#c5f04a]/[0.12] border border-[#c5f04a]/[0.1] hover:border-[#c5f04a]/[0.2] transition-all duration-200"
            >
              <Inbox className="w-4 h-4" />
              Open Inbox
            </button>
          </div>
        </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
