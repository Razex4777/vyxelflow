/**
 * useUrgenceTickets — Urgence Inbox data hook
 * ─────────────────────────────────────────────────────────────────────────
 * Loads urgence tickets for the active page and keeps them live via a
 * Supabase realtime subscription on `urgence_tickets` (no polling) — a ticket
 * raised by the live AI, or resolved by the owner, lands instantly.
 * Follows the same pattern as useOwnerInbox.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/supabase/core/client';
import { urgenceTicketService } from '@/supabase/urgence_tickets';
import type { UrgenceTicket, UrgenceTicketFilter } from '@/supabase/types';

const FALLBACK_POLL_MS = 120_000;

export function useUrgenceTickets(pageId: string | null, filter: UrgenceTicketFilter) {
    const [tickets, setTickets] = useState<UrgenceTicket[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const requestIdRef = useRef(0);

    const fetchTickets = useCallback(async () => {
        if (!pageId) {
            setTickets([]);
            setIsLoading(false);
            return;
        }
        const reqId = ++requestIdRef.current;
        try {
            const data = await urgenceTicketService.list(pageId, filter);
            // Guard: only commit if this is still the latest request
            if (reqId !== requestIdRef.current) return;
            setTickets(data);
            setError(null);
        } catch (err) {
            if (reqId !== requestIdRef.current) return;
            setError(err instanceof Error ? err.message : 'Failed to load urgence tickets');
        } finally {
            if (reqId === requestIdRef.current) setIsLoading(false);
        }
    }, [pageId, filter]);

    useEffect(() => {
        setIsLoading(true);
        fetchTickets();
        if (!pageId) return;

        let debounce: ReturnType<typeof setTimeout> | null = null;
        const debouncedRefetch = () => {
            if (debounce) clearTimeout(debounce);
            debounce = setTimeout(() => { debounce = null; fetchTickets(); }, 250);
        };

        // INSERT/UPDATE are page-filtered (RLS-checked server-side). DELETE gets
        // its own UNFILTERED listener: delete payloads only carry the primary key
        // (replica identity DEFAULT — deliberately, since Realtime skips RLS on
        // deletes), so a page_id filter can never match. The event is just a cue
        // to refetch, and the refetch itself runs under the caller's RLS.
        const channel = supabase
            .channel(`urgence_tickets_${pageId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'urgence_tickets', filter: `page_id=eq.${pageId}` },
                debouncedRefetch,
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'urgence_tickets', filter: `page_id=eq.${pageId}` },
                debouncedRefetch,
            )
            .on(
                'postgres_changes',
                { event: 'DELETE', schema: 'public', table: 'urgence_tickets' },
                debouncedRefetch,
            )
            .subscribe();

        const fallback = setInterval(fetchTickets, FALLBACK_POLL_MS);

        return () => {
            if (debounce) clearTimeout(debounce);
            clearInterval(fallback);
            supabase.removeChannel(channel);
        };
    }, [fetchTickets, pageId]);

    return { tickets, isLoading, error, refetch: fetchTickets };
}
