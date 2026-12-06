/**
 * Notification Types for Frontend
 */

export type NotificationType =
  | 'new_message'
  | 'urgence_triggered'
  | 'tool_approval_needed'
  | 'user_blacklisted'
  | 'anticipatory_soul_sent'
  | 'comment_bridge_triggered'
  | 'negative_sentiment'
  | 'conversation_status_changed'
  | 'new_user_first_message'
  | 'bot_health_alert'
  | 'weekly_digest'
  | 'system'
  | 'subscription_activated'
  | 'payment_pending'
  | 'subscription_expiring'
  | 'subscription_expired'
  | 'token_warning_80'
  | 'token_warning_100'
  // ─── Studio Calendar ───────────────────────────────────────────
  // Razex Xelite — surfaced inline in the bell with Publish / Skip
  // action buttons so the user never has to leave the dropdown to act.
  | 'studio_post_awaiting_user'
  | 'studio_post_published'
  | 'studio_post_failed'
  // ─── Director ───────────────────────────────────────────────
  // Razex Xelite — fired by edge-director sweep when a scheduled
  // review is flagged. Surfaces as an in-app toast + bell entry.
  | 'director_review_started';

export type NotificationCategory = 'messages' | 'protocols' | 'tools' | 'insights' | 'system' | 'billing';

export type NotificationSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface Notification {
  id: string;
  user_id: string;
  page_id: string | null;
  type: NotificationType;
  category: NotificationCategory;
  severity: NotificationSeverity;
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
  weekly_digest_day: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
  created_at: string;
  updated_at: string;
}

export interface GetNotificationsOptions {
  limit?: number;
  offset?: number;
  category?: NotificationCategory;
  unreadOnly?: boolean;
  /** When set, only returns notifications for this Facebook page (or global billing/system notifications). */
  pageId?: string;
}

/** Categories that are scoped per Facebook page */
export const PAGE_SCOPED_CATEGORIES: NotificationCategory[] = ['messages', 'protocols', 'tools', 'insights'];

/** Categories that are user-level (not page-scoped) */
export const GLOBAL_CATEGORIES: NotificationCategory[] = ['billing', 'system'];
