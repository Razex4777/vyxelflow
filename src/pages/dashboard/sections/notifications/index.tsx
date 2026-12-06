/**
 * NotificationInbox — Full-page split layout
 * Zero glassmorphism. Gradient buttons. Feature-rich. Lightweight.
 * Removed all heavy framer-motion (AnimatePresence, layout) to eliminate lag.
 */

import React, { useMemo, useState, useCallback } from 'react';
import {
  Search, Bell, MessageSquare, AlertTriangle, Zap, BarChart3, CreditCard,
  Filter, ArrowDown, Activity,
} from 'lucide-react';
import { useNotifications } from '../../../../hooks/useNotifications';
import { EmptyState } from '../../Notifications/EmptyState';
import CrystalLoader from '../../../../global/components/ui/CrystalLoader';
import { InboxHeader } from './components/InboxHeader';
import { NotificationRow } from './components/NotificationRow';
import { GroupedNotificationRow } from './components/GroupedNotificationRow';
import { groupNotifications, groupNotificationsByDate } from './utils/groupNotifications';
import { cn } from '../../../../utils/cn';
import type { NotificationCategory } from '../../../../supabase/types/notifications.types';
import { useRef } from 'react';

// ── Category sidebar tabs ──
const CATEGORY_TABS: { id: NotificationCategory | 'all'; label: string; icon: React.ReactNode }[] = [
  { id: 'all', label: 'All', icon: <Bell className="w-4 h-4" /> },
  { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
  { id: 'protocols', label: 'Protocols', icon: <AlertTriangle className="w-4 h-4" /> },
  { id: 'tools', label: 'Tools', icon: <Zap className="w-4 h-4" /> },
  { id: 'billing', label: 'Billing', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'insights', label: 'Insights', icon: <BarChart3 className="w-4 h-4" /> },
];

const NotificationInbox = () => {
  const {
    notifications,
    allNotifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    dismiss,
    dismissAll,
    fetchMore,
    hasMore,
    filterCategory,
    setFilterCategory,
  } = useNotifications();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [groupingMode, setGroupingMode] = useState<'sender' | 'date' | 'none'>('sender');

  // Drag-to-scroll state for tabs
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (!scrollRef.current) return;
    setIsDragging(true);
    setStartX(e.pageX - scrollRef.current.offsetLeft);
    setScrollLeft(scrollRef.current.scrollLeft);
  }, []);

  const onMouseLeaveOrUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging || !scrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - startX) * 2; // scroll speed multiplier
    scrollRef.current.scrollLeft = scrollLeft - walk;
  }, [isDragging, startX, scrollLeft]);

  const filteredNotifications = useMemo(() => {
    if (!searchQuery.trim()) return notifications;
    const q = searchQuery.toLowerCase();
    return notifications.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        (n.sender_name && n.sender_name.toLowerCase().includes(q))
    );
  }, [notifications, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: unreadCount, messages: 0, protocols: 0,
      tools: 0, billing: 0, insights: 0, system: 0,
    };
    allNotifications.forEach((n) => {
      if (n.category && !n.is_read) {
        counts[n.category] = (counts[n.category] || 0) + 1;
      }
    });
    return counts;
  }, [allNotifications, unreadCount]);

  // Recent ping — most recent unread notification's category
  const recentPing = useMemo(() => {
    const latest = allNotifications.find((n) => !n.is_read);
    return latest ? latest.category : null;
  }, [allNotifications]);

  // Sender-based or Date-based grouping
  const groupedEntries = useMemo(() => {
    if (groupingMode === 'sender') return groupNotifications(filteredNotifications);
    if (groupingMode === 'date') return groupNotificationsByDate(filteredNotifications);
    return filteredNotifications.map(n => ({ type: 'single' as const, notification: n }));
  }, [filteredNotifications, groupingMode]);

  const handleClearSearch = useCallback(() => setSearchQuery(''), []);

  return (
    <div className="w-full mx-auto px-4 pb-12 sm:px-6 lg:px-8 xl:px-10">
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 mt-2">

        {/* ═══════════════════════════════════════════════════════
            LEFT SIDEBAR — Filters, Search, Activity Feed
        ═══════════════════════════════════════════════════════ */}
        <div className="w-full lg:w-72 xl:w-80 flex-shrink-0 space-y-5 lg:sticky lg:top-4 self-start">

          {/* Search */}
          <div className="relative">
            <Search
              className={cn(
                'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors duration-150',
                searchFocused ? 'text-[#c5f04a]' : 'text-neutral-500'
              )}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="Search notifications..."
              className={cn(
                'w-full rounded-xl border py-3 pl-10 pr-4 text-sm font-medium text-white outline-none transition-colors duration-150 placeholder:text-neutral-600',
                'bg-[#121318]',
                searchFocused
                  ? 'border-[#c5f04a]/30'
                  : 'border-white/[0.06] hover:border-white/[0.1]'
              )}
            />
          </div>

          {/* Category Filters */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 px-1 pb-2">
              <Filter className="h-3.5 w-3.5 text-neutral-500" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Categories</span>
            </div>
            <div
              ref={scrollRef}
              onMouseDown={onMouseDown}
              onMouseLeave={onMouseLeaveOrUp}
              onMouseUp={onMouseLeaveOrUp}
              onMouseMove={onMouseMove}
              className={cn(
                "flex overflow-x-auto lg:flex-col gap-1 scrollbar-hide pb-2 lg:pb-0",
                isDragging ? "cursor-grabbing" : "cursor-grab lg:cursor-auto"
              )}
            >
              {CATEGORY_TABS.map((tab) => {
                const isActive = filterCategory === tab.id;
                const count = categoryCounts[tab.id] ?? 0;
                const hasPing = recentPing === tab.id;

                return (
                  <button
                    key={tab.id}
                    onClick={() => setFilterCategory(tab.id)}
                    className={cn(
                      'flex items-center justify-between gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-100',
                      isActive
                        ? 'bg-gradient-to-r from-[#c5f04a]/15 to-[#c5f04a]/5 text-[#c5f04a]'
                        : 'text-neutral-400 hover:bg-white/[0.04] hover:text-neutral-200'
                    )}
                    draggable={false} // prevent default browser drag
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={cn(isActive ? 'text-[#c5f04a]' : 'text-neutral-500')}>
                        {tab.icon}
                      </span>
                      <span>{tab.label}</span>
                      {/* Live ping indicator */}
                      {hasPing && !isActive && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#c5f04a] animate-pulse" />
                      )}
                    </div>
                    {count > 0 && (
                      <span className={cn(
                        'flex items-center justify-center min-w-[20px] h-5 rounded-md px-1.5 text-[10px] font-bold',
                        isActive
                          ? 'bg-[#c5f04a]/20 text-[#c5f04a]'
                          : 'bg-white/[0.06] text-neutral-400'
                      )}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Activity Summary — "Result Ping" section */}
          <div className="hidden lg:block rounded-xl border border-white/[0.06] bg-gradient-to-br from-[#16171c] to-[#111214] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#c5f04a]" />
              <span className="text-xs font-bold text-white uppercase tracking-wider">Activity</span>
            </div>
            <div className="space-y-2">
              {allNotifications.length > 0 ? (
                <>
                  <ActivityRow
                    label="Messages today"
                    value={allNotifications.filter((n) => n.category === 'messages' && Date.now() - new Date(n.created_at).getTime() < 86_400_000).length}
                    color="text-blue-400"
                  />
                  <ActivityRow
                    label="Protocol triggers"
                    value={allNotifications.filter((n) => n.category === 'protocols').length}
                    color="text-amber-400"
                  />
                  <ActivityRow
                    label="Tool requests"
                    value={allNotifications.filter((n) => n.category === 'tools').length}
                    color="text-purple-400"
                  />
                  <ActivityRow
                    label="Read rate"
                    value={allNotifications.length > 0
                      ? `${Math.round((allNotifications.filter((n) => n.is_read).length / allNotifications.length) * 100)}%`
                      : '0%'}
                    color="text-emerald-400"
                  />
                </>
              ) : (
                <p className="text-xs text-neutral-500">No activity yet</p>
              )}
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════
            RIGHT CONTENT — Header + Notification List
        ═══════════════════════════════════════════════════════ */}
        <div className="flex-1 min-w-0 space-y-5">
          {/* Inbox Header with Stats & Actions */}
          <InboxHeader
            unreadCount={unreadCount}
            totalCount={allNotifications.length}
            notifications={allNotifications}
            onMarkAllRead={markAllAsRead}
            onDismissAll={dismissAll}
            groupingMode={groupingMode}
            onGroupingChange={setGroupingMode}
          />

          {/* Notification List */}
          {isLoading ? (
            <div className="flex items-center justify-center py-24">
              <CrystalLoader size={36} />
            </div>
          ) : filteredNotifications.length === 0 ? (
            searchQuery.trim() ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <Search className="h-8 w-8 text-neutral-600 mb-3" />
                <p className="text-sm font-medium text-neutral-400">
                  No results for "<span className="text-white">{searchQuery}</span>"
                </p>
                <button
                  onClick={handleClearSearch}
                  className="mt-3 rounded-lg bg-gradient-to-r from-[#c5f04a] to-[#a8d435] px-4 py-2 text-xs font-bold text-[#0a0b0d] hover:brightness-110 active:scale-[0.96] transition-transform"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <EmptyState />
            )
          ) : (
            <div className="space-y-2">
              {groupedEntries.map((entry, idx) =>
                entry.type === 'single' ? (
                  <NotificationRow
                    key={entry.notification.id}
                    notification={entry.notification}
                    onMarkAsRead={markAsRead}
                    onDismiss={dismiss}
                  />
                ) : (
                  <GroupedNotificationRow
                    key={entry.type === 'date_group' ? `date-${entry.dateLabel}` : `group-${(entry as any).senderKey}`}
                    group={entry}
                    onMarkAsRead={markAsRead}
                    onDismiss={dismiss}
                    isOnlyGroup={groupedEntries.length === 1}
                  />
                )
              )}

              {/* Load more — only show when there's genuinely more data AND enough visible content to justify pagination */}
              {hasMore && !searchQuery.trim() && filteredNotifications.length >= 5 && (
                <div className="flex justify-center pt-6 pb-2">
                  <button
                    onClick={fetchMore}
                    className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-gradient-to-r from-[#1e1f26] to-[#16171c] px-6 py-2.5 text-sm font-semibold text-neutral-300 hover:text-white hover:border-white/[0.12] transition-colors duration-150 active:scale-[0.97]"
                  >
                    <ArrowDown className="h-4 w-4" />
                    Load older notifications
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/** Mini activity stat row for the sidebar */
function ActivityRow({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[11px] text-neutral-500">{label}</span>
      <span className={cn('text-xs font-bold tabular-nums', color)}>{value}</span>
    </div>
  );
}

export default NotificationInbox;
