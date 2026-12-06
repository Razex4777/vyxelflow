import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../../../../supabase/core/client';

/* ─── Period configuration ──────────────────────────────── */

export type Period = '24H' | '7D' | '1M' | '1Y';

interface PeriodConfig {
  bucket: string;           // date_trunc bucket: 'hour', 'day', 'day', 'month'
  offsetMs: number;         // how far back from now
  labelFormat: (d: Date) => string;
  subtitle: string;
}

const PERIOD_CONFIG: Record<Period, PeriodConfig> = {
  '24H': {
    bucket: 'hour',
    offsetMs: 24 * 60 * 60 * 1000,
    labelFormat: (d) => d.toLocaleTimeString('en-US', { hour: '2-digit', hour12: true }).replace(' ', ''),
    subtitle: 'Hourly AI responses — last 24 hours',
  },
  '7D': {
    bucket: 'day',
    offsetMs: 7 * 24 * 60 * 60 * 1000,
    labelFormat: (d) => d.toLocaleDateString('en-US', { weekday: 'short' }),
    subtitle: 'Daily AI responses — last 7 days',
  },
  '1M': {
    bucket: 'day',
    offsetMs: 30 * 24 * 60 * 60 * 1000,
    labelFormat: (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    subtitle: 'Daily AI responses — last 30 days',
  },
  '1Y': {
    bucket: 'month',
    offsetMs: 365 * 24 * 60 * 60 * 1000,
    labelFormat: (d) => d.toLocaleDateString('en-US', { month: 'short' }),
    subtitle: 'Monthly AI responses — last 12 months',
  },
};

/* ─── Chart data point ──────────────────────────────────── */

export interface ChartPoint {
  label: string;
  value: number;
  date: Date;
}

export interface ChartData {
  points: ChartPoint[];
  total: number;
  peak: number;
  changePercent: number | null; // % change vs prior period, null if no prior data
  subtitle: string;
}

/* ─── Fill empty buckets so the chart has consistent bars ─ */

function fillBuckets(
  rows: { bucket: string; msg_count: number }[],
  period: Period,
  start: Date,
  end: Date,
): ChartPoint[] {
  const cfg = PERIOD_CONFIG[period];
  // Normalize Postgres bucket keys to ISO format for consistent lookup
  // Postgres returns "2026-02-23 00:00:00+00", JS generates "2026-02-23T00:00:00.000Z"
  const map = new Map<string, number>();
  for (const r of rows) {
    const normalized = new Date(r.bucket).toISOString();
    map.set(normalized, r.msg_count);
  }

  const points: ChartPoint[] = [];
  const cursor = new Date(start);

  const increment = (d: Date) => {
    if (cfg.bucket === 'hour')  d.setUTCHours(d.getUTCHours() + 1);
    else if (cfg.bucket === 'day') d.setUTCDate(d.getUTCDate() + 1);
    else d.setUTCMonth(d.getUTCMonth() + 1);
  };

  // Truncate cursor to bucket start (UTC to match toISOString keys)
  if (cfg.bucket === 'hour') {
    cursor.setUTCMinutes(0, 0, 0);
  } else if (cfg.bucket === 'day') {
    cursor.setUTCHours(0, 0, 0, 0);
  } else {
    cursor.setUTCDate(1);
    cursor.setUTCHours(0, 0, 0, 0);
  }

  while (cursor < end) {
    const key = cursor.toISOString();
    points.push({
      label: cfg.labelFormat(new Date(cursor)),
      value: map.get(key) ?? 0,
      date: new Date(cursor),
    });
    increment(cursor);
  }

  return points;
}

/* ─── RPC helper (manually-defined RPC — not in auto-generated types) ── */

interface BucketRow { bucket: string; msg_count: number }

async function fetchBuckets(
  userId: string,
  bucket: string,
  startDate: string,
  endDate: string,
): Promise<{ data: BucketRow[] | null; error: { message: string } | null }> {
  // Pass dates as plain strings to avoid PostgreSQL function overload ambiguity
  return (supabase.rpc as any)('get_ai_messages_by_bucket', {
    p_user_id: userId,
    p_bucket: bucket,
    p_start_date: startDate,
    p_end_date: endDate,
  });
}

/* ─── Module-level cache ────────────────────────────────── */

const chartCache: Record<string, ChartData> = {};
const chartCacheLoaded: Record<string, boolean> = {};

/* ─── Hook ──────────────────────────────────────────────── */

export function useAiMessagesChart(period: Period = '24H') {
  const [data, setData] = useState<ChartData>(() => {
    if (chartCache[period]) return chartCache[period];
    try {
      const stored = localStorage.getItem(`cache:vyxel_ai_messages_chart_${period}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.points) {
          parsed.points = parsed.points.map((p: any) => ({ ...p, date: new Date(p.date) }));
        }
        return parsed;
      }
    } catch {}
    return {
      points: [],
      total: 0,
      peak: 0,
      changePercent: null,
      subtitle: PERIOD_CONFIG[period].subtitle,
    };
  });

  const [loading, setLoading] = useState(() => {
    if (chartCacheLoaded[period]) return false;
    try {
      if (localStorage.getItem(`cache:vyxel_ai_messages_chart_${period}`)) return false;
    } catch {}
    return true;
  });
  const [isUpdating, setIsUpdating] = useState(false);
  const requestIdRef = useRef(0);
  const userIdRef = useRef<string | null>(null);
  const pageIdsRef = useRef<string[]>([]);

  const fetch = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    if (!chartCacheLoaded[period]) setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      
      userIdRef.current = user.id;

      // Get user's page IDs for realtime filter
      const { data: pages } = await supabase
        .from('facebook_pages')
        .select('page_id')
        .eq('user_id', user.id);
      
      pageIdsRef.current = (pages ?? []).map((p: { page_id: string }) => p.page_id);

      const cfg = PERIOD_CONFIG[period];
      const now = new Date();
      const start = new Date(now.getTime() - cfg.offsetMs);

      // Current period
      const { data: rows, error } = await fetchBuckets(
        user.id, cfg.bucket, start.toISOString(), now.toISOString(),
      );

      if (error) {
        console.error('[useAiMessagesChart]', error.message);
        return;
      }

      // Guard against stale responses from prior period changes
      if (requestId !== requestIdRef.current) return;

      const points = fillBuckets(rows ?? [], period, start, now);
      const total = points.reduce((s, p) => s + p.value, 0);
      const peak = Math.max(...points.map((p) => p.value), 0);

      // Prior period for % change
      const priorStart = new Date(start.getTime() - cfg.offsetMs);
      const { data: priorRows } = await fetchBuckets(
        user.id, cfg.bucket, priorStart.toISOString(), start.toISOString(),
      );

      if (requestId !== requestIdRef.current) return;

      const priorTotal = (priorRows ?? []).reduce((s, r) => s + r.msg_count, 0);
      const changePercent =
        priorTotal > 0 ? Math.round(((total - priorTotal) / priorTotal) * 1000) / 10 : null;

      const newData = { points, total, peak, changePercent, subtitle: cfg.subtitle };
      chartCache[period] = newData;
      chartCacheLoaded[period] = true;
      try {
        localStorage.setItem(`cache:vyxel_ai_messages_chart_${period}`, JSON.stringify(newData));
      } catch {}
      setData(newData);
    } catch (err) {
      console.error('[useAiMessagesChart]', err);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [period]);

  // Ref for realtime callback
  const fetchRef = useRef(fetch);
  fetchRef.current = fetch;

  useEffect(() => { fetch(); }, [fetch]);

  // Supabase Realtime subscription for live updates
  useEffect(() => {
    const userId = userIdRef.current;
    const pageIds = pageIdsRef.current;
    if (!userId || pageIds.length === 0) return;

    // Trigger update animation and refetch
    const triggerUpdate = () => {
      setIsUpdating(true);
      setTimeout(() => setIsUpdating(false), 600);
      fetchRef.current();
    };

    // Subscribe to chat_logs for new AI messages
    const filterValue = pageIds.join(',');
    const channel = supabase
      .channel('ai_messages_chart')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_logs',
          filter: `page_id=in.(${filterValue})`,
        },
        triggerUpdate
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [data.total]); // Re-subscribe when pageIds are resolved

  return { data, loading, refetch: fetch, isUpdating };
}
