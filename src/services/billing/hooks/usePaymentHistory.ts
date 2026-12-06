/**
 * src/services/billing/hooks/usePaymentHistory.ts
 * Fetches payment history records for the current user.
 * Joins with plans table to get plan names.
 *
 * Auto-cleanup: pending payments older than PENDING_EXPIRY_DAYS are
 * deleted from Supabase on every fetch (fire-and-forget).
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../../supabase';
import type { PaymentHistoryRecord } from '../types';

/** Pending payments older than this many days are auto-deleted. */
const PENDING_EXPIRY_DAYS = 7;

interface UsePaymentHistoryReturn {
    /** Payment history records, newest first */
    payments: PaymentHistoryRecord[];
    /** Whether history is currently loading */
    loading: boolean;
    /** Error message if fetch failed */
    error: string | null;
    /** Re-fetch payment history */
    refetch: () => Promise<void>;
    /** Delete a pending payment record by ID — optimistic, no page reload */
    removePayment: (id: string) => Promise<void>;
}

/**
 * Deletes all pending payment rows for a user that are older than
 * PENDING_EXPIRY_DAYS. Runs fire-and-forget — never throws.
 */
async function purgeExpiredPendingPayments(userId: string): Promise<void> {
    try {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - PENDING_EXPIRY_DAYS);

        const { error } = await supabase
            .from('payment_history')
            .delete()
            .eq('user_id', userId)
            .eq('status', 'pending')
            .lt('created_at', cutoff.toISOString());

        if (error) {
            console.error('[billing] Auto-purge expired pending failed:', error);
        }
    } catch (err) {
        console.error('[billing] Auto-purge error:', err);
    }
}

/**
 * Fetches payment history for the authenticated user.
 * Joins with plans table to include plan names.
 * Auto-purges stale pending payments on every fetch.
 */
export function usePaymentHistory(): UsePaymentHistoryReturn {
    const [payments, setPayments] = useState<PaymentHistoryRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchHistory = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setError('Not authenticated');
                return;
            }

            // Auto-purge stale pending rows before fetching fresh data
            await purgeExpiredPendingPayments(user.id);

            const { data, error: queryError } = await supabase
                .from('payment_history')
                .select(`
                    id,
                    user_id,
                    plan_id,
                    chargily_checkout_id,
                    amount,
                    status,
                    payment_method,
                    metadata,
                    created_at,
                    paid_at,
                    plans ( name )
                `)
                .eq('user_id', user.id)
                .order('created_at', { ascending: false })
                .limit(50);

            if (queryError) {
                console.error('[billing] Payment history query error:', queryError);
                setError('Failed to load payment history');
                return;
            }

            // Flatten the joined plan name
            const records: PaymentHistoryRecord[] = (data || []).map((row: Record<string, unknown>) => ({
                ...row,
                plan_name: (row.plans as { name: string } | null)?.name || 'Unknown',
            })) as PaymentHistoryRecord[];

            setPayments(records);
        } catch (err) {
            console.error('[billing] Payment history fetch error:', err);
            setError(err instanceof Error ? err.message : 'Failed to load payment history');
        } finally {
            setLoading(false);
        }
    }, []);

    /**
     * Optimistically removes a pending payment from local state, then
     * deletes it from Supabase scoped to both id AND user_id so RLS
     * policies are satisfied. Rolls back on any failure.
     */
    const removePayment = useCallback(async (id: string) => {
        // Snapshot for rollback
        const snapshot = payments;

        // Instant optimistic removal
        setPayments(prev => prev.filter(p => p.id !== id));

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                console.error('[billing] removePayment: user not authenticated');
                setPayments(snapshot);
                return;
            }

            const { error: deleteError, count } = await supabase
                .from('payment_history')
                .delete({ count: 'exact' })
                .eq('id', id)
                .eq('user_id', user.id)
                .eq('status', 'pending');

            if (deleteError) {
                console.error('[billing] Cancel delete failed:', deleteError);
                setPayments(snapshot);
                return;
            }

            // count === 0 means RLS blocked it or row didn't exist — rollback
            if ((count ?? 0) === 0) {
                console.warn('[billing] Cancel delete matched 0 rows — rolling back');
                setPayments(snapshot);
            }
        } catch (err) {
            console.error('[billing] Cancel delete error:', err);
            setPayments(snapshot);
        }
    }, [payments]);

    useEffect(() => {
        fetchHistory();
    }, [fetchHistory]);

    return { payments, loading, error, refetch: fetchHistory, removePayment };
}
