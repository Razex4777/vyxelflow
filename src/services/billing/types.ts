/**
 * src/services/billing/types.ts
 * Frontend TypeScript types for the billing system.
 */

export interface CheckoutRequest {
    plan_id: string;
}

export interface CheckoutResponse {
    checkout_url: string;
    checkout_id: string;
}

export interface BillingState {
    currentPlan: BillingPlan | null;
    subscription: BillingSubscription | null;
    remainingDays: number | null;
    isFreePlan: boolean;
    isExpired: boolean;
    autoRenew: boolean;
    loading: boolean;
    error: string | null;
    refetch: () => Promise<void>;
    toggleAutoRenew: () => Promise<void>;
}

export interface BillingPlan {
    id: string;
    name: string;
    price: number;
    billing_cycle: 'monthly' | 'annual';
    benefits: string[];
    is_active: boolean;
}

export interface BillingSubscription {
    id: string;
    user_id: string;
    plan_id: string;
    status: 'active' | 'canceled' | 'expired';
    started_at: string;
    expires_at: string | null;
    auto_renew: boolean;
    created_at: string;
}

/** A single record from the payment_history table */
export interface PaymentHistoryRecord {
    id: string;
    user_id: string;
    plan_id: string;
    chargily_checkout_id: string | null;
    amount: number;
    status: 'pending' | 'paid' | 'failed' | 'expired';
    payment_method: string | null;
    metadata: Record<string, unknown>;
    created_at: string;
    paid_at: string | null;
    /** Joined plan name (from plans table) */
    plan_name?: string;
}

/** Payment modal status phases */
export type PaymentPhase = 'waiting' | 'success' | 'failed' | 'idle';

/** Data needed to generate a PDF invoice */
export interface InvoiceData {
    invoiceNumber: string;
    date: string;
    customerName: string;
    customerEmail: string;
    planName: string;
    amount: number;
    currency: string;
    paymentMethod: string | null;
    checkoutId: string;
    status: string;
    /** Billing cycle for the plan (e.g. 'monthly' | 'annual'). Defaults to 'Monthly' in PDF. */
    billingCycle?: string;
}
