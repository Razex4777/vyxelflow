import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../../../../supabase/core';

/* ─── Types ─────────────────────────────────────────────── */

const ALL_STATUSES = [
  'active', 'seen_waiting', 'hesitating', 'abandoned',
  'followed_up', 'finished', 'converted', 'cold',
] as const;

export type ConversationStatus = typeof ALL_STATUSES[number];

export interface FunnelData {
  total: number;
  byStatus: Record<ConversationStatus, number>;
  conversionRate: number;     // 0-100
  activeCount: number;        // active + seen_waiting + hesitating
  followUpCount: number;      // total follow-up attempts across all conversations
}

const EMPTY: FunnelData = {
  total: 0,
  byStatus: Object.fromEntries(ALL_STATUSES.map(s => [s, 0])) as Record<ConversationStatus, number>,
  conversionRate: 0,
  activeCount: 0,
  followUpCount: 0,
};

/* ─── Module-level cache ────────────────────────────────── */

let cachedFunnel: FunnelData | null = null;

/* ─── Hook ──────────────────────────────────────────────── */

/**
 * Aggregates `messenger_engagement_state` rows across all the
 * current user's pages into a conversation-status funnel.
 * 
 * Subscribes to Supabase Realtime for live updates:
 * - messenger_engagement_state (conversation status changes)
 * - facebook_pages (to track page changes)
 */
export function useConversationFunnel() {
  const [funnel, setFunnel] = useState<FunnelData>(() => {
    if (cachedFunnel) return cachedFunnel;
    try {
      const stored = localStorage.getItem('cache:vyxel_conversation_funnel');
      if (stored) return JSON.parse(stored);
    } catch {}
    return EMPTY;
  });

  const [loading, setLoading] = useState(() => {
    if (cachedFunnel) return false;
    try {
      if (localStorage.getItem('cache:vyxel_conversation_funnel')) return false;
    } catch {}
    return true;
  });
  const [error, setError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const pageIdsRef = useRef<string[]>([]);

  const fetchFunnel = useCallback(async () => {
    try {
      if (!cachedFunnel) setLoading(true);
      setError(null);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setFunnel(EMPTY); return; }
      
      userIdRef.current = user.id;

      // 1. User's page ids
      const { data: pages } = await supabase
        .from('facebook_pages')
        .select('page_id')
        .eq('user_id', user.id);

      const ids = (pages ?? []).map((p: { page_id: string }) => p.page_id);
      pageIdsRef.current = ids;
      if (ids.length === 0) { setFunnel(EMPTY); return; }

      // 2. All engagement states for those pages
      const { data: rows, error: err } = await supabase
        .from('messenger_engagement_state')
        .select('conversation_status, follow_up_count')
        .in('page_id', ids);

      if (err) { setError(err.message); return; }

      // 3. Aggregate
      const byStatus = { ...EMPTY.byStatus };
      let followUpCount = 0;

      for (const r of (rows ?? [])) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const s = (r as any).conversation_status as ConversationStatus;
        if (s in byStatus) byStatus[s]++;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        followUpCount += (r as any).follow_up_count ?? 0;
      }

      const total = (rows ?? []).length;
      const converted = byStatus.converted;
      const conversionRate = total > 0 ? Math.round((converted / total) * 100) : 0;
      const activeCount = byStatus.active + byStatus.seen_waiting + byStatus.hesitating;

      const newFunnel: FunnelData = { total, byStatus, conversionRate, activeCount, followUpCount };
      cachedFunnel = newFunnel;
      try {
        localStorage.setItem('cache:vyxel_conversation_funnel', JSON.stringify(newFunnel));
      } catch {}
      setFunnel(newFunnel);
    } catch (err) {
      console.error('[useConversationFunnel]', err);
      setError('Failed to load conversation data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchFunnel(); }, [fetchFunnel]);

  // Supabase Realtime subscription for live updates
  useEffect(() => {
    const userId = userIdRef.current;
    const pageIds = pageIdsRef.current;
    if (!userId || pageIds.length === 0) return;

    // Trigger update animation
    const triggerUpdate = () => {
      setIsUpdating(true);
      setTimeout(() => setIsUpdating(false), 600);
      fetchFunnel();
    };

    // Subscribe to messenger_engagement_state changes
    const engagementChannel = supabase
      .channel('conversation_funnel_engagement')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messenger_engagement_state',
          filter: `page_id=in.(${pageIds.map(id => `"${id}"`).join(',')})`,
        },
        triggerUpdate
      )
      .subscribe();

    return () => {
      supabase.removeChannel(engagementChannel);
    };
  }, [funnel.total]); // Re-subscribe when pageIds are resolved

  return { funnel, loading, error, refetch: fetchFunnel, isUpdating };
}
