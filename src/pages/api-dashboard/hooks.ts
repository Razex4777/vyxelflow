/**
 * API Section — Shared Hooks for Supabase data fetching
 * ======================================================
 * Centralizes all API management data fetching (keys, usage, models, bans).
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../supabase';

// ─── Types ────────────────────────────────────────

export interface ApiKey {
  id: string;
  user_id: string;
  key_prefix: string;
  name: string;
  permissions: string[];
  total_requests: number | null;
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface DailyUsage {
  date: string;
  total_requests: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_errors: number;
  avg_latency_ms: number;
}

export interface UsageLog {
  id: string;
  model: string;
  provider: string;
  endpoint: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  latency_ms: number;
  status_code: number;
  is_stream: boolean;
  error_type: string | null;
  error_message: string | null;
  created_at: string;
}

export interface ModelBreakdown {
  model: string;
  count: number;
  percentage: number;
}

export interface BanRecord {
  id: string;
  user_id: string;
  ban_type: string;
  severity: string;
  reason: string;
  is_active: boolean;
  banned_at: string;
  expires_at: string | null;
}

export interface RateLimitState {
  minute_count: number;
  minute_reset_at: string;
  hour_count: number;
  day_count: number;
  month_count: number;
  is_throttled: boolean;
  throttled_until: string | null;
  consecutive_errors: number;
}

// ─── Hook: API Keys ─────────────────────────────────

export function useApiKeys() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchKeys = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const { data, error } = await (supabase as any)
        .from('api_keys')
        .select('id, user_id, key_prefix, name, permissions, total_requests, last_used_at, expires_at, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && data) setKeys(data as ApiKey[]);
    } catch (err) {
      console.error('[useApiKeys] Error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchKeys(); }, [fetchKeys]);

  return { keys, loading, refetch: fetchKeys };
}

// ─── Hook: Usage Analytics (parameterized time range) ──

export function useUsageAnalytics(days = 30) {
  const [daily, setDaily] = useState<DailyUsage[]>([]);
  const [recentLogs, setRecentLogs] = useState<UsageLog[]>([]);
  const [modelBreakdown, setModelBreakdown] = useState<ModelBreakdown[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalRequests: 0,
    totalTokens: 0,
    avgLatency: 0,
    errorRate: 0,
    successRate: 0,
  });

  const fetchUsage = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      // Fetch daily aggregates
      const { data: dailyData } = await (supabase as any)
        .from('api_usage_daily')
        .select('*')
        .eq('user_id', user.id)
        .gte('date', startDate.toISOString().split('T')[0])
        .order('date', { ascending: true }) as { data: DailyUsage[] | null };

      if (dailyData) {
        const typed = dailyData as DailyUsage[];
        setDaily(typed);
        const totReq = typed.reduce((a, d) => a + d.total_requests, 0);
        const totTok = typed.reduce((a, d) => a + d.total_input_tokens + d.total_output_tokens, 0);
        const totErr = typed.reduce((a, d) => a + d.total_errors, 0);
        const avgLat = typed.length > 0
          ? typed.reduce((a, d) => a + d.avg_latency_ms, 0) / typed.length
          : 0;

        setStats({
          totalRequests: totReq,
          totalTokens: totTok,
          avgLatency: Math.round(avgLat),
          errorRate: totReq > 0 ? Math.round((totErr / totReq) * 100) : 0,
          successRate: totReq > 0 ? Math.round(((totReq - totErr) / totReq) * 100) : 0,
        });
      }

      // Fetch recent logs (scoped to time range, up to 100)
      const { data: logsData } = await (supabase as any)
        .from('api_usage_logs')
        .select('id, model, provider, endpoint, input_tokens, output_tokens, total_tokens, latency_ms, status_code, is_stream, error_type, error_message, created_at')
        .eq('user_id', user.id)
        .gte('created_at', startDate.toISOString())
        .order('created_at', { ascending: false })
        .limit(100);

      if (logsData) {
        const typed = logsData as UsageLog[];
        setRecentLogs(typed);

        // Build model breakdown from logs
        const modelCounts: Record<string, number> = {};
        typed.forEach(log => {
          const m = log.model || 'unknown';
          modelCounts[m] = (modelCounts[m] || 0) + 1;
        });

        const total = typed.length;
        const breakdown: ModelBreakdown[] = Object.entries(modelCounts)
          .map(([model, count]) => ({
            model,
            count,
            percentage: total > 0 ? Math.round((count / total) * 100) : 0,
          }))
          .sort((a, b) => b.count - a.count);

        setModelBreakdown(breakdown);
      }
    } catch (err) {
      console.error('[useUsageAnalytics] Error:', err);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { fetchUsage(); }, [fetchUsage]);

  return { daily, recentLogs, modelBreakdown, stats, loading, refetch: fetchUsage };
}

// ─── Hook: Ban Status ───────────────────────────────

export function useBanStatus() {
  const [bans, setBans] = useState<BanRecord[]>([]);
  const [rateLimits, setRateLimits] = useState<RateLimitState | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchBans = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const { data: bansData } = await (supabase as any)
        .from('api_bans')
        .select('*')
        .eq('user_id', user.id)
        .order('banned_at', { ascending: false })
        .limit(20);

      if (bansData) setBans(bansData as BanRecord[]);

      const { data: rlData } = await (supabase as any)
        .from('api_rate_limits')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (rlData) setRateLimits(rlData as RateLimitState);
    } catch (err) {
      console.error('[useBanStatus] Error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchBans(); }, [fetchBans]);

  return { bans, rateLimits, loading, refetch: fetchBans };
}
