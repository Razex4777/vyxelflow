/**
 * GroupedNotificationRow — Collapsible sender group
 * Shows sender avatar + name + count, expands to reveal individual messages.
 * Auto-expands when it's the only group on screen.
 */

import { useState, useCallback, useEffect } from 'react';
import { ChevronDown, MessageSquare } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { NotificationRow } from './NotificationRow';
import type { SenderGroup, DateGroup, GroupedEntry } from '../utils/groupNotifications';
import type { Notification } from '../../../../../supabase/types/notifications.types';

interface GroupedNotificationRowProps {
  group: GroupedEntry;
  onMarkAsRead: (id: string) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
  isOnlyGroup?: boolean;
}

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function GroupedNotificationRow({ group, onMarkAsRead, onDismiss, isOnlyGroup }: GroupedNotificationRowProps) {
  const [isExpanded, setIsExpanded] = useState(isOnlyGroup ?? false);

  // Auto-expand when this becomes the only group
  useEffect(() => {
    if (isOnlyGroup) setIsExpanded(true);
  }, [isOnlyGroup]);

  if (group.type === 'single') {
    return <NotificationRow notification={group.notification} onMarkAsRead={onMarkAsRead} onDismiss={onDismiss} />;
  }

  if (group.type === 'date_group') {
    return (
      <div className="space-y-2 mt-4 first:mt-0">
        <h3 className="text-sm font-semibold text-neutral-400 px-1 border-b border-white/[0.04] pb-2">
          {group.dateLabel}
        </h3>
        <div className="space-y-1">
          {group.notifications.map((n) => (
            <NotificationRow key={n.id} notification={n} onMarkAsRead={onMarkAsRead} onDismiss={onDismiss} />
          ))}
        </div>
      </div>
    );
  }

  // Type is 'group' (SenderGroup)
  const hasUnread = group.unreadCount > 0;

  const toggleExpand = useCallback(() => {
    setIsExpanded((prev) => !prev);
  }, []);

  const handleGroupMarkAllRead = useCallback(async () => {
    try {
      await Promise.all(
        group.notifications
          .filter((n) => !n.is_read)
          .map((n) => onMarkAsRead(n.id))
      );
    } catch (err) {
      console.error('[GroupedNotificationRow] Mark all read failed:', err);
    }
  }, [group.notifications, onMarkAsRead]);

  const handleGroupDismissAll = useCallback(async () => {
    try {
      await Promise.all(
        group.notifications.map((n) => onDismiss(n.id))
      );
    } catch (err) {
      console.error('[GroupedNotificationRow] Dismiss all failed:', err);
    }
  }, [group.notifications, onDismiss]);

  const latest = group.latestNotification;

  return (
    <div className="space-y-1">
      {/* Collapsed header row */}
      <div
        onClick={toggleExpand}
        className={cn(
          'group relative flex items-center gap-3.5 rounded-xl border p-4 cursor-pointer transition-colors duration-150',
          hasUnread
            ? 'bg-[#13141a] border-white/[0.08] hover:bg-[#191a22]'
            : 'bg-transparent border-white/[0.04] hover:bg-white/[0.02] opacity-55 hover:opacity-85'
        )}
      >
        {/* Left severity bar */}
        {hasUnread && (
          <div className="absolute left-0 top-4 bottom-4 w-[3px] rounded-full bg-blue-500" />
        )}

        {/* Sender avatar */}
        <div className="flex-shrink-0 mt-0.5">
          {group.senderAvatar ? (
            <div className="relative">
              <img
                src={group.senderAvatar}
                alt={group.senderName || ''}
                className="h-10 w-10 rounded-full object-cover ring-2 ring-white/[0.08]"
              />
              <div className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 ring-2 ring-[#13141a]">
                <span className="text-[9px] font-bold text-white">{group.notifications.length}</span>
              </div>
            </div>
          ) : (
            <div className="relative">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15">
                <MessageSquare className="h-5 w-5 text-blue-400" />
              </div>
              <div className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 ring-2 ring-[#13141a]">
                <span className="text-[9px] font-bold text-white">{group.notifications.length}</span>
              </div>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className={cn('text-sm font-semibold leading-snug', hasUnread ? 'text-white' : 'text-neutral-400')}>
              {group.senderName || 'Unknown Sender'}
            </h4>
            {hasUnread && (
              <span className="h-2 w-2 flex-shrink-0 rounded-full bg-[#c5f04a]" />
            )}
            <span className={cn(
              'rounded-md px-1.5 py-0.5 text-[10px] font-bold',
              hasUnread ? 'bg-blue-500/20 text-blue-400' : 'bg-white/[0.06] text-neutral-500'
            )}>
              {group.notifications.length} message{group.notifications.length !== 1 ? 's' : ''}
            </span>
            {group.unreadCount > 0 && group.unreadCount < group.notifications.length && (
              <span className="rounded-md bg-[#c5f04a]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#c5f04a]">
                {group.unreadCount} new
              </span>
            )}
          </div>

          <p className={cn('text-sm leading-relaxed line-clamp-1', hasUnread ? 'text-neutral-400' : 'text-neutral-500')}>
            {latest.body}
          </p>

          <div className="flex items-center gap-2 pt-0.5 text-[11px] text-neutral-500">
            <span>{formatTimeAgo(latest.created_at)}</span>
            <span className="h-0.5 w-0.5 rounded-full bg-neutral-600" />
            <span>{isExpanded ? 'Click to collapse' : 'Click to expand'}</span>
          </div>
        </div>

        {/* Hover actions + expand chevron */}
        <div className="flex flex-shrink-0 items-center gap-1">
          {hasUnread && (
            <button
              onClick={(e) => { e.stopPropagation(); handleGroupMarkAllRead(); }}
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-[#c5f04a]/15 hover:text-[#c5f04a] opacity-0 group-hover:opacity-100 transition-all duration-100"
              title="Mark all as read"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); handleGroupDismissAll(); }}
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-500/15 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all duration-100"
            title="Dismiss all"
          >
            <span className="text-xs font-bold">Clear</span>
          </button>
          <ChevronDown
            className={cn(
              'h-5 w-5 text-neutral-500 transition-transform duration-200',
              isExpanded && 'rotate-180'
            )}
          />
        </div>
      </div>

      {/* Expanded messages */}
      {isExpanded && (
        <div className="ml-6 pl-4 border-l-2 border-white/[0.06] space-y-1.5">
          {group.notifications.map((n: Notification) => (
            <NotificationRow
              key={n.id}
              notification={n}
              onMarkAsRead={onMarkAsRead}
              onDismiss={onDismiss}
            />
          ))}
        </div>
      )}
    </div>
  );
}
