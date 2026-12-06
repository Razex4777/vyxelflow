/**
 * useUrgenceBadge — lightweight active-urgence-ticket counter
 * ─────────────────────────────────────────────────────────────────────────
 * Drives the navbar urgence icon badge. Realtime-driven: subscribes to this page's
 * `urgence_tickets` changes and refetches just the active count (not the full
 * ticket list) so the badge updates the instant the AI escalates a conversation.
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/supabase/core/client';
import { urgenceTicketService } from '@/supabase/urgence_tickets';

/** Safety net in case the realtime socket silently drops (rare). */
const FALLBACK_POLL_MS = 120_000;

export function useUrgenceBadge(pageId: string | null) {
    const [activeCount, setActiveCount] = useState(0);

    const refetch = useCallback(async () => {
        if (!pageId) {
            setActiveCount(0);
            return;
        }
        const count = await urgenceTicketService.getActiveCount(pageId);
        setActiveCount(count);
    }, [pageId]);

    useEffect(() => {
        refetch();
        if (!pageId) return;

        let debounce: ReturnType<typeof setTimeout> | null = null;
        const debouncedRefetch = () => {
            if (debounce) clearTimeout(debounce);
            debounce = setTimeout(() => { debounce = null; refetch(); }, 250);
        };

        const channel = supabase
            .channel(`urgence_badge_${pageId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'urgence_tickets', filter: `page_id=eq.${pageId}` },
                debouncedRefetch,
            )
            .subscribe();

        const fallback = setInterval(refetch, FALLBACK_POLL_MS);

        return () => {
            if (debounce) clearTimeout(debounce);
            clearInterval(fallback);
            supabase.removeChannel(channel);
        };
    }, [refetch, pageId]);

    return activeCount;
}
