/**
 * src/services/billing/hooks/useCheckout.ts
 * Hook that handles the checkout flow:
 * 1. Calls the billing worker to get a checkout URL
 * 2. Opens Chargily in a new tab (user stays on dashboard)
 * 3. Returns checkout data so the PaymentModal can poll for status
 */

import { useState, useCallback, useRef } from 'react';
import { createCheckout } from '../chargily-client';
import { useToast } from '../../../global/contexts/ToastContext';

interface CheckoutResult {
    checkoutId: string;
    checkoutUrl: string;
}

interface UseCheckoutReturn {
    /** Initiate checkout — opens Chargily in a new tab, returns checkout data */
    initiateCheckout: (planId: string) => Promise<CheckoutResult | null>;
    /** Whether a checkout is currently being created */
    loading: boolean;
    /** Error message if checkout creation failed */
    error: string | null;
}

/**
 * Manages the checkout flow:
 * - Calls the billing worker → gets checkout URL + ID
 * - Opens the checkout URL in a new tab
 * - Returns the checkout data so the caller can start polling
 */
export function useCheckout(): UseCheckoutReturn {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const isProcessing = useRef(false);
    const { success, error: toastError, warning } = useToast();

    const initiateCheckout = useCallback(async (planId: string): Promise<CheckoutResult | null> => {
        // Prevent double-click
        if (isProcessing.current) return null;
        isProcessing.current = true;

        try {
            setLoading(true);
            setError(null);

            const { checkout_url, checkout_id } = await createCheckout(planId);

            // Open Chargily checkout in a new tab — user stays on dashboard
            const tab = window.open(checkout_url, '_blank');
            if (!tab) {
                // Popup blocked — show a warning with a direct link action
                warning('Popup blocked — click to open payment page', {
                    label: 'Open',
                    onClick: () => { window.open(checkout_url, '_blank'); },
                });
            } else {
                success('Payment tab opened!');
            }

            return { checkoutId: checkout_id, checkoutUrl: checkout_url };
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to create checkout';
            setError(message);
            toastError(message);
            console.error('[checkout] Error:', err);
            return null;
        } finally {
            setLoading(false);
            isProcessing.current = false;
        }
    }, [success, toastError, warning]);

    return { initiateCheckout, loading, error };
}
