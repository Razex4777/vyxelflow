/**
 * Urgence Tickets · data service
 * ─────────────────────────────────────────────────────────────────────────
 * Reads the `urgence_tickets` table (RLS-scoped to the page owner) and resolves
 * tickets via the `/api/utils?action=urgence-reply` endpoint (which delivers
 * to the customer, un-mutes the AI, and marks the ticket resolved).
 */

import { supabase } from './core/client';
import { blacklistedUsersService } from './blacklisted_users';
import type { UrgenceTicket, UrgenceTicketFilter, UrgenceTicketUpdate } from './types';

export interface UrgenceReplyResult {
    success: boolean;
    error?: string;
}

export const urgenceTicketService = {
    /** Fetch urgence tickets for a page, newest first, filtered by lifecycle bucket. */
    async list(pageId: string, filter: UrgenceTicketFilter = 'active'): Promise<UrgenceTicket[]> {
        let query = supabase
            .from('urgence_tickets')
            .select('*')
            .eq('page_id', pageId)
            .order('created_at', { ascending: false })
            .limit(100);

        if (filter === 'active') {
            query = query.in('status', ['active', 'processing']);
        } else if (filter === 'resolved') {
            query = query.eq('status', 'resolved');
        }

        const { data, error } = await query;
        if (error) throw error;
        return (data || []) as UrgenceTicket[];
    },

    /** Count of active tickets — drives the sidebar unread badge. */
    async getActiveCount(pageId: string): Promise<number> {
        const { count, error } = await supabase
            .from('urgence_tickets')
            .select('id', { count: 'exact', head: true })
            .eq('page_id', pageId)
            .eq('status', 'active');
        if (error) return 0;
        return count ?? 0;
    },

    /** Deliver the owner's reply → customer (AI-rephrased) + un-mute AI + resolve ticket. */
    async reply(ticketId: string, reply: string): Promise<UrgenceReplyResult> {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return { success: false, error: 'Not authenticated' };

        try {
            const res = await fetch('/api/utils?action=urgence-reply', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ ticketId, reply }),
            });

            if (!res.ok) {
                let msg = `HTTP ${res.status}`;
                try {
                    const body = await res.json();
                    msg = body.error || msg;
                } catch { /* non-JSON */ }
                return { success: false, error: msg };
            }

            return { success: true };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : 'Network error' };
        }
    },

    /** Resolve a ticket without sending a reply (just un-mute the AI). */
    async resolve(ticketId: string): Promise<UrgenceReplyResult> {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return { success: false, error: 'Not authenticated' };

        try {
            const res = await fetch('/api/utils?action=urgence-resolve', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ ticketId }),
            });

            if (!res.ok) {
                let msg = `HTTP ${res.status}`;
                try {
                    const body = await res.json();
                    msg = body.error || msg;
                } catch { /* non-JSON */ }
                return { success: false, error: msg };
            }

            return { success: true };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : 'Network error' };
        }
    },

    /** Toggle blacklist status for a ticket's customer. Also persists to blacklisted_users table. */
    async setBlacklist(ticketId: string, blacklisted: boolean, durationMinutes?: number): Promise<UrgenceReplyResult> {
        try {
            const updates: UrgenceTicketUpdate = { is_blacklisted: blacklisted };
            if (durationMinutes !== undefined) {
                updates.mute_duration_minutes = blacklisted ? durationMinutes : null;
            }
            const { error } = await supabase
                .from('urgence_tickets')
                .update(updates as unknown as never)
                .eq('id', ticketId);

            if (error) return { success: false, error: error.message };

            // Also persist to blacklisted_users so the mute survives across future tickets
            try {
                // Fetch the ticket to get page_id and customer_psid
                const { data: ticket } = await supabase
                    .from('urgence_tickets')
                    .select('page_id, customer_psid')
                    .eq('id', ticketId)
                    .single();

                if (ticket?.page_id && ticket?.customer_psid) {
                    if (blacklisted) {
                        await blacklistedUsersService.blacklistUser({
                            page_id: ticket.page_id,
                            user_psid: ticket.customer_psid,
                            reason: 'Muted from Urgence Inbox',
                            timeout_until: durationMinutes
                                ? new Date(Date.now() + durationMinutes * 60_000).toISOString()
                                : null,
                            blacklisted_by: 'owner',
                        } as any);
                    } else {
                        await blacklistedUsersService.unblacklistUser(ticket.page_id, ticket.customer_psid);
                    }
                }
            } catch (e) {
                // Non-blocking: the ticket row is already updated
                console.warn('[urgence_tickets] Failed to sync blacklisted_users table:', e);
            }

            return { success: true };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : 'Network error' };
        }
    },
};
