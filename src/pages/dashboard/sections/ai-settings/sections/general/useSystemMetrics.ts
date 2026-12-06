import { useState, useEffect } from 'react';
import { supabase } from '../../../../../../supabase';

export interface SystemMetrics {
  totalUsers: number;
  totalMessages: number;
  blockedUsers: number;
  activePages: number;
}

const ZERO: SystemMetrics = {
  totalUsers: 0,
  totalMessages: 0,
  blockedUsers: 0,
  activePages: 0,
};

export const useSystemMetrics = () => {
  const [metrics, setMetrics] = useState<SystemMetrics>(ZERO);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchMetrics = async () => {
      try {
        const [users, messages, blocked, pages] = await Promise.all([
          supabase.from('messenger_users').select('*', { count: 'exact', head: true }),
          supabase.from('chat_logs').select('*', { count: 'exact', head: true }),
          supabase.from('blacklisted_users').select('*', { count: 'exact', head: true }),
          supabase.from('facebook_pages').select('*', { count: 'exact', head: true }),
        ]);

        if (cancelled) return;

        // Surface per-table failures so silent zero-counts can be diagnosed.
        // Each table is independent — one failing should not blank the others.
        if (users.error) {
          console.error('[useSystemMetrics] messenger_users count failed:', users.error);
        }
        if (messages.error) {
          console.error('[useSystemMetrics] chat_logs count failed:', messages.error);
        }
        if (blocked.error) {
          console.error('[useSystemMetrics] blacklisted_users count failed:', blocked.error);
        }
        if (pages.error) {
          console.error('[useSystemMetrics] facebook_pages count failed:', pages.error);
        }

        setMetrics({
          totalUsers: users.error ? 0 : users.count ?? 0,
          totalMessages: messages.error ? 0 : messages.count ?? 0,
          blockedUsers: blocked.error ? 0 : blocked.count ?? 0,
          activePages: pages.error ? 0 : pages.count ?? 0,
        });
        setError(null);
      } catch (err) {
        const wrapped = err instanceof Error ? err : new Error(String(err));
        console.error('[useSystemMetrics] fetch failed:', wrapped);
        if (!cancelled) setError(wrapped);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchMetrics();
    return () => {
      cancelled = true;
    };
  }, []);

  return { metrics, loading, error };
};
