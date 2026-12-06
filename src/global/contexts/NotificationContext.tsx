/**
 * Notification Context
 * Global state management for notifications
 */

import { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo, ReactNode } from 'react';
import { supabase } from '../../supabase/core/client';
import { notificationsService } from '../../supabase/notifications';
import { notificationSound } from '../../services/notification-sound';
import { useToast } from './ToastContext';
import { usePage } from './PageContext';
import type { Notification, NotificationPreferences, NotificationCategory } from '../../supabase/types/notifications.types';

interface NotificationContextType {
  notifications: Notification[];
  allNotifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  preferences: NotificationPreferences | null;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  dismiss: (id: string) => Promise<void>;
  dismissAll: () => Promise<void>;
  fetchMore: () => Promise<void>;
  hasMore: boolean;
  filterCategory: NotificationCategory | 'all';
  setFilterCategory: (cat: NotificationCategory | 'all') => void;
  updatePreferences: (updates: Partial<NotificationPreferences>) => Promise<void>;
  refresh: () => Promise<void>;
  error: string | null;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const toastApi = useToast();
  const { selectedPageId } = usePage();
  // allNotifications always holds ALL notifications (unfiltered) for sidebar counts
  const [allNotifications, setAllNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [filterCategory, setFilterCategory] = useState<NotificationCategory | 'all'>('all');
  const [error, setError] = useState<string | null>(null);

  const isInitialLoadRef = useRef(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const userRef = useRef<string | null>(null);
  const offsetRef = useRef(0);

  // Derive the displayed list from allNotifications + current filter
  const notifications = useMemo(() => {
    if (filterCategory === 'all') return allNotifications;
    return allNotifications.filter((n) => n.category === filterCategory);
  }, [allNotifications, filterCategory]);

  const PAGE_SIZE = 50;

  const fetchNotifications = useCallback(async (reset = false) => {
    try {
      const currentOffset = reset ? 0 : offsetRef.current;
      const data = await notificationsService.getNotifications({ limit: PAGE_SIZE, offset: currentOffset, pageId: selectedPageId || undefined });

      if (reset) {
        setAllNotifications(data);
        offsetRef.current = PAGE_SIZE;
      } else {
        // Deduplicate in case realtime already pushed some of these
        setAllNotifications(prev => {
          const existingIds = new Set(prev.map(n => n.id));
          const newItems = data.filter((n: Notification) => !existingIds.has(n.id));
          return [...prev, ...newItems];
        });
        offsetRef.current += PAGE_SIZE;
      }

      setHasMore(data.length === PAGE_SIZE);
      setError(null);
    } catch (err) {
      console.error('[NotificationContext] Error fetching notifications:', err);
      setError(err instanceof Error ? err.message : 'Error fetching notifications');
    }
  }, []);

  const fetchUnreadCount = useCallback(async () => {
    const count = await notificationsService.getUnreadCount(selectedPageId || undefined);
    setUnreadCount(count);
  }, [selectedPageId]);

  const fetchPreferences = useCallback(async () => {
    const prefs = await notificationsService.getPreferences();
    setPreferences(prefs);
  }, []);

  useEffect(() => {
    if (isInitialLoadRef.current) return;

    let cancelled = false;

    const init = async () => {
      try {
        setIsLoading(true);
        await Promise.all([
          fetchNotifications(true),
          fetchUnreadCount(),
          fetchPreferences()
        ]);

        notificationSound.preload();
      } catch (err) {
        console.error('[NotificationContext] Failed to initialize notifications:', err);
        setError(err instanceof Error ? err.message : 'Failed to initialize notifications');
      } finally {
        setIsLoading(false);
        if (!cancelled) {
          isInitialLoadRef.current = true;
        }
      }
    };
    init();

    return () => { cancelled = true; };
  }, [fetchNotifications, fetchUnreadCount, fetchPreferences]);

  // Re-fetch when selectedPageId changes (page switch)
  useEffect(() => {
    if (!isInitialLoadRef.current) return;
    // Reset state and re-fetch for the new page
    setAllNotifications([]);
    offsetRef.current = 0;
    setHasMore(true);
    fetchNotifications(true);
    fetchUnreadCount();
  }, [selectedPageId, fetchNotifications, fetchUnreadCount]);

  useEffect(() => {
    const setupRealtime = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        userRef.current = null;
        return;
      }
      userRef.current = user.id;

      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }

      intervalRef.current = setInterval(() => {
        if (!document.hidden && userRef.current) {
          fetchNotifications(true).catch((err) => {
            console.error('[NotificationContext] Error in polling interval:', err);
          });
        }
      }, 60000);

      const unsubscribe = notificationsService.subscribeToNotifications(user.id, (notification) => {
        setAllNotifications(prev => {
          if (prev.some(n => n.id === notification.id)) return prev;
          return [notification, ...prev];
        });
        setUnreadCount(prev => prev + 1);

        if (preferences?.sound_enabled && document.visibilityState === 'visible') {
          notificationSound.play();
        }

        // ── Surface as a toast ──
        // Razex Xelite — for actionable types (tool approvals + studio
        // posts awaiting the user's tap) we fire a persistent toast and
        // wire the action button to open the notification bell. The bell
        // dropdown then exposes inline Approve / Reject / Publish / Skip
        // buttons so the user never has to navigate to act.
        try {
          const isActionable =
            notification.type === 'tool_approval_needed' ||
            notification.type === 'studio_post_awaiting_user';

          if (isActionable) {
            toastApi.persistent(notification.title, {
              type: 'warning',
              detail: notification.body,
              action: {
                label: 'Review',
                onClick: () => {
                  // Open the bell — inline Approve / Reject / Publish /
                  // Skip buttons live inside each notification row.
                  setIsOpen(true);
                },
              },
            });
          } else {
            const sev = notification.severity;
            const tType: 'success' | 'error' | 'warning' | 'info' =
              sev === 'critical' ? 'error' :
              sev === 'high' ? 'warning' :
              sev === 'low' ? 'info' :
              'info';
            const duration = sev === 'critical' ? 10_000 : sev === 'high' ? 7_000 : 5_000;
            toastApi.toast(notification.title, {
              type: tType,
              detail: notification.body,
              duration,
              action: notification.action_url ? {
                label: 'Open',
                onClick: () => {
                  if (typeof window !== 'undefined' && notification.action_url) {
                    window.location.assign(notification.action_url);
                  }
                },
              } : undefined,
            });
          }
        } catch (toastErr) {
          // Non-fatal — log and continue. The notification still lives in the
          // database; the panel will pick it up on next refresh.
          console.warn('[NotificationContext] Failed to fire toast for notification:', toastErr);
        }
      }, selectedPageId || undefined);

      return unsubscribe;
    };

    let unsubscribe: (() => void) | undefined;
    setupRealtime().then(unsub => {
      unsubscribe = unsub;
    });

    return () => {
      if (unsubscribe) unsubscribe();
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [preferences?.sound_enabled, fetchNotifications, toastApi, selectedPageId]);

  const markAsRead = useCallback(async (id: string) => {
    await notificationsService.markAsRead(id);
    setAllNotifications(prev => {
      const notification = prev.find(n => n.id === id);
      if (notification && !notification.is_read) {
        setUnreadCount(c => Math.max(0, c - 1));
      }
      return prev.map(n => n.id === id ? { ...n, is_read: true } : n);
    });
  }, []);

  const markAllAsRead = useCallback(async () => {
    await notificationsService.markAllAsRead(selectedPageId || undefined);
    setAllNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }, [selectedPageId]);

  const dismiss = useCallback(async (id: string) => {
    await notificationsService.dismiss(id);
    setAllNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const dismissAll = useCallback(async () => {
    await notificationsService.dismissAll(selectedPageId || undefined);
    setAllNotifications([]);
  }, [selectedPageId]);

  const fetchMore = useCallback(async () => {
    if (!isLoading && hasMore) {
      await fetchNotifications(false);
    }
  }, [isLoading, hasMore, fetchNotifications]);

  const updatePreferences = useCallback(async (updates: Partial<NotificationPreferences>) => {
    const success = await notificationsService.updatePreferences(updates);
    if (!success) throw new Error('Failed to save notification preferences');

    setPreferences(prev => {
      if (prev) return { ...prev, ...updates };
      fetchPreferences();
      return prev;
    });
  }, [fetchPreferences]);

  /** Force-refresh notifications + unread count. Called after destructive
   *  operations like page deletion that wipe notifications server-side. */
  const refresh = useCallback(async () => {
    await Promise.all([
      fetchNotifications(true),
      fetchUnreadCount(),
    ]);
  }, [fetchNotifications, fetchUnreadCount]);

  const contextValue = useMemo(() => ({
    notifications,
    allNotifications,
    unreadCount,
    isLoading,
    preferences,
    isOpen,
    setIsOpen,
    markAsRead,
    markAllAsRead,
    dismiss,
    dismissAll,
    fetchMore,
    hasMore,
    filterCategory,
    setFilterCategory,
    updatePreferences,
    refresh,
    error
  }), [
    notifications, allNotifications, unreadCount, isLoading, preferences, isOpen,
    markAsRead, markAllAsRead, dismiss, dismissAll, fetchMore,
    hasMore, filterCategory, updatePreferences, refresh, error
  ]);

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
    </NotificationContext.Provider>
  );
}

export const useNotificationContext = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotificationContext must be within NotificationProvider');
  }
  return context;
};
