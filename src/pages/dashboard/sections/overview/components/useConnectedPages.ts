import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../../../../supabase/core';

/* ─── Types ─────────────────────────────────────────────── */

export interface ConnectedPage {
  pageId: string;
  pageName: string;
  pictureUrl: string | null;
  category: string | null;
  platform: 'FB';
  botActive: boolean;
  totalAiMessages: number;
  uniqueUsers: number;
  sentimentScore: number;   // 0-100 weighted health score
  updatedAt: string;
}

/* ─── Module-level cache ────────────────────────────────── */

let cachedPages: ConnectedPage[] | null = null;

/* ─── Hook ──────────────────────────────────────────────── */

/**
 * Fetches all connected Facebook pages for the current user,
 * joined with their `facebook_page_insights` aggregate metrics.
 * 
 * Subscribes to Supabase Realtime for live updates:
 * - facebook_pages (page changes)
 * - facebook_page_insights (metrics updates)
 */
export function useConnectedPages() {
  const [pages, setPages] = useState<ConnectedPage[]>(() => {
    if (cachedPages) return cachedPages;
    try {
      const stored = localStorage.getItem('cache:vyxel_connected_pages');
      if (stored) return JSON.parse(stored);
    } catch {}
    return [];
  });

  const [loading, setLoading] = useState(() => {
    if (cachedPages) return false;
    try {
      if (localStorage.getItem('cache:vyxel_connected_pages')) return false;
    } catch {}
    return true;
  });
  const [error, setError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const pageIdsRef = useRef<string[]>([]);

  const fetchPages = useCallback(async () => {
    try {
      if (!cachedPages) setLoading(true);
      setError(null);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setPages([]); return; }
      
      userIdRef.current = user.id;

      // 1. Fetch user's pages
      const { data: pagesData, error: pagesErr } = await supabase
        .from('facebook_pages')
        .select('page_id, page_name, picture_url, category, bot_active, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false });

      if (pagesErr) { setError(pagesErr.message); return; }

      const pageIds = (pagesData ?? []).map((p: { page_id: string }) => p.page_id);
      pageIdsRef.current = pageIds;
      if (pageIds.length === 0) { setPages([]); return; }

      // 2. Fetch insights for these pages
      const { data: insightsData } = await supabase
        .from('facebook_page_insights')
        .select('page_id, total_ai_messages, unique_users_count, sentiment_positive, sentiment_neutral, sentiment_negative, updated_at')
        .in('page_id', pageIds);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const insightsMap = new Map<string, any>();
      for (const row of (insightsData ?? [])) {
        insightsMap.set((row as { page_id: string }).page_id, row);
      }

      // 3. Merge pages + insights
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result: ConnectedPage[] = (pagesData ?? []).map((p: any) => {
        const ins = insightsMap.get(p.page_id);
        const pos: number = ins?.sentiment_positive ?? 0;
        const neu: number = ins?.sentiment_neutral ?? 0;
        const neg: number = ins?.sentiment_negative ?? 0;
        const total = pos + neu + neg;
        const score = total > 0 ? Math.round(((pos * 100) + (neu * 50)) / total) : 0;

        return {
          pageId: p.page_id,
          pageName: p.page_name ?? 'Unnamed Page',
          pictureUrl: p.picture_url,
          category: p.category,
          platform: 'FB' as const,
          botActive: p.bot_active ?? false,
          totalAiMessages: ins?.total_ai_messages ?? 0,
          uniqueUsers: ins?.unique_users_count ?? 0,
          sentimentScore: score,
          updatedAt: ins?.updated_at ?? p.updated_at,
        };
      });

      cachedPages = result;
      try {
        localStorage.setItem('cache:vyxel_connected_pages', JSON.stringify(result));
      } catch {}
      setPages(result);
    } catch (err) {
      console.error('[useConnectedPages]', err);
      setError('Failed to load connected pages');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPages(); }, [fetchPages]);

  // Supabase Realtime subscription for live updates
  useEffect(() => {
    const userId = userIdRef.current;
    const pageIds = pageIdsRef.current;
    if (!userId || pageIds.length === 0) return;

    // Trigger update animation
    const triggerUpdate = () => {
      setIsUpdating(true);
      setTimeout(() => setIsUpdating(false), 600);
      fetchPages();
    };

    // Subscribe to facebook_pages changes
    const pagesChannel = supabase
      .channel('connected_pages')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'facebook_pages',
          filter: `user_id=eq.${userId}`,
        },
        triggerUpdate
      )
      .subscribe();

    // Subscribe to facebook_page_insights changes
    const insightsChannel = supabase
      .channel('connected_pages_insights')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'facebook_page_insights',
          filter: `page_id=in.(${pageIds.map(id => `"${id}"`).join(',')})`,
        },
        triggerUpdate
      )
      .subscribe();

    return () => {
      supabase.removeChannel(pagesChannel);
      supabase.removeChannel(insightsChannel);
    };
  }, [pages.length]); // Re-subscribe when pageIds are resolved

  return { pages, loading, error, refetch: fetchPages, isUpdating };
}
