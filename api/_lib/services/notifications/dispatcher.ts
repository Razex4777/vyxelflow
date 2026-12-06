/**
 * Notification Dispatcher
 * Orchestrates: check preferences → create DB row → trigger email (if enabled)
 */

import {
  createNotification,
  createGroupedNotification,
  shouldNotify,
  shouldSendEmail,
  cleanupOldNotifications,
} from '../supabase/notifications.js';
import { getSupabaseClient } from '../supabase/client.js';
import {
  NOTIFICATION_REGISTRY,
  type NotifyParams,
  type NotificationType,
} from './types.js';

/**
 * Main entry point for dispatching notifications.
 * Called from all backend event sources.
 */
export async function notify(params: NotifyParams): Promise<void> {
  try {
    const registry = NOTIFICATION_REGISTRY[params.type];
    if (!registry) {
      console.warn(`[Dispatcher] Unknown notification type: ${params.type}`);
      return;
    }

    const templateData = params.templateData || {};

    // Resolve title and body from templates or overrides
    const title = params.title || registry.titleTemplate(templateData);
    const body = params.body || registry.bodyTemplate(templateData);
    const severity = params.severity || registry.defaultSeverity;
    const actionUrl = params.actionUrl || registry.actionUrlBuilder(templateData);

    // Check if user wants in-app notifications for this category
    const shouldSendInApp = await shouldNotify(params.userId, registry.category, 'in_app');

    if (shouldSendInApp) {
      const notificationParams = {
        userId: params.userId,
        pageId: params.pageId,
        type: params.type,
        category: registry.category,
        severity,
        title,
        body,
        groupKey: params.groupKey,
        actionUrl,
        actionData: params.actionData,
        senderPsid: params.senderPsid,
        senderName: params.senderName,
        senderAvatar: params.senderAvatar,
      };

      if (registry.shouldGroup && params.groupKey) {
        await createGroupedNotification(notificationParams, registry.groupWindowSeconds);
      } else {
        await createNotification(notificationParams);
      }

      // Auto-cleanup if user has too many notifications (fire-and-forget)
      cleanupOldNotifications(params.userId, 500).catch(() => {});
    }

    // Check if we should send an email
    const shouldEmail = params.sendEmail === true ||
      (params.sendEmail !== false && await shouldSendEmail(params.userId, registry.category));

    if (shouldEmail) {
      await dispatchEmail(params, title, body, actionUrl, registry.emailTemplateKey);
    }
  } catch (err) {
    console.error('[Dispatcher] Error dispatching notification:', err);
  }
}

/**
 * Fire-and-forget email dispatch via send-notification-email Edge Function.
 */
async function dispatchEmail(
  params: NotifyParams,
  title: string,
  body: string,
  actionUrl: string,
  templateKey: string
): Promise<void> {
  try {
    // Resolve user email from profiles
    const supabase = getSupabaseClient();
    const { data: profile } = await supabase
      .from('profiles')
      .select('email')
      .eq('id', params.userId)
      .single();

    if (!profile?.email) {
      console.warn('[Dispatcher] No email found for user:', params.userId);
      return;
    }

    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      console.warn('[Dispatcher] Missing Supabase URL or service key for email dispatch');
      return;
    }

    // Fire and forget
    fetch(`${supabaseUrl}/functions/v1/send-notification-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        user_email: profile.email,
        notification_type: params.type,
        template_key: templateKey,
        title,
        body,
        action_url: `https://vyxel-dz.com${actionUrl}`,
        extra_data: {
          sender_name: params.senderName,
          sender_psid: params.senderPsid,
          page_id: params.pageId,
          severity: params.severity,
          ...params.actionData,
        },
      }),
    }).catch(err => {
      console.error('[Dispatcher] Failed to dispatch email:', err);
    });
  } catch (err) {
    console.error('[Dispatcher] Error preparing email dispatch:', err);
  }
}

/**
 * Convenience helper: resolve page owner userId from pageId.
 */
export async function getPageOwnerId(pageId: string): Promise<string | null> {
  try {
    const supabase = getSupabaseClient();
    const { data } = await supabase
      .from('facebook_pages')
      .select('user_id')
      .eq('page_id', pageId)
      .maybeSingle();

    return data?.user_id || null;
  } catch {
    return null;
  }
}

export { type NotifyParams, type NotificationType } from './types.js';
