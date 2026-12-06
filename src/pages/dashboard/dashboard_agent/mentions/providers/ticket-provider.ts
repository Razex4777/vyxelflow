/**
 * Mention provider · Urgence Ticket
 * Lists the page's escalation tickets (active first) and injects the full
 * ticket + conversation excerpt when mentioned.
 */

import { urgenceTicketService } from '@/supabase/urgence_tickets';
import type { UrgenceTicket } from '@/supabase/types';
import type { MentionItem, MentionProvider, MentionSourceContext } from '../types';

const MAX_ITEMS = 60;

const ticketCache = new Map<string, UrgenceTicket>();

function truncate(text: string, max: number): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + '…';
}

export const ticketMentionProvider: MentionProvider = {
    kind: 'ticket',

    async fetchItems(ctx: MentionSourceContext): Promise<MentionItem[]> {
        if (!ctx.pageId) return [];
        const tickets = await urgenceTicketService.list(ctx.pageId, 'all');
        ticketCache.clear();
        // Active/processing tickets first, then resolved — newest within each.
        const sorted = [...tickets].sort((a, b) => {
            const aActive = a.status !== 'resolved' ? 0 : 1;
            const bActive = b.status !== 'resolved' ? 0 : 1;
            return aActive - bActive || b.created_at.localeCompare(a.created_at);
        });
        return sorted.slice(0, MAX_ITEMS).map((ticket) => {
            ticketCache.set(ticket.id, ticket);
            return {
                kind: 'ticket' as const,
                id: ticket.id,
                title: truncate(ticket.title, 80),
                subtitle: `${ticket.customer_name || 'Unknown customer'} — ${truncate(ticket.summary, 70)}`,
                meta: ticket.status,
                avatarUrl: ticket.customer_avatar_url,
                keywords: `${ticket.priority} ${ticket.reason}`,
            };
        });
    },

    async buildContext(item: MentionItem, ctx: MentionSourceContext): Promise<string> {
        let ticket = ticketCache.get(item.id);
        if (!ticket && ctx.pageId) {
            const tickets = await urgenceTicketService.list(ctx.pageId, 'all');
            ticket = tickets.find((t) => t.id === item.id);
        }
        if (!ticket) return `Urgence ticket "${item.title}" (no longer available).`;

        const lines = [
            `Ticket: ${ticket.title}`,
            `Status: ${ticket.status} | Priority: ${ticket.priority} | Created: ${ticket.created_at}`,
            `Customer: ${ticket.customer_name || 'Unknown'} (PSID: ${ticket.customer_psid})`,
            ticket.customer_phone ? `Phone: ${ticket.customer_phone}` : '',
            ticket.customer_email ? `Email: ${ticket.customer_email}` : '',
            `Summary: ${truncate(ticket.summary, 800)}`,
            `Escalation reason: ${truncate(ticket.reason, 400)}`,
            ticket.requested_when ? `Requested: ${ticket.requested_when}` : '',
            ticket.is_blacklisted ? '⛔ Customer is blacklisted (AI muted)' : '',
            ticket.conversation_excerpt
                ? `Conversation excerpt:\n${truncate(ticket.conversation_excerpt, 1500)}`
                : '',
        ].filter(Boolean);
        return lines.join('\n');
    },
};
