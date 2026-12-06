/**
 * useNotifications Hook
 * Clean hook interface wrapping the NotificationContext
 */

import { useNotificationContext } from '../global/contexts/NotificationContext';

export function useNotifications() {
  const context = useNotificationContext();
  return {
    notifications: context.notifications,
    allNotifications: context.allNotifications,
    unreadCount: context.unreadCount,
    isLoading: context.isLoading,
    preferences: context.preferences,
    isOpen: context.isOpen,
    setIsOpen: context.setIsOpen,
    markAsRead: context.markAsRead,
    markAllAsRead: context.markAllAsRead,
    dismiss: context.dismiss,
    dismissAll: context.dismissAll,
    fetchMore: context.fetchMore,
    hasMore: context.hasMore,
    filterCategory: context.filterCategory,
    setFilterCategory: context.setFilterCategory,
    updatePreferences: context.updatePreferences,
    refresh: context.refresh,
    error: context.error,
  };
}
