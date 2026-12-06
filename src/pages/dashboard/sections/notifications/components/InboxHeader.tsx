/**
 * InboxHeader — Solid gradient hero with stats cards & gradient buttons
 * Zero glassmorphism. Zero blur. Pure gradients.
 */

import { useMemo } from 'react';
import { Inbox, TrendingUp, Clock, CheckCheck, Trash2 } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import type { Notification } from '../../../../../supabase/types/notifications.types';

interface InboxHeaderProps {
  unreadCount: number;
  totalCount: number;
  notifications: Notification[];
  onMarkAllRead: () => void;
  onDismissAll: () => void;
  groupingMode: 'sender' | 'date' | 'none';
  onGroupingChange: (mode: 'sender' | 'date' | 'none') => void;
}

export function InboxHeader({
  unreadCount,
  totalCount,
  notifications,
  onMarkAllRead,
  onDismissAll,
  groupingMode,
  onGroupingChange,
}: InboxHeaderProps) {
  // Compute stats from live data
  const stats = useMemo(() => {
    const now = Date.now();
    const oneDayMs = 86_400_000;
    const todayCount = notifications.filter(
      (n) => now - new Date(n.created_at).getTime() < oneDayMs
    ).length;
    const criticalCount = notifications.filter(
      (n) => n.severity === 'critical' || n.severity === 'high'
    ).length;
    return { todayCount, criticalCount };
  }, [notifications]);

  return (
    <div className="space-y-4">
      {/* ── Title Row ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#c5f04a] to-[#8db832]">
            <Inbox className="h-5 w-5 text-[#0a0b0d]" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">Notification Inbox</h1>
            <p className="text-xs text-neutral-500">
              {unreadCount > 0 ? (
                <>
                  <span className="font-semibold text-[#c5f04a]">{unreadCount} unread</span>
                  {' '}of {totalCount}
                </>
              ) : (
                <>{totalCount} notification{totalCount !== 1 ? 's' : ''}</>
              )}
            </p>
          </div>
        </div>

        {/* Gradient action buttons & Dropdown */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative group">
            <select
              value={groupingMode}
              onChange={(e) => onGroupingChange(e.target.value as 'sender' | 'date' | 'none')}
              className="appearance-none bg-[#1e1f26] border border-white/[0.06] rounded-lg px-3.5 py-2 pr-8 text-xs font-semibold text-white outline-none cursor-pointer hover:border-white/[0.1] transition-colors focus:border-[#c5f04a]/50"
            >
              <option value="sender">Group by Sender</option>
              <option value="date">Group by Date</option>
              <option value="none">No Grouping</option>
            </select>
            <div className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none text-neutral-500 group-hover:text-white transition-colors">
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={onMarkAllRead}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#c5f04a] to-[#a8d435] px-3.5 py-2 text-xs font-bold text-[#0a0b0d] transition-transform hover:brightness-110 active:scale-[0.96]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
          {totalCount > 0 && (
            <button
              onClick={onDismissAll}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-red-600 to-red-500 px-3.5 py-2 text-xs font-bold text-white transition-transform hover:brightness-110 active:scale-[0.96]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Dismiss all
            </button>
          )}
        </div>
      </div>

      {/* ── Stats Cards ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total" value={totalCount} icon={<Inbox className="h-4 w-4" />} gradient="from-[#1e1f26] to-[#16171c]" />
        <StatCard label="Unread" value={unreadCount} icon={<Clock className="h-4 w-4" />} gradient="from-[#1a2410] to-[#16171c]" accent />
        <StatCard label="Today" value={stats.todayCount} icon={<TrendingUp className="h-4 w-4" />} gradient="from-[#1a1e2e] to-[#16171c]" />
        <StatCard
          label="Priority"
          value={stats.criticalCount}
          icon={<TrendingUp className="h-4 w-4" />}
          gradient="from-[#2a1a1a] to-[#16171c]"
          critical={stats.criticalCount > 0}
        />
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  gradient,
  accent,
  critical,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  gradient: string;
  accent?: boolean;
  critical?: boolean;
}) {
  return (
    <div className={cn('rounded-xl border border-white/[0.06] bg-gradient-to-br p-3.5', gradient)}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{label}</span>
        <span className={cn('text-neutral-500', accent && 'text-[#c5f04a]/60', critical && 'text-red-400/60')}>
          {icon}
        </span>
      </div>
      <span className={cn(
        'text-2xl font-bold tabular-nums',
        accent ? 'text-[#c5f04a]' : critical ? 'text-red-400' : 'text-white'
      )}>
        {value}
      </span>
    </div>
  );
}
