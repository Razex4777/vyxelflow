/**
 * groupNotifications — Sender-based grouping for message notifications
 * Groups `new_message` notifications by sender_psid (fallback: sender_name).
 * A group forms when 2+ unread messages from the same sender exist in sequence.
 */

import type { Notification } from '../../../../../supabase/types/notifications.types';

export interface NotificationGroup {
  type: 'single';
  notification: Notification;
}

export interface SenderGroup {
  type: 'group';
  senderKey: string;
  senderName: string | null;
  senderAvatar: string | null;
  notifications: Notification[];
  latestNotification: Notification;
  unreadCount: number;
}

export type GroupedEntry = NotificationGroup | SenderGroup | DateGroup;

export interface DateGroup {
  type: 'date_group';
  dateLabel: string;
  notifications: Notification[];
}

/**
 * Groups message-type notifications by sender. Non-message notifications
 * pass through untouched. Only consecutive messages from the same sender
 * are grouped (preserves chronological order).
 */
export function groupNotifications(notifications: Notification[]): GroupedEntry[] {
  const entries: GroupedEntry[] = [];
  const senderBuckets = new Map<string, Notification[]>();

  // First pass: collect all `new_message` notifications keyed by sender
  const messageIndices = new Set<number>();
  for (let i = 0; i < notifications.length; i++) {
    const n = notifications[i];
    if (n.type === 'new_message' && (n.sender_psid || n.sender_name)) {
      const key = n.sender_psid ?? n.sender_name!;
      if (!senderBuckets.has(key)) senderBuckets.set(key, []);
      senderBuckets.get(key)!.push(n);
      messageIndices.add(i);
    }
  }

  // Determine which senders have 2+ messages → they become groups
  const groupedSenders = new Set<string>();
  for (const [key, msgs] of senderBuckets) {
    if (msgs.length >= 2) groupedSenders.add(key);
  }

  // Second pass: build the ordered entry list
  const usedIds = new Set<string>();
  for (let i = 0; i < notifications.length; i++) {
    const n = notifications[i];

    if (usedIds.has(n.id)) continue;

    // Not a message type, or sender not grouped → single entry
    if (!messageIndices.has(i)) {
      entries.push({ type: 'single', notification: n });
      continue;
    }

    const senderKey = n.sender_psid ?? n.sender_name!;

    if (!groupedSenders.has(senderKey)) {
      entries.push({ type: 'single', notification: n });
      continue;
    }

    // Collect all notifications for this sender group
    const groupMsgs = senderBuckets.get(senderKey)!;
    const unreadCount = groupMsgs.filter((m) => !m.is_read).length;
    const latest = groupMsgs[0]; // already sorted newest-first

    for (const m of groupMsgs) usedIds.add(m.id);

    entries.push({
      type: 'group',
      senderKey,
      senderName: latest.sender_name,
      senderAvatar: latest.sender_avatar,
      notifications: groupMsgs,
      latestNotification: latest,
      unreadCount,
    });
  }

  return entries;
}

/**
 * Groups all notifications by date (Today, Yesterday, Last 7 Days, Older).
 */
export function groupNotificationsByDate(notifications: Notification[]): GroupedEntry[] {
  const groups = new Map<string, Notification[]>();
  
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = today - 86400000;
  const last7Days = today - 7 * 86400000;

  for (const n of notifications) {
    const created = new Date(n.created_at).getTime();
    let label = 'Older';
    if (created >= today) label = 'Today';
    else if (created >= yesterday) label = 'Yesterday';
    else if (created >= last7Days) label = 'Last 7 Days';
    else if (now.getFullYear() === new Date(n.created_at).getFullYear()) {
      label = new Date(n.created_at).toLocaleDateString('en-US', { month: 'long' });
    }

    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(n);
  }

  // Preserve order: Today, Yesterday, Last 7 Days, then Months, then Older.
  // We can just rely on the fact that `notifications` is already sorted newest first, 
  // so iterating through groups in order of appearance handles it correctly.
  const entries: GroupedEntry[] = [];
  for (const [dateLabel, msgs] of groups.entries()) {
    entries.push({
      type: 'date_group',
      dateLabel,
      notifications: msgs,
    });
  }

  return entries;
}
