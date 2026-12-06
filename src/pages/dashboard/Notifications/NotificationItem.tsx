/**
 * Notification Item Component
 * Single notification row with severity styling and actions
 */

import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import type { Notification, NotificationSeverity, NotificationCategory, NotificationType } from '../../../supabase/types/notifications.types';
import { getNotificationIcon, getSeverityClasses } from './constants';
import { NotificationActions } from './NotificationActions';

interface NotificationItemProps {
  notification: Notification;
  onMarkAsRead: (id: string) => void;
  onDismiss: (id: string) => void;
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
  return date.toLocaleDateString();
}

export function NotificationItem({ notification, onMarkAsRead, onDismiss }: NotificationItemProps) {
  const navigate = useNavigate();
  const severity = notification.severity as NotificationSeverity;
  const category = notification.category as NotificationCategory;
  const notificationType = notification.type as NotificationType;
  const iconConfig = getNotificationIcon(notificationType, category);
  const IconComponent = iconConfig.icon;

  const handleClick = () => {
    if (!notification.is_read) {
      onMarkAsRead(notification.id);
    }
    if (notification.action_url) {
      navigate(notification.action_url);
    }
  };

  // Razex Xelite — for actionable types we render inline buttons inside
  // the row. The row click still navigates (the user can also tap the
  // body to open the calendar / inbox), but the buttons short-circuit
  // propagation so the user can act without leaving the dropdown.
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
      className={`
        relative p-4 border-l-4 cursor-pointer transition-all duration-200
        hover:bg-white/5 ${getSeverityClasses(severity)}
        ${!notification.is_read ? 'bg-white/[0.03]' : 'opacity-70'}
      `}
      onClick={handleClick}
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 mt-0.5">
          {notification.sender_avatar ? (
            <img
              src={notification.sender_avatar}
              alt=""
              className="w-8 h-8 rounded-full"
            />
          ) : (
            <div className={`w-8 h-8 rounded-full ${iconConfig.bgColor} flex items-center justify-center`}>
              <IconComponent className={`w-4 h-4 ${iconConfig.color}`} />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold text-white truncate">
              {notification.title}
            </h4>
            {!notification.is_read && (
              <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0 animate-pulse" />
            )}
            {notification.group_count > 1 && (
              <span className="text-xs bg-neutral-700 text-neutral-300 px-1.5 py-0.5 rounded">
                ×{notification.group_count}
              </span>
            )}
          </div>
          <p className={`text-sm text-neutral-400 mt-0.5 ${showActions ? 'line-clamp-2' : 'truncate'}`}>
            {notification.body}
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            {formatTimeAgo(notification.created_at)}
          </p>
          {showActions && (
            <NotificationActions
              notification={notification}
              onResolved={handleResolved}
            />
          )}
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onDismiss(notification.id);
          }}
          className="flex-shrink-0 p-1 rounded hover:bg-neutral-700 text-neutral-500 hover:text-white transition-colors"
          aria-label="Dismiss notification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
