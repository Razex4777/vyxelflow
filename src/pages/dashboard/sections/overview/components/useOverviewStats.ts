import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../../../../supabase/core';
import type { Period } from './useAiMessagesChart';

/* ─── Types ─────────────────────────────────────────────── */

export interface OverviewStats {
  totalAiResponses: number;
  sentimentHealthScore: number;       // 0-100
  sentimentPositiveCount: number;
  sentimentNeutralCount: number;
  sentimentNegativeCount: number;
  activePlatforms: number;
  totalPlatforms: number;
  browserPilotEnabled: boolean;
}

const EMPTY_STATS: OverviewStats = {
  totalAiResponses: 0,
  sentimentHealthScore: 0,
  sentimentPositiveCount: 0,
  sentimentNeutralCount: 0,
  sentimentNegativeCount: 0,
  activePlatforms: 0,
  totalPlatforms: 0,
  browserPilotEnabled: false,
};

/* ─── Period → date offset ──────────────────────────────── */

const PERIOD_OFFSET_MS: Record<Period, number> = {
  '24H': 24 * 60 * 60 * 1000,
  '7D': 7 * 24 * 60 * 60 * 1000,
  '1M': 30 * 24 * 60 * 60 * 1000,
  '1Y': 365 * 24 * 60 * 60 * 1000,
};

/* ─── Module-level cache ────────────────────────────────── */

const statsCache: Record<string, OverviewStats> = {};
const statsCacheLoaded: Record<string, boolean> = {};

/* ─── Hook ──────────────────────────────────────────────── */

/**
 * Fetches cross-page aggregated stats for the overview dashboard.
 * When `period` is provided, queries `chat_logs` with date filters
 * for time-windowed AI response count and sentiment breakdown.
 * Always counts active/total platforms from `facebook_pages`.
 * 
 * Subscribes to Supabase Realtime for live updates from:
 * - chat_logs (new AI responses)
 * - facebook_pages (platform status changes)
 * - facebook_page_insights (aggregated metrics)
 */
export function useOverviewStats(period?: Period) {
  const cacheKey = period ?? '__none__';
  const [stats, setStats] = useState<OverviewStats>(() => {
    if (statsCache[cacheKey]) return statsCache[cacheKey];
    try {
      const stored = localStorage.getItem(`cache:vyxel_overview_stats_${cacheKey}`);
      if (stored) return JSON.parse(stored);
    } catch {}
    return EMPTY_STATS;
  });

  const [loading, setLoading] = useState(() => {
    if (statsCacheLoaded[cacheKey]) return false;
    try {
      if (localStorage.getItem(`cache:vyxel_overview_stats_${cacheKey}`)) return false;
    } catch {}
    return true;
  });
  const [error, setError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const pageIdsRef = useRef<string[]>([]);
  const fetchStatsRef = useRef<() => Promise<void>>();

  const fetchStats = useCallback(async () => {
    try {
      // Only show loading on initial fetch (no cache)
      if (!statsCacheLoaded[cacheKey]) setLoading(true);
      setError(null);

      // 1. Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setStats(EMPTY_STATS);
        return;
      }
      userIdRef.current = user.id;

      // 2. Fetch all page_ids for this user
      const { data: pages, error: pagesError } = await supabase
        .from('facebook_pages')
        .select('page_id, bot_active')
        .eq('user_id', user.id);

      if (pagesError) {
        console.warn('[useOverviewStats] Failed to fetch pages:', pagesError.message);
        setError(pagesError.message);
        return;
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pageRows = (pages ?? []) as any[];
      const pageIds = pageRows.map((p: { page_id: string }) => p.page_id);
      pageIdsRef.current = pageIds;
      const totalPlatforms = pageRows.length;
      const activePlatforms = pageRows.filter((p: { bot_active: boolean }) => p.bot_active).length;

      if (pageIds.length === 0) {
        setStats({ ...EMPTY_STATS, totalPlatforms: 0, activePlatforms: 0 });
        return;
      }

      // 3. If period is specified, query chat_logs with date filter
      //    Otherwise fall back to facebook_page_insights ( lifetime totals)
      let totalAiResponses = 0;
      let sentimentPositiveCount = 0;
      let sentimentNeutralCount = 0;
      let sentimentNegativeCount = 0;

      if (period) {
        const startDate = new Date(Date.now() - PERIOD_OFFSET_MS[period]).toISOString();

        // Count assistant messages within the period window
        let query = supabase
          .from('chat_logs')
          .select('sentiment')
          .eq('role', 'assistant')
          .in('page_id', pageIds)
          .gte('timestamp', startDate);

        const { data: logs, error: logsErr } = await query;

        if (logsErr) {
          console.warn('[useOverviewStats] chat_logs query failed:', logsErr.message);
          setError(logsErr.message);
          return;
        }

        const rows = logs ?? [];
        totalAiResponses = rows.length;

        for (const row of rows) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const s = (row as any).sentiment as string | null;
          if (s === 'positive') sentimentPositiveCount++;
          else if (s === 'neutral') sentimentNeutralCount++;
          else if (s === 'negative') sentimentNegativeCount++;
        }
      } else {
        // Lifetime totals from pre-aggregated insights table
        const { data: insights, error: insightsError } = await supabase
          .from('facebook_page_insights')
          .select('total_ai_messages, sentiment_positive, sentiment_neutral, sentiment_negative')
          .in('page_id', pageIds);

        if (insightsError) {
          console.warn('[useOverviewStats] insights query failed:', insightsError.message);
          setError(insightsError.message);
          return;
        }

        for (const row of (insights ?? [])) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const r = row as any;
          totalAiResponses += r.total_ai_messages ?? 0;
          sentimentPositiveCount += r.sentiment_positive ?? 0;
          sentimentNeutralCount += r.sentiment_neutral ?? 0;
          sentimentNegativeCount += r.sentiment_negative ?? 0;
        }
      }

      // 4. Compute Sentiment Health Score
      const totalSentiment = sentimentPositiveCount + sentimentNeutralCount + sentimentNegativeCount;
      let sentimentHealthScore = 0;
      if (totalSentiment > 0) {
        sentimentHealthScore = Math.round(
          ((sentimentPositiveCount * 100) + (sentimentNeutralCount * 50)) / totalSentiment
        );
      }

      const newStats: OverviewStats = {
        totalAiResponses,
        sentimentHealthScore,
        sentimentPositiveCount,
        sentimentNeutralCount,
        sentimentNegativeCount,
        activePlatforms,
        totalPlatforms,
        browserPilotEnabled: false,
      };

      statsCache[cacheKey] = newStats;
      statsCacheLoaded[cacheKey] = true;
      try {
        localStorage.setItem(`cache:vyxel_overview_stats_${cacheKey}`, JSON.stringify(newStats));
      } catch {}
      setStats(newStats);
    } catch (err) {
      console.error('[useOverviewStats] Unexpected error:', err);
      setError('Failed to load overview stats');
    } finally {
      setLoading(false);
    }
  }, [period]);

  fetchStatsRef.current = fetchStats;

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Supabase Realtime subscription for live updates
  useEffect(() => {
    const userId = userIdRef.current;
    const pageIds = pageIdsRef.current;
    if (!userId || pageIds.length === 0) return;

    // Trigger update animation
    const triggerUpdate = () => {
      setIsUpdating(true);
      setTimeout(() => setIsUpdating(false), 600);
      fetchStatsRef.current?.();
    };

    // Subscribe to chat_logs (new AI responses)
    const chatLogsChannel = supabase
      .channel('overview_chat_logs')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_logs',
          filter: `page_id=in.(${pageIds.map(id => `"${id}"`).join(',')})`,
        },
        triggerUpdate
      )
      .subscribe();

    // Subscribe to facebook_pages (platform status changes)
    const pagesChannel = supabase
      .channel('overview_pages')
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

    // Subscribe to facebook_page_insights (aggregated metrics updates)
    const insightsChannel = supabase
      .channel('overview_insights')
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
      supabase.removeChannel(chatLogsChannel);
      supabase.removeChannel(pagesChannel);
      supabase.removeChannel(insightsChannel);
    };
  }, [stats.totalAiResponses]); // Re-subscribe when pageIds are resolved

  return { stats, loading, error, refetch: fetchStats, isUpdating };
}
