/**
 * src/services/billing/constants.ts
 * Billing configuration constants.
 */

/** Plan UUIDs from Supabase — maps plan names to their database IDs */
export const PLAN_IDS = {
    STARTER: '6b382247-d899-4d15-9c3f-015654163097',
    LITE: '8a0c0fca-e447-4297-9395-dae5c3c94b4b',
    PRO: '348dbf23-8335-492a-bf28-04755d3053ba',
    BUSINESS: 'a1ceb834-b31e-4dc0-b00b-fbdce51637fc',
    LITE_ANNUAL: '0b7bbe1a-3a7b-4b41-bfa8-6e44050d08b2',
    PRO_ANNUAL: '21fcd0fc-93a3-449a-bb40-59e590daa0ef',
    BUSINESS_ANNUAL: '9bd44cce-cf24-48ad-a2cf-243418374d1a',
} as const;

/** Billing worker URL — the edge-billing Cloudflare Worker endpoint */
export const BILLING_WORKER_URL = import.meta.env.VITE_EDGE_BILLING_URL || 'http://localhost:8787';

/** Number of days in a billing cycle */
export const BILLING_CYCLE_DAYS = 30;

/** Number of days in an annual billing cycle */
export const ANNUAL_BILLING_CYCLE_DAYS = 365;

/** Plan display prices (in DZD) */
export const PLAN_PRICES = {
    Starter: 0,
    Lite: 1_900,
    Pro: 3_900,
    Business: 8_900,
    'Lite Annual': 19_000,
    'Pro Annual': 39_000,
    'Business Annual': 89_000,
} as const;
