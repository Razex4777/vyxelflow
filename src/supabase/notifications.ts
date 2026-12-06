/**
 * Frontend Notification Service
 * Handles all client-side notification operations
 */

import { supabase } from './core/client';
import type { Notification, NotificationPreferences, GetNotificationsOptions } from './types/notifications.types';
import { PAGE_SCOPED_CATEGORIES } from './types/notifications.types';

export const notificationsService = {
  async getNotifications(options: GetNotificationsOptions = {}): Promise<Notification[]> {
    const { limit = 20, offset = 0, category, unreadOnly, pageId } = options;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    let query = (supabase as any)
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_dismissed', false)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (category) {
      query = query.eq('category', category);
    }

    if (unreadOnly) {
      query = query.eq('is_read', false);
    }

    // Page isolation: when pageId is provided, show page-scoped notifications
    // for that page PLUS global categories (billing, system).
    if (pageId) {
      if (category) {
        // Category filter is already applied above — if it's a page-scoped
        // category, also filter by page_id. If it's a global category, don't.
        if (PAGE_SCOPED_CATEGORIES.includes(category)) {
          query = query.eq('page_id', pageId);
        }
      } else {
        // No category filter — show page-scoped notifications for this page
        // OR global categories (billing, system with no page_id).
        query = query.or(`page_id.eq.${pageId},page_id.is.null,category.in.(billing,system)`);
      }
    }

    const { data, error } = await query;

    if (error) {
      console.error('[Notifications] Fetch error:', error);
      return [];
    }

    return (data as Notification[]) || [];
  },

  async getUnreadCount(pageId?: string): Promise<number> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return 0;

    let query = (supabase as any)
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_read', false)
      .eq('is_dismissed', false);

    if (pageId) {
      query = query.or(`page_id.eq.${pageId},page_id.is.null,category.in.(billing,system)`);
    }

    const { count, error } = await query;

    if (error) {
      console.error('[Notifications] Count error:', error);
      return 0;
    }

    return count || 0;
  },

  async markAsRead(notificationId: string): Promise<boolean> {
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (error) {
      console.error('[Notifications] Mark read error:', error);
      return false;
    }
    return true;
  },

  async markAllAsRead(pageId?: string): Promise<boolean> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    let query = (supabase as any)
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .eq('is_read', false);

    if (pageId) {
      query = query.or(`page_id.eq.${pageId},page_id.is.null,category.in.(billing,system)`);
    }

    const { error } = await query;

    if (error) {
      console.error('[Notifications] Mark all read error:', error);
      return false;
    }
    return true;
  },

  async dismiss(notificationId: string): Promise<boolean> {
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ is_dismissed: true })
      .eq('id', notificationId);

    if (error) {
      console.error('[Notifications] Dismiss error:', error);
      return false;
    }
    return true;
  },

  async dismissAll(pageId?: string): Promise<boolean> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    let query = (supabase as any)
      .from('notifications')
      .update({ is_dismissed: true })
      .eq('user_id', user.id)
      .eq('is_dismissed', false);

    if (pageId) {
      query = query.or(`page_id.eq.${pageId},page_id.is.null,category.in.(billing,system)`);
    }

    const { error } = await query;

    if (error) {
      console.error('[Notifications] Dismiss all error:', error);
      return false;
    }
    return true;
  },

  async getPreferences(): Promise<NotificationPreferences | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await (supabase as any)
      .from('notification_preferences')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      console.error('[Notifications] Preferences fetch error:', error);
      return null;
    }

    return data as NotificationPreferences | null;
  },

  async updatePreferences(updates: Partial<NotificationPreferences>): Promise<boolean> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { error } = await (supabase as any)
      .from('notification_preferences')
      .upsert({
        user_id: user.id,
        ...updates,
        updated_at: new Date().toISOString(),
      } as any, {
        onConflict: 'user_id',
      });

    if (error) {
      console.error('[Notifications] Preferences update error:', error);
      return false;
    }
    return true;
  },

  subscribeToNotifications(
    userId: string,
    onInsert: (notification: Notification) => void,
    pageId?: string
  ): () => void {
    const channel = supabase
      .channel(`realtime:public:notifications:${userId}${pageId ? `:${pageId}` : ''}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const notification = payload.new as Notification;
          // When pageId is provided, filter out page-scoped notifications
          // that belong to a different page. Global categories (billing, system)
          // and notifications without a page_id always pass through.
          if (pageId && notification.page_id && notification.page_id !== pageId) {
            const isGlobalCategory = notification.category === 'billing' || notification.category === 'system';
            if (!isGlobalCategory) return;
          }
          onInsert(notification);
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  },
};
