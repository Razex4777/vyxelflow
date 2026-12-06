/**
 * Notification Visual Constants
 * Centralized icon, color, and style definitions for all notification types.
 */

import {
  MessageSquare,
  AlertTriangle,
  Zap,
  BarChart3,
  Settings,
  CreditCard,
  Brain,
  Reply,
  ThumbsDown,
  UserX,
  UserPlus,
  HeartPulse,
  CalendarDays,
  Sparkles,
  Hourglass,
  CalendarClock,
  CalendarX2,
  Gauge,
  type LucideIcon,
} from 'lucide-react';
import type {
  NotificationType,
  NotificationCategory,
  NotificationSeverity,
} from '../../../supabase/types/notifications.types';

// ─── Per-Type Icon Config ───────────────────────────────────

export interface NotificationIconConfig {
  icon: LucideIcon;
  color: string;       // Tailwind text color class
  bgColor: string;     // Tailwind background color class
  label: string;       // Human-readable label
}

export const NOTIFICATION_TYPE_ICONS: Record<NotificationType, NotificationIconConfig> = {
  // Messages
  new_message: {
    icon: MessageSquare,
    color: 'text-blue-400',
    bgColor: 'bg-blue-500/15',
    label: 'New Message',
  },
  new_user_first_message: {
    icon: UserPlus,
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/15',
    label: 'New User',
  },
  conversation_status_changed: {
    icon: CalendarDays,
    color: 'text-sky-400',
    bgColor: 'bg-sky-500/15',
    label: 'Status Changed',
  },

  // Protocols
  urgence_triggered: {
    icon: AlertTriangle,
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/15',
    label: 'Urgence Triggered',
  },
  comment_bridge_triggered: {
    icon: Reply,
    color: 'text-orange-400',
    bgColor: 'bg-orange-500/15',
    label: 'Comment Bridge',
  },
  negative_sentiment: {
    icon: ThumbsDown,
    color: 'text-rose-400',
    bgColor: 'bg-rose-500/15',
    label: 'Negative Sentiment',
  },

  // Tools
  tool_approval_needed: {
    icon: Zap,
    color: 'text-purple-400',
    bgColor: 'bg-purple-500/15',
    label: 'Tool Approval',
  },

  // Studio Calendar
  studio_post_awaiting_user: {
    icon: Hourglass,
    color: 'text-orange-300',
    bgColor: 'bg-orange-500/15',
    label: 'Awaiting Your Tap',
  },
  studio_post_published: {
    icon: Sparkles,
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/15',
    label: 'Post Published',
  },
  studio_post_failed: {
    icon: AlertTriangle,
    color: 'text-red-400',
    bgColor: 'bg-red-500/15',
    label: 'Post Failed',
  },

  // Insights
  anticipatory_soul_sent: {
    icon: Brain,
    color: 'text-violet-400',
    bgColor: 'bg-violet-500/15',
    label: 'Anticipatory Soul',
  },
  bot_health_alert: {
    icon: HeartPulse,
    color: 'text-red-400',
    bgColor: 'bg-red-500/15',
    label: 'Bot Health',
  },
  weekly_digest: {
    icon: CalendarDays,
    color: 'text-teal-400',
    bgColor: 'bg-teal-500/15',
    label: 'Weekly Digest',
  },

  // System
  user_blacklisted: {
    icon: UserX,
    color: 'text-red-400',
    bgColor: 'bg-red-500/15',
    label: 'User Blacklisted',
  },
  system: {
    icon: Settings,
    color: 'text-neutral-400',
    bgColor: 'bg-neutral-500/15',
    label: 'System',
  },

  // Billing
  subscription_activated: {
    icon: Sparkles,
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/15',
    label: 'Subscription Activated',
  },
  payment_pending: {
    icon: Hourglass,
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/15',
    label: 'Payment Pending',
  },
  subscription_expiring: {
    icon: CalendarClock,
    color: 'text-orange-400',
    bgColor: 'bg-orange-500/15',
    label: 'Expiring Soon',
  },
  subscription_expired: {
    icon: CalendarX2,
    color: 'text-red-400',
    bgColor: 'bg-red-500/15',
    label: 'Subscription Expired',
  },
  token_warning_80: {
    icon: Gauge,
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/15',
    label: 'Token Usage Warning',
  },
  token_warning_100: {
    icon: AlertTriangle,
    color: 'text-red-400',
    bgColor: 'bg-red-500/15',
    label: 'Token Limit Reached',
  },
};

// ─── Per-Category Icon Config ───────────────────────────────

export const CATEGORY_ICONS: Record<NotificationCategory, NotificationIconConfig> = {
  messages: {
    icon: MessageSquare,
    color: 'text-blue-400',
    bgColor: 'bg-blue-500/15',
    label: 'Messages',
  },
  protocols: {
    icon: AlertTriangle,
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/15',
    label: 'Protocols',
  },
  tools: {
    icon: Zap,
    color: 'text-purple-400',
    bgColor: 'bg-purple-500/15',
    label: 'Tools',
  },
  insights: {
    icon: BarChart3,
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/15',
    label: 'Insights',
  },
  system: {
    icon: Settings,
    color: 'text-neutral-400',
    bgColor: 'bg-neutral-500/15',
    label: 'System',
  },
  billing: {
    icon: CreditCard,
    color: 'text-cyan-400',
    bgColor: 'bg-cyan-500/15',
    label: 'Billing',
  },
};

// ─── Severity Styles ────────────────────────────────────────

export interface SeverityStyleConfig {
  border: string;       // Left border color
  bar: string;          // Solid bg color for the left severity bar indicator
  background: string;   // Subtle background tint
  badge: string;        // Badge / pill styling
  label: string;
}

export const SEVERITY_STYLES: Record<NotificationSeverity, SeverityStyleConfig> = {
  critical: {
    border: 'border-l-red-500',
    bar: 'bg-red-500',
    background: 'bg-red-500/5',
    badge: 'bg-red-500/20 text-red-400',
    label: 'Critical',
  },
  high: {
    border: 'border-l-amber-500',
    bar: 'bg-amber-500',
    background: 'bg-amber-500/5',
    badge: 'bg-amber-500/20 text-amber-400',
    label: 'High',
  },
  medium: {
    border: 'border-l-blue-500',
    bar: 'bg-blue-500',
    background: 'bg-blue-500/5',
    badge: 'bg-blue-500/20 text-blue-400',
    label: 'Medium',
  },
  low: {
    border: 'border-l-neutral-500',
    bar: 'bg-neutral-500',
    background: 'bg-neutral-500/5',
    badge: 'bg-neutral-500/20 text-neutral-400',
    label: 'Low',
  },
  info: {
    border: 'border-l-neutral-600',
    bar: 'bg-neutral-600',
    background: 'bg-neutral-600/5',
    badge: 'bg-neutral-600/20 text-neutral-400',
    label: 'Info',
  },
};

// ─── Helpers ────────────────────────────────────────────────

/** Resolve the best icon config: prefer per-type, fall back to category */
export function getNotificationIcon(
  type: NotificationType,
  category: NotificationCategory
): NotificationIconConfig {
  return NOTIFICATION_TYPE_ICONS[type] ?? CATEGORY_ICONS[category] ?? CATEGORY_ICONS.system;
}

/** Build the combined severity class string for a notification row */
export function getSeverityClasses(severity: NotificationSeverity): string {
  const style = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.info;
  return `${style.border} ${style.background}`;
}
