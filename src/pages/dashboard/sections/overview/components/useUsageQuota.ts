import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../../../../supabase/core';

/* ─── Types ─────────────────────────────────────────────── */

export interface UsageQuota {
  used: number;               // total tokens consumed this cycle
  limit: number;              // plan's monthly_token_limit (0 = unlimited)
  percentage: number;         // 0-100
  remaining: number;
  planName: string;
  daysUntilReset: number | null;
  /** Breakdown by source */
  messengerTokens: number;
  dashboardTokens: number;
  totalCalls: number;
}

const EMPTY: UsageQuota = {
  used: 0, limit: 0, percentage: 0, remaining: 0,
  planName: 'Starter', daysUntilReset: null,
  messengerTokens: 0, dashboardTokens: 0, totalCalls: 0,
};

/** Convert a Date or ISO string to YYYY-MM-DD for usage_date filtering */
function toDateString(d: Date | string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toISOString().slice(0, 10);
}

let globalCachedQuota: UsageQuota | null = null;

/* ─── Hook ──────────────────────────────────────────────── */

/**
 * Fetches the current user's token usage from the `token_usage` table
 * and compares it against the plan's `monthly_token_limit`.
 * Subscribes to Supabase Realtime for live updates.
 */
export function useUsageQuota() {
  const [quota, setQuota] = useState<UsageQuota>(() => {
    if (globalCachedQuota) return globalCachedQuota;
    try {
      const stored = localStorage.getItem('cache:vyxel_usage_quota');
      if (stored) return JSON.parse(stored);
    } catch {}
    return EMPTY;
  });

  const [loading, setLoading] = useState(() => {
    if (globalCachedQuota) return false;
    try {
      if (localStorage.getItem('cache:vyxel_usage_quota')) return false;
    } catch {}
    return true;
  });
  const [error, setError] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);

  const fetchQuota = useCallback(async () => {
    try {
      if (!globalCachedQuota) setLoading(true);
      setError(null);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setQuota(EMPTY); return; }
      userIdRef.current = user.id;

      // 1. Profile → plan token limit
      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('plan:plans(name, monthly_token_limit)')
        .eq('id', user.id)
        .single();

      if (profErr) { setError(profErr.message); return; }

      // 2. Active subscription → reset date + cycle start
      const { data: subRows } = await supabase
        .from('subscriptions')
        .select('expires_at, started_at')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .limit(1);

      const sub = (subRows && subRows.length > 0) ? subRows[0] : null;

      // 3. Determine billing cycle window
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const expiresAt = (sub as any)?.expires_at as string | null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const startedAt = (sub as any)?.started_at as string | null;

      let cycleStartDate: string;

      if (startedAt && expiresAt) {
        const expiryDate = new Date(expiresAt);
        const startDate = new Date(startedAt);
        const cycleDays = Math.round((expiryDate.getTime() - startDate.getTime()) / 86_400_000);

        if (cycleDays > 35) {
          // Annual plan — use rolling 30-day window
          cycleStartDate = toDateString(new Date(Date.now() - 30 * 86_400_000));
        } else {
          // Monthly plan — count from started_at
          cycleStartDate = toDateString(startedAt);
        }
      } else {
        // No active subscription — use last 30 days
        cycleStartDate = toDateString(new Date(Date.now() - 30 * 86_400_000));
      }

      // 4. Sum tokens from token_usage table for this billing cycle
      const { data: tokenRows, error: tokenErr } = await supabase
        .from('token_usage')
        .select('source, total_tokens, call_count')
        .eq('user_id', user.id)
        .gte('usage_date', cycleStartDate);

      if (tokenErr) {
        console.warn('[useUsageQuota] Token query error:', tokenErr.message);
      }

      let messengerTokens = 0;
      let dashboardTokens = 0;
      let totalCalls = 0;

      for (const row of tokenRows ?? []) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tokens = (row as any).total_tokens ?? 0;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const calls = (row as any).call_count ?? 1;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const source = (row as any).source as string;
        if (source === 'dashboard_agent') {
          dashboardTokens += tokens;
        } else {
          messengerTokens += tokens;
        }
        totalCalls += calls;
      }

      const used = messengerTokens + dashboardTokens;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const plan = (profile as any)?.plan;
      const planName: string = plan?.name ?? 'Starter';
      const limit: number = plan?.monthly_token_limit ?? 0;

      // Days until subscription expires / resets
      let daysUntilReset: number | null = null;
      if (expiresAt) {
        const diff = new Date(expiresAt).getTime() - Date.now();
        daysUntilReset = Math.max(0, Math.ceil(diff / 86_400_000));
      }

      const percentage = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
      const remaining = limit > 0 ? Math.max(0, limit - used) : 0;

      const newQuota = { used, limit, percentage, remaining, planName, daysUntilReset, messengerTokens, dashboardTokens, totalCalls };
      globalCachedQuota = newQuota;
      try {
        localStorage.setItem('cache:vyxel_usage_quota', JSON.stringify(newQuota));
      } catch {}
      setQuota(newQuota);
    } catch (err) {
      console.error('[useUsageQuota]', err);
      setError('Failed to load usage data');
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => { fetchQuota(); }, [fetchQuota]);

  // Supabase Realtime — refetch quota when token_usage changes
  const fetchQuotaRef = useRef(fetchQuota);
  fetchQuotaRef.current = fetchQuota;
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    const userId = userIdRef.current;
    if (!userId) return;

    const channel = supabase
      .channel(`usage_quota_${userId}`)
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
          fetchQuotaRef.current(); 
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [quota.used]); // re-subscribe once userId is resolved after first fetch

  return { quota, loading, error, refetch: fetchQuota, isUpdating };
}
