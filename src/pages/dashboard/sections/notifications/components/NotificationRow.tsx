/**
 * NotificationRow — Clean, high-contrast notification card
 * Solid colors, no blur, no glassmorphism. Lightweight CSS transitions only.
 *
 * Razex Xelite — actionable types (`tool_approval_needed`,
 * `studio_post_awaiting_user`) render the same Approve / Reject /
 * Publish / Skip buttons used in the bell so the full Notifications
 * page is feature-parity with the dropdown.
 */

import { useNavigate } from 'react-router-dom';
import { X, ExternalLink, Check } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { getNotificationIcon, SEVERITY_STYLES } from '../../../Notifications/constants';
import { NotificationActions } from '../../../Notifications/NotificationActions';
import type {
  Notification,
  NotificationType,
  NotificationCategory,
  NotificationSeverity,
} from '../../../../../supabase/types/notifications.types';

interface NotificationRowProps {
  notification: Notification;
  onMarkAsRead: (id: string) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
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
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function NotificationRow({ notification, onMarkAsRead, onDismiss }: NotificationRowProps) {
  const navigate = useNavigate();
  const severity = notification.severity as NotificationSeverity;
  const category = notification.category as NotificationCategory;
  const notificationType = notification.type as NotificationType;
  const iconConfig = getNotificationIcon(notificationType, category);
  const Icon = iconConfig.icon;
  const severityStyle = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.info;
  const isUnread = !notification.is_read;

  const handleClick = () => {
    if (isUnread) onMarkAsRead(notification.id);
    if (notification.action_url) navigate(notification.action_url);
  };

  // Razex Xelite — actionable rows expose inline buttons so the user
  // never has to leave the page to act on a queued approval.
  const isActionable =
    notification.type === 'tool_approval_needed' ||
    notification.type === 'studio_post_awaiting_user';
  const showActions = isActionable && !notification.is_dismissed;

  const handleResolved = (n: Notification) => {
    if (!n.is_read) onMarkAsRead(n.id);
    onDismiss(n.id);
  };

  return (
    <div
      onClick={handleClick}
      className={cn(
        'group relative flex items-start gap-3.5 rounded-xl border p-4 cursor-pointer transition-colors duration-150',
        isUnread
          ? 'bg-[#13141a] border-white/[0.08] hover:bg-[#191a22]'
          : 'bg-transparent border-white/[0.04] hover:bg-white/[0.02] opacity-55 hover:opacity-85'
      )}
    >
      {/* Left severity bar */}
      {isUnread && (
        <div className={cn('absolute left-0 top-4 bottom-4 w-[3px] rounded-full', severityStyle.bar ?? 'bg-neutral-600')} />
      )}

      {/* Avatar / Icon */}
      <div className="flex-shrink-0 mt-0.5">
        {notification.sender_avatar ? (
          <img
            src={notification.sender_avatar}
            alt={notification.sender_name || ''}
            className="h-10 w-10 rounded-full object-cover ring-2 ring-white/[0.08]"
          />
        ) : (
          <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl', iconConfig.bgColor)}>
            <Icon className={cn('h-5 w-5', iconConfig.color)} />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <h4 className={cn('text-sm font-semibold leading-snug', isUnread ? 'text-white' : 'text-neutral-400')}>
            {notification.title}
          </h4>
          {isUnread && (
            <span className="h-2 w-2 flex-shrink-0 rounded-full bg-[#c5f04a]" />
          )}
          {notification.group_count > 1 && (
            <span className="rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold text-neutral-300">
              x{notification.group_count}
            </span>
          )}
          <span className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider', severityStyle.badge)}>
            {severityStyle.label}
          </span>
        </div>

        <p className={cn('text-sm leading-relaxed line-clamp-2', isUnread ? 'text-neutral-400' : 'text-neutral-500')}>
          {notification.body}
        </p>

        {showActions && (
          <div className="pt-2 max-w-sm">
            <NotificationActions
              notification={notification}
              onResolved={handleResolved}
            />
          </div>
        )}

        {/* Result / Action ping section */}
        {notification.action_url && (
          <div className="flex items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#c5f04a]/10 px-2 py-0.5 text-[10px] font-bold text-[#c5f04a] uppercase tracking-wider">
              <span className="h-1.5 w-1.5 rounded-full bg-[#c5f04a] animate-pulse" />
              Result Available
            </span>
          </div>
        )}

        {/* Meta */}
        <div className="flex items-center gap-2 pt-0.5 text-[11px] text-neutral-500">
          <span>{formatTimeAgo(notification.created_at)}</span>
          {notification.sender_name && (
            <>
              <span className="h-0.5 w-0.5 rounded-full bg-neutral-600" />
              <span>{notification.sender_name}</span>
            </>
          )}
          {notification.action_url && (
            <>
              <span className="h-0.5 w-0.5 rounded-full bg-neutral-600" />
              <span className="flex items-center gap-1 text-[#c5f04a]/60 group-hover:text-[#c5f04a]">
                <ExternalLink className="h-3 w-3" />
                View
              </span>
            </>
          )}
        </div>
      </div>

      {/* Hover actions — CSS-only slide in */}
      <div className="flex flex-shrink-0 items-center gap-1 opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
        {isUnread && (
          <button
            onClick={(e) => { e.stopPropagation(); onMarkAsRead(notification.id); }}
            className="group relative rounded-lg p-1.5 text-neutral-500 hover:bg-[#c5f04a]/15 hover:text-[#c5f04a] active:scale-90 transition-all duration-100"
          >
            <Check className="h-4 w-4" />
            <span className="kb-tooltip kb-tooltip-bottom">Mark as read</span>
          </button>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); onDismiss(notification.id); }}
          className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-500/15 hover:text-red-400 active:scale-90 transition-all duration-100"
          title="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
