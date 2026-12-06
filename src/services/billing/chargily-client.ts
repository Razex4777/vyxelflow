/**
 * src/services/billing/chargily-client.ts
 * Frontend client that calls the edge-billing Cloudflare Worker.
 * Handles authentication via Supabase JWT.
 */

import { supabase } from '../../supabase';
import { BILLING_WORKER_URL } from './constants';
import type { CheckoutRequest, CheckoutResponse } from './types';

/**
 * Create a Chargily checkout session via the billing worker.
 * Redirects happen client-side after receiving the checkout URL.
 *
 * @param planId - The UUID of the plan to upgrade to
 * @returns The checkout URL and checkout ID from Chargily
 * @throws Error if the request fails or user is not authenticated
 */
export async function createCheckout(planId: string): Promise<CheckoutResponse> {
    // Get the current session token
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
        throw new Error('You must be logged in to upgrade your plan');
    }

    const body: CheckoutRequest = { plan_id: planId };

    const response = await fetch(`${BILLING_WORKER_URL}/create-checkout`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        const errorMessage = (errorData as { error?: string }).error || `Payment error (${response.status})`;

        // Handle specific error codes
        if (response.status === 401) {
            throw new Error('Session expired. Please log in again.');
        }
        if (response.status === 409) {
            throw new Error('You are already subscribed to this plan.');
        }

        throw new Error(errorMessage);
    }

    return response.json() as Promise<CheckoutResponse>;
}
