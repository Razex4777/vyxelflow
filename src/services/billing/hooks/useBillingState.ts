/**
 * src/services/billing/hooks/useBillingState.ts
 * Hook that provides the complete billing state: current plan, subscription, and derived values.
 */

import { useState, useEffect, useCallback } from 'react';
import { plansService } from '../../../supabase/plans';
import { subscriptionsService } from '../../../supabase/subscriptions';
import { supabase } from '../../../supabase';
import { PLAN_IDS } from '../constants';
import type { BillingState, BillingPlan, BillingSubscription } from '../types';

/**
 * Provides the complete billing state for the current user.
 * Combines plan info, subscription status, and derived billing metrics.
 * Auto-refreshes on window focus (catches webhook-activated plans).
 */
export function useBillingState(): BillingState {
    const [currentPlan, setCurrentPlan] = useState<BillingPlan | null>(null);
    const [subscription, setSubscription] = useState<BillingSubscription | null>(null);
    const [autoRenew, setAutoRenew] = useState(true);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchBillingState = useCallback(async (isInitial = false) => {
        try {
            // Only show loading spinner on initial fetch — background refetches update silently
            if (isInitial) setLoading(true);
            setError(null);

            // Get the current user's profile to find their plan_id
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setError('Not authenticated');
                return;
            }

            const { data: profile } = await supabase
                .from('profiles')
                .select('plan_id, auto_renew')
                .eq('id', user.id)
                .single() as { data: { plan_id: string | null; auto_renew?: boolean } | null };

            // Fetch the plan details
            const planId = profile?.plan_id || PLAN_IDS.STARTER;
            const plan = await plansService.getPlanById(planId);
            setCurrentPlan(plan as BillingPlan | null);

            // Set auto-renew from profile (default true)
            setAutoRenew(profile?.auto_renew ?? true);

            // Fetch the active subscription (if exists)
            const sub = await subscriptionsService.getActiveSubscription();
            setSubscription(sub as BillingSubscription | null);
        } catch (err) {
            console.error('[billing] Failed to fetch billing state:', err);
            setError(err instanceof Error ? err.message : 'Failed to load billing info');
        } finally {
            if (isInitial) setLoading(false);
        }
    }, []);

    // Initial fetch (with loading spinner)
    useEffect(() => {
        fetchBillingState(true);
    }, [fetchBillingState]);

    // Auto-refresh when the window regains focus
    // This catches the case where the user paid on Chargily and came back
    useEffect(() => {
        const handleFocus = () => {
            fetchBillingState();
        };

        window.addEventListener('focus', handleFocus);
        return () => window.removeEventListener('focus', handleFocus);
    }, [fetchBillingState]);

    /**
     * Toggle auto_renew on the user's profile and active subscription.
     * Optimistically updates local state, rolls back on failure.
     */
    const toggleAutoRenew = useCallback(async () => {
        const newValue = !autoRenew;
        setAutoRenew(newValue); // optimistic

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Update profile
            const { error: profileErr } = await supabase
                .from('profiles')
                .update({ auto_renew: newValue } as never)
                .eq('id', user.id);

            if (profileErr) throw profileErr;

            // Update active subscription (if exists)
            if (subscription?.id) {
                const { error: subErr } = await supabase
                    .from('subscriptions')
                    .update({ auto_renew: newValue } as never)
                    .eq('id', subscription.id);

                if (subErr) throw subErr;
            }
        } catch (err) {
            console.error('[billing] Failed to toggle auto-renew:', err);
            setAutoRenew(!newValue); // rollback
        }
    }, [autoRenew, subscription?.id]);

    // Derive billing metrics
    const isFreePlan = currentPlan?.id === PLAN_IDS.STARTER || currentPlan?.price === 0;

    const remainingDays = (() => {
        if (!subscription?.expires_at) return null;
        const expiresAt = new Date(subscription.expires_at);
        const now = new Date();
        const diffMs = expiresAt.getTime() - now.getTime();
        const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        return days > 0 ? days : 0;
    })();

    const isExpired = remainingDays !== null && remainingDays <= 0;

    return {
        currentPlan,
        subscription,
        remainingDays,
        isFreePlan,
        isExpired,
        autoRenew,
        loading,
        error,
        refetch: fetchBillingState,
        toggleAutoRenew,
    };
}
