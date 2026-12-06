/**
 * useOwnerInboxBadge — lightweight pending-ticket counter
 * ─────────────────────────────────────────────────────────────────────────
 * Drives the navbar icon badge. Realtime-driven: subscribes to this page's
 * `knowledge_gaps` changes and refetches just the pending count (not the full
 * ticket list) so the badge updates the instant the AI raises a question.
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/supabase/core/client';
import { ownerInboxService } from '@/supabase/owner_inbox';

/** Safety net in case the realtime socket silently drops (rare). */
const FALLBACK_POLL_MS = 120_000;

export function useOwnerInboxBadge(pageId: string | null) {
    const [pendingCount, setPendingCount] = useState(0);

    const refetch = useCallback(async () => {
        if (!pageId) {
            setPendingCount(0);
            return;
        }
        const count = await ownerInboxService.getPendingCount(pageId);
        setPendingCount(count);
    }, [pageId]);

    useEffect(() => {
        refetch();
        if (!pageId) return;

        let debounce: ReturnType<typeof setTimeout> | null = null;
        const debouncedRefetch = () => {
            if (debounce) clearTimeout(debounce);
            debounce = setTimeout(() => { debounce = null; refetch(); }, 250);
        };

        // DELETE listener is unfiltered: delete payloads only carry the PK
        // (replica identity DEFAULT — Realtime skips RLS on deletes), so the
        // page_id filter can never match. Refetch runs under RLS.
        const channel = supabase
            .channel(`owner_inbox_badge_${pageId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'knowledge_gaps', filter: `page_id=eq.${pageId}` },
                debouncedRefetch,
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'knowledge_gaps', filter: `page_id=eq.${pageId}` },
                debouncedRefetch,
            )
            .on(
                'postgres_changes',
                { event: 'DELETE', schema: 'public', table: 'knowledge_gaps' },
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

    return pendingCount;
}
