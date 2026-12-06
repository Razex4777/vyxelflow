/**
 * Mention provider · Inbox Conversation
 * Lists the customers the bot has talked to (live inbox) and, when mentioned,
 * injects the customer profile + the tail of their transcript.
 */

import { liveInboxService, type InboxUser } from '@/supabase/live_inbox';
import type { MentionItem, MentionProvider, MentionSourceContext } from '../types';

const MAX_ITEMS = 60;
const TRANSCRIPT_TAIL = 30;
const MAX_MSG_CHARS = 280;

const userCache = new Map<string, InboxUser>();

function truncate(text: string, max: number): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + '…';
}

export const conversationMentionProvider: MentionProvider = {
    kind: 'conversation',

    async fetchItems(ctx: MentionSourceContext): Promise<MentionItem[]> {
        if (!ctx.pageId) return [];
        const users = await liveInboxService.getUsersForInbox(ctx.pageId);
        // Merge instead of clear — overlapping fetchItems calls would otherwise
        // clobber each other's cache entries before buildContext runs.
        for (const u of users) {
            userCache.set(u.psid, u);
        }
        // Most recently active first — that's who the owner wants to reference.
        const sorted = [...users].sort((a, b) =>
            (b.last_message_time || b.last_seen).localeCompare(a.last_message_time || a.last_seen),
        );
        return sorted.slice(0, MAX_ITEMS).map((u) => {
            return {
                kind: 'conversation' as const,
                id: u.psid,
                title: u.name || `Customer ${u.psid.slice(-6)}`,
                subtitle: u.last_message ? truncate(u.last_message, 90) : `${u.message_count} messages`,
                meta: u.is_in_urgence_protocol ? 'takeover' : u.sentiment || undefined,
                avatarUrl: u.profile_pic,
                keywords: u.psid,
            };
        });
    },

    async buildContext(item: MentionItem, ctx: MentionSourceContext): Promise<string> {
        let user = userCache.get(item.id);
        // Fallback: if the cache was clobbered by an overlapping fetchItems
        // or the mention was typed from memory, repopulate from the inbox.
        if (!user && ctx.pageId) {
            const users = await liveInboxService.getUsersForInbox(ctx.pageId);
            user = users.find((u) => u.psid === item.id);
            if (user) userCache.set(user.psid, user);
        }
        const header = [
            `Customer: ${item.title} (PSID: ${item.id})`,
            user?.locale ? `Locale: ${user.locale}` : '',
            user ? `Total messages: ${user.message_count} | Sentiment: ${user.sentiment || 'unknown'}` : '',
            user?.is_in_urgence_protocol ? '⚠ Human takeover currently active for this customer' : '',
            user?.is_blacklisted ? '⛔ Customer is blacklisted (AI muted)' : '',
        ].filter(Boolean);

        try {
            const messages = await liveInboxService.getConversation(ctx.pageId, item.id);
            const tail = messages.slice(-TRANSCRIPT_TAIL);
            const transcript = tail.map((m) => {
                const who = m.role === 'user' ? item.title : 'AI';
                return `${who}: ${truncate(m.message, MAX_MSG_CHARS)}`;
            });
            return [
                ...header,
                '',
                `Transcript (last ${tail.length} of ${messages.length} messages):`,
                ...transcript,
            ].join('\n');
        } catch {
            return [...header, '', '(Transcript unavailable — could not load chat logs.)'].join('\n');
        }
    },
};
