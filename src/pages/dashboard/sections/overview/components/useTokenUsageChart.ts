import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../../../../supabase/core/client';
import type { Period } from './useAiMessagesChart';

/* ─── Chart data types ──────────────────────────────────── */

export interface TokenChartPoint {
  label: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  callCount: number;
  date: Date;
}

export interface TokenChartData {
  points: TokenChartPoint[];
  totalInput: number;
  totalOutput: number;
  totalTokens: number;
  totalCalls: number;
  peakTokens: number;
  changePercent: number | null;
  changePercentInput: number | null;
  changePercentOutput: number | null;
  subtitle: string;
}

/* ─── Period configuration ──────────────────────────────── */

interface PeriodConfig {
  bucket: string;
  offsetMs: number;
  labelFormat: (d: Date) => string;
  subtitle: string;
}

const PERIOD_CONFIG: Record<Period, PeriodConfig> = {
  '24H': {
    bucket: 'hour',
    offsetMs: 24 * 60 * 60 * 1000,
    labelFormat: (d) => d.toLocaleTimeString('en-US', { hour: '2-digit', hour12: true }).replace(' ', ''),
    subtitle: 'Hourly token usage — last 24 hours',
  },
  '7D': {
    bucket: 'day',
    offsetMs: 7 * 24 * 60 * 60 * 1000,
    labelFormat: (d) => d.toLocaleDateString('en-US', { weekday: 'short' }),
    subtitle: 'Daily token usage — last 7 days',
  },
  '1M': {
    bucket: 'day',
    offsetMs: 30 * 24 * 60 * 60 * 1000,
    labelFormat: (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    subtitle: 'Daily token usage — last 30 days',
  },
  '1Y': {
    bucket: 'month',
    offsetMs: 365 * 24 * 60 * 60 * 1000,
    labelFormat: (d) => d.toLocaleDateString('en-US', { month: 'short' }),
    subtitle: 'Monthly token usage — last 12 months',
  },
};

/* ─── RPC row type ──────────────────────────────────────── */

interface TokenBucketRow {
  bucket: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  call_count: number;
}

/* ─── Fill empty buckets ────────────────────────────────── */

function fillBuckets(
  rows: TokenBucketRow[],
  period: Period,
  start: Date,
  end: Date,
): TokenChartPoint[] {
  const cfg = PERIOD_CONFIG[period];

  const map = new Map<string, TokenBucketRow>();
  for (const r of rows) {
    const normalized = new Date(r.bucket).toISOString();
    map.set(normalized, r);
  }

  const points: TokenChartPoint[] = [];
  const cursor = new Date(start);

  const increment = (d: Date) => {
    if (cfg.bucket === 'hour') d.setUTCHours(d.getUTCHours() + 1);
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
    const row = map.get(key);
    points.push({
      label: cfg.labelFormat(new Date(cursor)),
      inputTokens: row?.input_tokens ?? 0,
      outputTokens: row?.output_tokens ?? 0,
      totalTokens: row?.total_tokens ?? 0,
      callCount: row?.call_count ?? 0,
      date: new Date(cursor),
    });
    increment(cursor);
  }

  return points;
}

/* ─── RPC helper ────────────────────────────────────────── */

async function fetchTokenBuckets(
  userId: string,
  bucket: string,
  startDate: string,
  endDate: string,
): Promise<{ data: TokenBucketRow[] | null; error: { message: string } | null }> {
  // Pass dates as plain strings to avoid PostgreSQL function overload ambiguity
  // The function expects: p_user_id, p_bucket, p_start_date, p_end_date
  const { data, error } = await (supabase.rpc as any)('get_token_usage_by_bucket', {
    p_user_id: userId,
    p_bucket: bucket,
    p_start_date: startDate,
    p_end_date: endDate,
  });
  return { data, error: error as { message: string } | null };
}

/* ─── Hook ──────────────────────────────────────────────── */

const EMPTY: TokenChartData = {
  points: [],
  totalInput: 0,
  totalOutput: 0,
  totalTokens: 0,
  totalCalls: 0,
  peakTokens: 0,
  changePercent: null,
  changePercentInput: null,
  changePercentOutput: null,
  subtitle: '',
};

/* ─── Module-level cache ────────────────────────────────── */

const tokenChartCache: Record<string, TokenChartData> = {};
const tokenChartCacheLoaded: Record<string, boolean> = {};

export function useTokenUsageChart(period: Period = '24H') {
  const [data, setData] = useState<TokenChartData>(() => {
    if (tokenChartCache[period]) return tokenChartCache[period];
    try {
      const stored = localStorage.getItem(`cache:vyxel_token_chart_${period}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.points) {
          parsed.points = parsed.points.map((p: any) => ({ ...p, date: new Date(p.date) }));
        }
        return parsed;
      }
    } catch {}
    return { ...EMPTY, subtitle: PERIOD_CONFIG[period].subtitle };
  });

  const [loading, setLoading] = useState(() => {
    if (tokenChartCacheLoaded[period]) return false;
    try {
      if (localStorage.getItem(`cache:vyxel_token_chart_${period}`)) return false;
    } catch {}
    return true;
  });

  const fetchData = useCallback(async () => {
    if (!tokenChartCacheLoaded[period]) setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const cfg = PERIOD_CONFIG[period];
      const now = new Date();
      const start = new Date(now.getTime() - cfg.offsetMs);

      // Current period - pass ISO strings directly
      const { data: rows, error } = await fetchTokenBuckets(
        user.id, cfg.bucket, start.toISOString(), now.toISOString(),
      );

      if (error) {
        console.error('[useTokenUsageChart]', error.message);
        return;
      }

      const points = fillBuckets(rows ?? [], period, start, now);
      const totalInput = points.reduce((s, p) => s + p.inputTokens, 0);
      const totalOutput = points.reduce((s, p) => s + p.outputTokens, 0);
      const totalTokens = points.reduce((s, p) => s + p.totalTokens, 0);
      const totalCalls = points.reduce((s, p) => s + p.callCount, 0);
      const peakTokens = Math.max(...points.map((p) => p.totalTokens), 0);

      // Prior period for % change
      const priorStart = new Date(start.getTime() - cfg.offsetMs);
      const { data: priorRows } = await fetchTokenBuckets(
        user.id, cfg.bucket, priorStart.toISOString(), start.toISOString(),
      );

      const priorTotal = (priorRows ?? []).reduce((s, r) => s + r.total_tokens, 0);
      const priorInput = (priorRows ?? []).reduce((s, r) => s + r.input_tokens, 0);
      const priorOutput = (priorRows ?? []).reduce((s, r) => s + r.output_tokens, 0);
      const changePercent =
        priorTotal > 0 ? Math.round(((totalTokens - priorTotal) / priorTotal) * 1000) / 10 : null;
      const changePercentInput =
        priorInput > 0 ? Math.round(((totalInput - priorInput) / priorInput) * 1000) / 10 : null;
      const changePercentOutput =
        priorOutput > 0 ? Math.round(((totalOutput - priorOutput) / priorOutput) * 1000) / 10 : null;

      const newData: TokenChartData = { points, totalInput, totalOutput, totalTokens, totalCalls, peakTokens, changePercent, changePercentInput, changePercentOutput, subtitle: cfg.subtitle };
      tokenChartCache[period] = newData;
      tokenChartCacheLoaded[period] = true;
      try {
        localStorage.setItem(`cache:vyxel_token_chart_${period}`, JSON.stringify(newData));
      } catch {}
      setData(newData);
    } catch (err) {
      console.error('[useTokenUsageChart]', err);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Supabase Realtime — refetch chart when token_usage changes
  const fetchDataRef = useRef(fetchData);
  fetchDataRef.current = fetchData;
  const userIdRef = useRef<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  // Capture userId after first fetch
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) userIdRef.current = user.id;
    })();
  }, []);

  useEffect(() => {
    const userId = userIdRef.current;
    if (!userId) return;

    const channel = supabase
      .channel(`token_chart_${userId}_${period}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'token_usage',
          filter: `user_id=eq.${userId}`,
        },
        () => { 
          setIsUpdating(true);
          setTimeout(() => setIsUpdating(false), 600);
          fetchDataRef.current(); 
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [period, data.totalTokens]); // re-subscribe once userId is resolved

  return { data, loading, refetch: fetchData, isUpdating };
}
