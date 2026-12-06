/**
 * useOwnerInbox — Owner Inbox data hook
 * ─────────────────────────────────────────────────────────────────────────
 * Loads knowledge-gap tickets for the active page and keeps them live via a
 * Supabase realtime subscription on `knowledge_gaps` (no polling) — a ticket
 * raised by the live AI, or resolved by the SLA worker, lands instantly.
 * Also exposes the page's ask_owner SLA so cards can render a live countdown.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/supabase/core/client';
import { ownerInboxService, type GapFilter } from '@/supabase/owner_inbox';
import type { KnowledgeGap } from '@/supabase/types';

const DEFAULT_SLA_MINUTES = 60;
/** Safety net in case the realtime socket silently drops (rare). */
const FALLBACK_POLL_MS = 120_000;

export function useOwnerInbox(pageId: string | null, filter: GapFilter) {
    const [gaps, setGaps] = useState<KnowledgeGap[]>([]);
    const [slaMinutes, setSlaMinutes] = useState<number>(DEFAULT_SLA_MINUTES);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchGaps = useCallback(async () => {
        if (!pageId) {
            setGaps([]);
            setIsLoading(false);
            return;
        }
        try {
            const data = await ownerInboxService.getGaps(pageId, filter);
            setGaps(data);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load tickets');
        } finally {
            setIsLoading(false);
        }
    }, [pageId, filter]);

    // Pull the page's SLA once per page change (drives the countdown rings)
    useEffect(() => {
        if (!pageId) return;
        let active = true;
        supabase
            .from('chatbot_settings')
            .select('ask_owner_sla_minutes')
            .eq('page_id', pageId)
            .maybeSingle()
            .then((res) => {
                const row = res.data as { ask_owner_sla_minutes?: number | null } | null;
                const v = row?.ask_owner_sla_minutes;
                if (active && v != null) setSlaMinutes(v);
            });
        return () => { active = false; };
    }, [pageId]);

    // Initial load + realtime stream of this page's ticket changes.
    useEffect(() => {
        setIsLoading(true);
        fetchGaps();
        if (!pageId) return;

        // Debounce bursts (a single answer touches knowledge_gaps + knowledge_base)
        let debounce: ReturnType<typeof setTimeout> | null = null;
        const debouncedRefetch = () => {
            if (debounce) clearTimeout(debounce);
            debounce = setTimeout(() => { debounce = null; fetchGaps(); }, 250);
        };

        // INSERT/UPDATE are page-filtered. DELETE is unfiltered on purpose:
        // delete payloads carry only the PK (Realtime skips RLS on deletes, so
        // we keep replica identity DEFAULT to avoid leaking row contents) — the
        // event is just a refetch cue, and the refetch runs under RLS.
        const channel = supabase
            .channel(`owner_inbox_${pageId}`)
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

        const fallback = setInterval(fetchGaps, FALLBACK_POLL_MS);

        return () => {
            if (debounce) clearTimeout(debounce);
            clearInterval(fallback);
            supabase.removeChannel(channel);
        };
    }, [fetchGaps, pageId]);

    return { gaps, slaMinutes, isLoading, error, refetch: fetchGaps };
}
