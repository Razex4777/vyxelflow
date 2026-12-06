/**
 * Notification Types Registry
 * Maps each notification type to its default template, category, severity, and behavior.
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
  | 'gap_raised'
  | 'gap_followup'
  | 'gap_sla_expired'
  | 'gap_answered';

export type NotificationCategory =
  | 'messages'
  | 'protocols'
  | 'tools'
  | 'insights'
  | 'system'
  | 'billing';

export type NotificationSeverity =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'info';

export interface NotificationTemplate {
  category: NotificationCategory;
  defaultSeverity: NotificationSeverity;
  shouldGroup: boolean;
  groupWindowSeconds: number;
  emailTemplateKey: string;
  titleTemplate: (data: Record<string, string>) => string;
  bodyTemplate: (data: Record<string, string>) => string;
  actionUrlBuilder: (data: Record<string, string>) => string;
}

export interface NotifyParams {
  type: NotificationType;
  userId: string;
  pageId?: string;
  title?: string;
  body?: string;
  severity?: NotificationSeverity;
  groupKey?: string;
  senderPsid?: string;
  senderName?: string;
  senderAvatar?: string;
  actionUrl?: string;
  actionData?: Record<string, unknown>;
  sendEmail?: boolean;
  templateData?: Record<string, string>;
}

export const NOTIFICATION_REGISTRY: Record<NotificationType, NotificationTemplate> = {
  new_message: {
    category: 'messages',
    defaultSeverity: 'info',
    shouldGroup: true,
    groupWindowSeconds: 60,
    emailTemplateKey: 'message',
    titleTemplate: (d) => `New message from ${d.senderName || 'Customer'}`,
    bodyTemplate: (d) => d.preview || 'You have a new message',
    actionUrlBuilder: (d) => `/dashboard/insights/facebook/inbox?psid=${d.psid || ''}`,
  },
  urgence_triggered: {
    category: 'protocols',
    defaultSeverity: 'critical',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'urgence',
    titleTemplate: (d) => d.title ? `🚨 ${d.title}` : 'Urgence Protocol Triggered',
    bodyTemplate: (d) => `${d.senderName || 'Customer'} needs human intervention: ${d.reason || 'Unknown'}`,
    actionUrlBuilder: (d) => d.ticketId ? `/dashboard/owner-inbox?tab=urgence&urgence=${d.ticketId}` : `/dashboard/owner-inbox?tab=urgence`,
  },
  tool_approval_needed: {
    category: 'tools',
    defaultSeverity: 'high',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'approval',
    titleTemplate: (d) => `Tool Approval Required: ${d.toolName || 'Unknown Tool'}`,
    bodyTemplate: (d) => `AI wants to use ${d.providerName || ''}/${d.toolName || ''}: "${d.aiReason || ''}"`,
    // Razex Xelite — clicking the row should still take the user to the
    // Messenger inbox so they can see the conversation context, but the
    // primary path is the inline Approve/Reject buttons in the bell.
    actionUrlBuilder: (d) => `/dashboard/insights/facebook/inbox?psid=${d.psid || ''}`,
  },
  user_blacklisted: {
    category: 'protocols',
    defaultSeverity: 'medium',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: () => 'User Auto-Blacklisted',
    bodyTemplate: (d) => `User ${d.senderName || d.psid || 'Unknown'} was blacklisted: ${d.reason || 'Policy violation'}`,
    actionUrlBuilder: () => '/dashboard/protocols',
  },
  anticipatory_soul_sent: {
    category: 'protocols',
    defaultSeverity: 'low',
    shouldGroup: true,
    groupWindowSeconds: 300,
    emailTemplateKey: 'system',
    titleTemplate: () => 'Follow-Up Sent',
    bodyTemplate: (d) => `Anticipatory Soul sent a follow-up to ${d.senderName || 'a customer'}`,
    actionUrlBuilder: (d) => `/dashboard/insights/facebook/inbox?psid=${d.psid || ''}`,
  },
  comment_bridge_triggered: {
    category: 'protocols',
    defaultSeverity: 'low',
    shouldGroup: true,
    groupWindowSeconds: 120,
    emailTemplateKey: 'system',
    titleTemplate: () => 'Comment Bridge Triggered',
    bodyTemplate: (d) => `A comment from ${d.senderName || 'a user'} matched keywords and triggered a private message`,
    actionUrlBuilder: () => '/dashboard/protocols',
  },
  negative_sentiment: {
    category: 'protocols',
    defaultSeverity: 'medium',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: () => 'Negative Sentiment Detected',
    bodyTemplate: (d) => `${d.senderName || 'A customer'} sent a message with negative sentiment`,
    actionUrlBuilder: (d) => `/dashboard/insights/facebook/inbox?psid=${d.psid || ''}`,
  },
  conversation_status_changed: {
    category: 'insights',
    defaultSeverity: 'info',
    shouldGroup: true,
    groupWindowSeconds: 300,
    emailTemplateKey: 'system',
    titleTemplate: (d) => `Conversation ${d.status || 'Updated'}`,
    bodyTemplate: (d) => `${d.senderName || 'A customer'}'s conversation status changed to ${d.status || 'unknown'}`,
    actionUrlBuilder: (d) => `/dashboard/insights/facebook/inbox?psid=${d.psid || ''}`,
  },
  new_user_first_message: {
    category: 'messages',
    defaultSeverity: 'info',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'message',
    titleTemplate: () => 'New Customer',
    bodyTemplate: (d) => `${d.senderName || 'A new user'} sent their first message`,
    actionUrlBuilder: (d) => `/dashboard/insights/facebook/inbox?psid=${d.psid || ''}`,
  },
  bot_health_alert: {
    category: 'system',
    defaultSeverity: 'high',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: () => 'Bot Health Alert',
    bodyTemplate: (d) => d.reason || 'Your bot may be experiencing issues',
    actionUrlBuilder: () => '/dashboard/overview',
  },
  weekly_digest: {
    category: 'insights',
    defaultSeverity: 'info',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'digest',
    titleTemplate: () => 'Weekly Performance Digest',
    bodyTemplate: () => 'Your weekly summary is ready to review',
    actionUrlBuilder: () => '/dashboard/overview',
  },
  system: {
    category: 'system',
    defaultSeverity: 'info',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: () => 'System Notification',
    bodyTemplate: (d) => d.message || 'You have a system notification',
    actionUrlBuilder: () => '/dashboard/overview',
  },
  subscription_activated: {
    category: 'billing',
    defaultSeverity: 'info',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'billing-success',
    titleTemplate: (d) => `Welcome to ${d.planName || 'Pro'}!`,
    bodyTemplate: (d) => `Your payment was successful. Enjoy your ${d.planName || 'Pro'} plan features. Auto-renew is enabled by default.`,
    actionUrlBuilder: () => '/dashboard/settings?tab=billing',
  },
  payment_pending: {
    category: 'billing',
    defaultSeverity: 'medium',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: (d) => `Complete your ${d.planName || ''} checkout`,
    bodyTemplate: (d) => `You started a checkout for the ${d.planName || ''} plan. Complete your payment to activate.`,
    actionUrlBuilder: () => '/dashboard/settings?tab=billing',
  },
  subscription_expiring: {
    category: 'billing',
    defaultSeverity: 'high',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'billing-expiry',
    titleTemplate: (d) => `Your ${d.planName || ''} plan expires in ${d.days || '5'} days`,
    bodyTemplate: (d) => `Your ${d.planName || ''} subscription expires on ${d.expiresAt || 'soon'}. Renew now to keep your features.`,
    actionUrlBuilder: () => '/dashboard/settings?tab=billing',
  },
  subscription_expired: {
    category: 'billing',
    defaultSeverity: 'high',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'billing-expiry',
    titleTemplate: (d) => `Your ${d.planName || ''} plan has expired`,
    bodyTemplate: () => "You've been moved to the free plan. Upgrade anytime to restore your features.",
    actionUrlBuilder: () => '/dashboard/settings?tab=billing',
  },
  token_warning_80: {
    category: 'billing',
    defaultSeverity: 'medium',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'billing-usage',
    titleTemplate: (d) => `Token Usage at ${d.percentage || '80'}%`,
    bodyTemplate: (d) => `You've used ${d.used || '?'} of ${d.limit || '?'} tokens this cycle. Consider upgrading or reducing usage.`,
    actionUrlBuilder: () => '/dashboard/overview',
  },
  token_warning_100: {
    category: 'billing',
    defaultSeverity: 'critical',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'billing-usage',
    titleTemplate: () => 'Token Limit Reached',
    bodyTemplate: (d) => `You've exhausted your monthly token limit (${d.used || '?'} / ${d.limit || '?'}). AI responses are now blocked until your cycle resets${d.resets ? ' on ' + d.resets : ''}.`,
    actionUrlBuilder: () => '/dashboard/settings?tab=billing',
  },

  // ── Owner Inbox / Ask-the-Owner lifecycle ──────────────────────────
  gap_raised: {
    category: 'protocols',
    defaultSeverity: 'high',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: () => '🧠 The AI needs your help to answer a customer',
    bodyTemplate: (d) => `${d.senderName || 'A customer'} asked something the AI doesn't know: "${d.question || ''}"`,
    actionUrlBuilder: (d) => `/dashboard/owner-inbox${d.gapId ? `?gap=${d.gapId}` : ''}`,
  },
  gap_followup: {
    category: 'protocols',
    defaultSeverity: 'high',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: () => '⏳ A waiting customer followed up',
    bodyTemplate: (d) => `${d.senderName || 'A customer'} is still waiting for an answer (${d.followUps || '1'} follow-up). They're getting impatient.`,
    actionUrlBuilder: (d) => `/dashboard/owner-inbox${d.gapId ? `?gap=${d.gapId}` : ''}`,
  },
  gap_sla_expired: {
    category: 'protocols',
    defaultSeverity: 'critical',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: () => '🕐 The AI took back over (you didn\'t answer in time)',
    bodyTemplate: (d) => `${d.senderName || 'A customer'}'s question went unanswered past your SLA, so the AI sent an honest fallback and resumed. Question: "${d.question || ''}"`,
    actionUrlBuilder: (d) => `/dashboard/owner-inbox${d.gapId ? `?gap=${d.gapId}` : ''}`,
  },
  gap_answered: {
    category: 'protocols',
    defaultSeverity: 'info',
    shouldGroup: false,
    groupWindowSeconds: 0,
    emailTemplateKey: 'system',
    titleTemplate: () => '✅ Answer delivered & learned',
    bodyTemplate: (d) => `Your answer was sent to ${d.senderName || 'the customer'} and saved to the AI's brain.`,
    actionUrlBuilder: (d) => `/dashboard/owner-inbox${d.gapId ? `?gap=${d.gapId}` : ''}`,
  },
};
