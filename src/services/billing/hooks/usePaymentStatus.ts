/**
 * src/services/billing/hooks/usePaymentStatus.ts
 * Polls the payment_history table for real-time payment status changes.
 * Used by the PaymentModal to know when payment succeeds/fails.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../../supabase';
import type { PaymentPhase } from '../types';

const POLL_INTERVAL_MS = 3_000;
const MAX_POLL_DURATION_MS = 10 * 60 * 1_000; // 10 minutes max

interface UsePaymentStatusReturn {
    /** Current payment phase */
    phase: PaymentPhase;
    /** Payment method used (edahabia, cib, etc.) */
    paymentMethod: string | null;
    /** Start polling for a specific checkout */
    startPolling: (checkoutId: string) => void;
    /** Stop polling and reset */
    reset: () => void;
}

/**
 * Polls Supabase for payment status on a given checkout_id.
 * Transitions: idle → waiting → success | failed
 */
export function usePaymentStatus(): UsePaymentStatusReturn {
    const [phase, setPhase] = useState<PaymentPhase>('idle');
    const [paymentMethod, setPaymentMethod] = useState<string | null>(null);

    const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const checkoutIdRef = useRef<string | null>(null);

    const stopPolling = useCallback(() => {
        if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
        }
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
    }, []);

    const pollStatus = useCallback(async () => {
        const checkoutId = checkoutIdRef.current;
        if (!checkoutId) return;

        try {
            const { data, error } = await supabase
                .from('payment_history')
                .select('status, payment_method')
                .eq('chargily_checkout_id', checkoutId)
                .single() as { data: { status: string; payment_method: string | null } | null; error: unknown };

            if (error || !data) return; // Not found yet — webhook hasn't fired

            if (data.status === 'paid') {
                setPhase('success');
                setPaymentMethod(data.payment_method);
                stopPolling();
            } else if (data.status === 'failed' || data.status === 'expired') {
                setPhase('failed');
                stopPolling();
            }
            // 'pending' → keep polling
        } catch {
            // Silent — network errors during polling are expected
        }
    }, [stopPolling]);

    const startPolling = useCallback((checkoutId: string) => {
        // Clean up any existing polling
        stopPolling();

        checkoutIdRef.current = checkoutId;
        setPhase('waiting');
        setPaymentMethod(null);

        // Start interval polling
        pollingRef.current = setInterval(pollStatus, POLL_INTERVAL_MS);

        // Safety timeout — stop polling after max duration
        timeoutRef.current = setTimeout(() => {
            stopPolling();
            setPhase('failed'); // Treat timeout as failure
        }, MAX_POLL_DURATION_MS);
    }, [pollStatus, stopPolling]);

    const reset = useCallback(() => {
        stopPolling();
        setPhase('idle');
        setPaymentMethod(null);
        checkoutIdRef.current = null;
    }, [stopPolling]);

    // Cleanup on unmount
    useEffect(() => {
        return () => stopPolling();
    }, [stopPolling]);

    return { phase, paymentMethod, startPolling, reset };
}
