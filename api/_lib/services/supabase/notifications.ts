/**
 * Notification Database Service
 * Core engine for notification CRUD operations using service role client.
 */

import { getSupabaseClient } from './client.js';

// ─── Types ─────────────────────────────────────────────────────────
export interface NotificationRow {
  id: string;
  user_id: string;
  page_id: string | null;
  type: string;
  category: string;
  severity: string;
  title: string;
  body: string;
  group_key: string | null;
  group_count: number;
  is_read: boolean;
  read_at: string | null;
  is_dismissed: boolean;
  action_url: string | null;
  action_data: Record<string, unknown>;
  sender_psid: string | null;
  sender_name: string | null;
  sender_avatar: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateNotificationParams {
  userId: string;
  pageId?: string;
  type: string;
  category: string;
  severity?: string;
  title: string;
  body: string;
  groupKey?: string;
  actionUrl?: string;
  actionData?: Record<string, unknown>;
  senderPsid?: string;
  senderName?: string;
  senderAvatar?: string;
}

export interface NotificationPreferences {
  id: string;
  user_id: string;
  enabled: boolean;
  sound_enabled: boolean;
  email_enabled: boolean;
  in_app_messages: boolean;
  in_app_protocols: boolean;
  in_app_tools: boolean;
  in_app_insights: boolean;
  in_app_system: boolean;
  in_app_billing: boolean;
  email_messages: boolean;
  email_protocols: boolean;
  email_tools: boolean;
  email_insights: boolean;
  email_system: boolean;
  email_billing: boolean;
  dnd_enabled: boolean;
  dnd_until: string | null;
  weekly_digest_enabled: boolean;
  weekly_digest_day: string;
}

// ─── Create Notification ───────────────────────────────────────────
export async function createNotification(
  params: CreateNotificationParams
): Promise<NotificationRow | null> {
  try {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from('notifications')
      .insert({
        user_id: params.userId,
        page_id: params.pageId || null,
        type: params.type,
        category: params.category,
        severity: params.severity || 'info',
        title: params.title,
        body: params.body,
        group_key: params.groupKey || null,
        action_url: params.actionUrl || null,
        action_data: params.actionData || {},
        sender_psid: params.senderPsid || null,
        sender_name: params.senderName || null,
        sender_avatar: params.senderAvatar || null,
      })
      .select()
      .single();

    if (error) {
      console.error('[Notifications] Failed to create notification:', error.message);
      return null;
    }

    return data as NotificationRow;
  } catch (err) {
    console.error('[Notifications] Error creating notification:', err);
    return null;
  }
}

// ─── Create Grouped Notification ───────────────────────────────────
export async function createGroupedNotification(
  params: CreateNotificationParams,
  windowSeconds: number = 60
): Promise<NotificationRow | null> {
  if (!params.groupKey) {
    return createNotification(params);
  }

  try {
    const supabase = getSupabaseClient();
    const windowStart = new Date(Date.now() - windowSeconds * 1000).toISOString();

    // Check for existing notification within the grouping window
    const { data: existing } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', params.userId)
      .eq('group_key', params.groupKey)
      .eq('is_read', false)
      .gte('created_at', windowStart)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      // Update existing: increment count, update body dynamically based on type
      const newCount = (existing.group_count || 1) + 1;
      let updatedBody: string;
      switch (params.category) {
        case 'messages':
          updatedBody = `${params.senderName || 'Customer'} sent ${newCount} messages`;
          break;
        case 'protocols':
          updatedBody = `${newCount} protocol events triggered`;
          break;
        case 'tools':
          updatedBody = `${newCount} tool actions completed`;
          break;
        default:
          updatedBody = `${newCount} notifications grouped`;
      }

      const { data: updated, error } = await supabase
        .from('notifications')
        .update({
          group_count: newCount,
          body: updatedBody,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .select()
        .single();

      if (error) {
        console.error('[Notifications] Failed to update grouped notification:', error.message);
        return null;
      }

      return updated as NotificationRow;
    }

    // No existing group — create fresh
    return createNotification(params);
  } catch (err) {
    console.error('[Notifications] Error in grouped notification:', err);
    // Return null instead of creating duplicate via fallback createNotification
    return null;
  }
}

// ─── User Preferences ──────────────────────────────────────────────
export async function getUserPreferences(
  userId: string
): Promise<NotificationPreferences | null> {
  try {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      console.error('[Notifications] Failed to fetch preferences:', error.message);
      return null;
    }

    return (data as NotificationPreferences) || null;
  } catch (err) {
    console.error('[Notifications] Error fetching preferences:', err);
    return null;
  }
}

// ─── Preference Checks ────────────────────────────────────────────
export async function shouldNotify(
  userId: string,
  category: string,
  channel: 'in_app' | 'email' = 'in_app'
): Promise<boolean> {
  const prefs = await getUserPreferences(userId);
  if (!prefs) return true; // Default: allow notifications if no prefs row

  if (!prefs.enabled) return false;

  // Check DND
  if (prefs.dnd_enabled) {
    if (!prefs.dnd_until) return false; // Indefinite DND
    if (new Date(prefs.dnd_until) > new Date()) return false; // DND still active
  }

  const key = `${channel}_${category}` as keyof NotificationPreferences;
  const value = prefs[key];
  return typeof value === 'boolean' ? value : true;
}

export async function shouldSendEmail(
  userId: string,
  category: string
): Promise<boolean> {
  const prefs = await getUserPreferences(userId);
  if (!prefs) return category !== 'messages'; // Default: email off for messages

  if (!prefs.enabled || !prefs.email_enabled) return false;

  const key = `email_${category}` as keyof NotificationPreferences;
  const value = prefs[key];
  return typeof value === 'boolean' ? value : true;
}

// ─── Mark as Read ──────────────────────────────────────────────────
export async function markAsRead(notificationId: string): Promise<boolean> {
  try {
    const supabase = getSupabaseClient();

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (error) {
      console.error('[Notifications] Failed to mark as read:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Notifications] Error marking as read:', err);
    return false;
  }
}

export async function markAllAsRead(userId: string): Promise<boolean> {
  try {
    const supabase = getSupabaseClient();

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) {
      console.error('[Notifications] Failed to mark all as read:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Notifications] Error marking all as read:', err);
    return false;
  }
}

// ─── Dismiss ───────────────────────────────────────────────────────
export async function dismissNotification(notificationId: string): Promise<boolean> {
  try {
    const supabase = getSupabaseClient();

    const { error } = await supabase
      .from('notifications')
      .update({ is_dismissed: true })
      .eq('id', notificationId);

    if (error) {
      console.error('[Notifications] Failed to dismiss:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Notifications] Error dismissing:', err);
    return false;
  }
}

export async function dismissAll(userId: string): Promise<boolean> {
  try {
    const supabase = getSupabaseClient();

    const { error } = await supabase
      .from('notifications')
      .update({ is_dismissed: true })
      .eq('user_id', userId)
      .eq('is_dismissed', false);

    if (error) {
      console.error('[Notifications] Failed to dismiss all:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Notifications] Error dismissing all:', err);
    return false;
  }
}

// ─── Counts & Queries ──────────────────────────────────────────────
export async function getUnreadCount(userId: string): Promise<number> {
  try {
    const supabase = getSupabaseClient();

    const { count, error } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false)
      .eq('is_dismissed', false);

    if (error) {
      console.error('[Notifications] Failed to get unread count:', error.message);
      return 0;
    }
    return count || 0;
  } catch (err) {
    console.error('[Notifications] Error getting unread count:', err);
    return 0;
  }
}

export async function getNotifications(
  userId: string,
  options: {
    limit?: number;
    offset?: number;
    category?: string;
    unreadOnly?: boolean;
  } = {}
): Promise<NotificationRow[]> {
  try {
    const supabase = getSupabaseClient();
    const { limit = 20, offset = 0, category, unreadOnly } = options;

    let query = supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .eq('is_dismissed', false)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (category) {
      query = query.eq('category', category);
    }

    if (unreadOnly) {
      query = query.eq('is_read', false);
    }

    const { data, error } = await query;

    if (error) {
      console.error('[Notifications] Failed to fetch notifications:', error.message);
      return [];
    }

    return (data as NotificationRow[]) || [];
  } catch (err) {
    console.error('[Notifications] Error fetching notifications:', err);
    return [];
  }
}

// ─── Auto-Cleanup (oldest beyond 500 per user) ────────────────────
export async function cleanupOldNotifications(
  userId: string,
  maxCount: number = 500
): Promise<void> {
  try {
    const supabase = getSupabaseClient();

    const { count } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (!count || count <= maxCount) return;

    // Get the ID of the Nth notification (boundary)
    const { data: boundary } = await supabase
      .from('notifications')
      .select('created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(maxCount - 1, maxCount - 1)
      .single();

    if (!boundary) return;

    const { error: deleteError } = await supabase
      .from('notifications')
      .delete()
      .eq('user_id', userId)
      .lt('created_at', boundary.created_at);

    if (deleteError) {
      console.error(`[Notifications] Failed to cleanup old notifications for user ${userId}:`, deleteError);
      return;
    }

    console.log(`[Notifications] Cleaned up old notifications for user ${userId}`);
  } catch (err) {
    console.error('[Notifications] Error cleaning up:', err);
  }
}
