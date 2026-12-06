/**
 * Activity Context — Recent Conversations, Notifications & Blacklisted Users
 *
 * Builds the recent activity context block for the agent's system prompt.
 * Includes full conversation threads so the agent can discuss past conversations.
 */

import type { EnrichedContext, ConversationThread } from '../types';

export function buildActivityContext(enriched: EnrichedContext | null): string {
    const a = enriched?.activity;
    if (!a) return '';

    const lines = [`--- RECENT ACTIVITY ---`];

    // Recent conversations summary (last 3 users)
    if (a.recentConversations.length > 0) {
        lines.push(`Last 3 Users Who Chatted:`);
        for (const user of a.recentConversations) {
            const name = user.userName || `PSID:${user.userPsid ? user.userPsid.substring(0, 8) : 'unknown'}...`;
            const time = formatRelativeTime(user.lastTimestamp);
            lines.push(`  - ${name} (${user.messageCount} msgs, ${time}): "${truncate(user.lastMessage, 80)}"`);
        }
    } else {
        lines.push(`No recent conversations.`);
    }

    // Full conversation threads (last 15 messages per user)
    if (a.conversationThreads && a.conversationThreads.length > 0) {
        lines.push('');
        lines.push(`--- FULL CONVERSATION THREADS (Last 3 Users) ---`);
        lines.push(`Use these threads to answer questions about recent conversations, what users said, what you replied, tools used, and sentiment.`);
        for (const thread of a.conversationThreads) {
            lines.push('');
            lines.push(formatThread(thread));
        }
    }

    // Notifications
    lines.push('');
    lines.push(`Unread Notifications: ${a.unreadNotificationsCount}`);
    if (a.recentNotifications.length > 0) {
        lines.push(`Recent Alerts:`);
        for (const n of a.recentNotifications) {
            const time = formatRelativeTime(n.createdAt);
            lines.push(`  - [${n.severity.toUpperCase()}] ${n.title} (${time})`);
        }
    }

    // Blacklisted users
    if (a.blacklistedUsers.length > 0) {
        lines.push(`Blacklisted Users: ${a.blacklistedUsers.length}`);
        for (const u of a.blacklistedUsers.slice(0, 5)) {
            const reason = u.reason ? `: ${truncate(u.reason, 60)}` : '';
            lines.push(`  - PSID:${u.userPsid ? u.userPsid.substring(0, 8) : 'unknown'}...${reason}`);
        }
    }

    // Strategic questions: Activity prioritization
    lines.push('');
    lines.push(`💡 ACTIVITY PRIORITIZATION:`);
    lines.push(`Should I prioritize certain activities when the owner asks general questions?`);
    lines.push(`- If there are unread notifications with "critical" severity, should I mention them first?`);
    lines.push(`- If a recent conversation shows negative sentiment, should I flag it proactively?`);
    lines.push(`- If multiple users messaged within the last hour, should I suggest checking urgent conversations first?`);

    return lines.join('\n');
}

// ═══════════════════════════════════════════════════════════════
// THREAD FORMATTER
// ═══════════════════════════════════════════════════════════════

function formatThread(thread: ConversationThread): string {
    const name = thread.userName || `PSID:${thread.userPsid ? thread.userPsid.substring(0, 8) : 'unknown'}...`;
    const lines = [`[Thread: ${name} — ${thread.messages.length} messages]`];

    for (const msg of thread.messages) {
        const role = msg.role === 'user' ? `${name}` : 'Vyxel';
        const time = formatRelativeTime(msg.timestamp);
        const sentiment = msg.sentiment ? ` [${msg.sentiment}]` : '';
        const tools = msg.toolsUsed ? ` (tools: ${msg.toolsUsed})` : '';
        lines.push(`  ${role} (${time})${sentiment}${tools}: "${truncate(msg.message, 200)}"`);
    }

    return lines.join('\n');
}

// ═══════════════════════════════════════════════════════════════
// UTILITIES
// ═══════════════════════════════════════════════════════════════

function truncate(str: string, maxLen: number): string {
    if (!str) return '';
    return str.length > maxLen ? str.substring(0, maxLen) + '...' : str;
}

function formatRelativeTime(isoString: string): string {
    try {
        const diff = Date.now() - new Date(isoString).getTime();
        const minutes = Math.floor(diff / 60000);
        if (minutes < 1) return 'just now';
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ago`;
        const days = Math.floor(hours / 24);
        if (days < 7) return `${days}d ago`;
        return new Date(isoString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch {
        return isoString;
    }
}
