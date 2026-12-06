/**
 * Subscription Expiry Check — Supabase Edge Function
 * Runs daily via GitHub Actions cron (8 AM UTC).
 *
 * Responsibilities:
 *  1. Find subscriptions expiring within 5 days → send "expiring" notification
 *  2. Find subscriptions that have expired → mark expired, downgrade to Starter
 *  3. Both actions create in-app notifications + dispatch emails
 */

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { enforceDowngradeLimits, buildDowngradeSummaryText } from "./downgrade.ts";

const DAYS_BEFORE_EXPIRY_WARNING = 5;

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type",
};

// ─── Types ──────────────────────────────────────────────────

interface ExpiringSubscription {
    id: string;
    user_id: string;
    plan_id: string;
    expires_at: string;
    auto_renew: boolean;
}

interface PlanRow {
    name: string;
}

interface ProfileRow {
    email: string | null;
    full_name: string | null;
}

// ─── Helpers ────────────────────────────────────────────────

function daysUntil(dateStr: string): number {
    const now = new Date();
    const target = new Date(dateStr);
    const diffMs = target.getTime() - now.getTime();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
    });
}

async function insertNotification(
    supabase: ReturnType<typeof createClient>,
    params: {
        userId: string;
        type: string;
        category: string;
        severity: string;
        title: string;
        body: string;
        actionUrl?: string;
    }
): Promise<void> {
    const { error } = await supabase.from("notifications").insert({
        user_id: params.userId,
        type: params.type,
        category: params.category,
        severity: params.severity,
        title: params.title,
        body: params.body,
        action_url: params.actionUrl || null,
        action_data: {},
    });

    if (error) {
        console.error("[expiry-check] Failed to insert notification:", error);
    }
}

async function triggerEmail(
    supabaseUrl: string,
    supabaseKey: string,
    params: {
        userEmail: string;
        templateKey: string;
        title: string;
        body: string;
        actionUrl?: string;
        extraData?: Record<string, unknown>;
    }
): Promise<void> {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        const res = await fetch(
            `${supabaseUrl}/functions/v1/send-notification-email`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${supabaseKey}`,
                },
                body: JSON.stringify({
                    user_email: params.userEmail,
                    notification_type: "billing",
                    template_key: params.templateKey,
                    title: params.title,
                    body: params.body,
                    action_url: params.actionUrl,
                    extra_data: params.extraData,
                }),
                signal: controller.signal,
            }
        );

        clearTimeout(timeoutId);

        if (!res.ok) {
            const errText = await res.text();
            console.error(
                `[expiry-check] Email dispatch failed: ${res.status} - ${errText.slice(0, 200)}`
            );
        }
    } catch (err) {
        console.error("[expiry-check] Email dispatch error:", err);
    }
}

// ─── Main Handler ───────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") {
        return new Response(null, { headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    try {
        console.log("[expiry-check] Starting daily subscription expiry check");

        // ─── 0. Cleanup abandoned pending registrations ────────
        // Rows older than 24h are either: verified (deleted already) or abandoned (zombie)
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { error: cleanupErr, count: cleanedCount } = await supabase
            .from("pending_registrations")
            .delete({ count: "exact" })
            .lt("created_at", cutoff);

        if (cleanupErr) {
            console.error("[expiry-check] pending_registrations cleanup error:", cleanupErr);
        } else {
            console.log(`[expiry-check] Cleaned ${cleanedCount ?? 0} expired pending registrations`);
        }


        // Dynamically resolve Starter plan ID (never hardcode UUIDs)
        // Use .limit(1) instead of .single() to avoid failure if multiple free plans exist
        const { data: starterPlan, error: starterErr } = await supabase
            .from("plans")
            .select("id")
            .eq("price", 0)
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(1);

        if (starterErr || !starterPlan || starterPlan.length === 0) {
            console.error("[expiry-check] Could not resolve Starter plan:", starterErr);
            return new Response(
                JSON.stringify({ error: "Could not resolve Starter plan ID" }),
                { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        const starterPlanId = starterPlan[0].id;

        const now = new Date();
        const warningDate = new Date(now);
        warningDate.setDate(warningDate.getDate() + DAYS_BEFORE_EXPIRY_WARNING);

        let warned = 0;
        let expired = 0;

        // ─── 1. Expiring Soon (within 5 days) ──────────────────
        // Find active subscriptions expiring between now and 5 days from now
        const { data: expiringSubs, error: expiringErr } = await supabase
            .from("subscriptions")
            .select("id, user_id, plan_id, expires_at, auto_renew")
            .eq("status", "active")
            .gt("expires_at", now.toISOString())
            .lte("expires_at", warningDate.toISOString());

        if (expiringErr) {
            console.error("[expiry-check] Query error (expiring):", expiringErr);
        }

        for (const sub of (expiringSubs as ExpiringSubscription[]) || []) {
            const daysLeft = daysUntil(sub.expires_at);

            // Skip if already notified today (check for existing notification)
            const { count } = await supabase
                .from("notifications")
                .select("id", { count: "exact", head: true })
                .eq("user_id", sub.user_id)
                .eq("type", "subscription_expiring")
                .gte("created_at", new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString());

            if ((count || 0) > 0) {
                console.log(`[expiry-check] Already notified user ${sub.user_id} today — skipping`);
                continue;
            }

            // Get plan name
            const { data: plan } = await supabase
                .from("plans")
                .select("name")
                .eq("id", sub.plan_id)
                .single();
            const planName = (plan as PlanRow | null)?.name || "Pro";

            // Get user email
            const { data: profile } = await supabase
                .from("profiles")
                .select("email, full_name")
                .eq("id", sub.user_id)
                .single();
            const userEmail = (profile as ProfileRow | null)?.email;

            // Insert in-app notification
            await insertNotification(supabase, {
                userId: sub.user_id,
                type: "subscription_expiring",
                category: "billing",
                severity: "medium",
                title: "Subscription Expiring Soon",
                body: `Your ${planName} plan expires in ${daysLeft} day${daysLeft !== 1 ? "s" : ""} (${formatDate(sub.expires_at)}). Renew now to avoid losing access.`,
                actionUrl: "/dashboard/settings?tab=billing",
            });

            // Send email
            if (userEmail) {
                await triggerEmail(supabaseUrl, supabaseKey, {
                    userEmail,
                    templateKey: "billing-expiry",
                    title: `Your ${planName} plan expires in ${daysLeft} days — Vyxel Flow`,
                    body: `Your ${planName} plan expires in ${daysLeft} day${daysLeft !== 1 ? "s" : ""}. Renew now to keep your premium features.`,
                    actionUrl: "https://vyxelflow.com/dashboard/settings?tab=billing",
                    extraData: {
                        plan_name: planName,
                        days_left: String(daysLeft),
                        expires_at: formatDate(sub.expires_at),
                        is_expired: false,
                    },
                });
            }

            warned++;
            console.log(`[expiry-check] Warned user ${sub.user_id}: ${planName} expires in ${daysLeft}d`);
        }

        // ─── 2. Already Expired ────────────────────────────────
        // Find active subscriptions where expires_at is in the past
        const { data: expiredSubs, error: expiredErr } = await supabase
            .from("subscriptions")
            .select("id, user_id, plan_id, expires_at, auto_renew")
            .eq("status", "active")
            .lte("expires_at", now.toISOString());

        if (expiredErr) {
            console.error("[expiry-check] Query error (expired):", expiredErr);
        }

        for (const sub of (expiredSubs as ExpiringSubscription[]) || []) {
            // Get plan info before any action
            const { data: plan } = await supabase
                .from("plans")
                .select("name")
                .eq("id", sub.plan_id)
                .single();
            const planName = (plan as PlanRow | null)?.name || "Pro";

            // ── AUTO-RENEWAL NOTE ──────────────────────────────
            // auto_renew flag is informational only — renewal requires actual payment
            // via Chargily checkout. No free extensions. All expired subs get downgraded.
            if (sub.auto_renew) {
                console.log(`[expiry-check] User ${sub.user_id} has auto_renew=true but no payment — proceeding to downgrade`);
            }

            // ── EXPIRY + DOWNGRADE ──────────────────────────────
            // Downgrade user to Starter plan FIRST (so we can rollback if sub update fails)
            const { error: profileErr } = await supabase
                .from("profiles")
                .update({ plan_id: starterPlanId })
                .eq("id", sub.user_id);

            if (profileErr) {
                console.error(`[expiry-check] Failed to downgrade user ${sub.user_id}:`, profileErr);
                continue;
            }

            // Mark subscription as expired
            const { error: updateErr } = await supabase
                .from("subscriptions")
                .update({ status: "expired" })
                .eq("id", sub.id);

            if (updateErr) {
                console.error(`[expiry-check] Failed to expire sub ${sub.id}:`, updateErr);
                // Rollback the profile downgrade
                const { error: rollbackErr } = await supabase
                    .from("profiles")
                    .update({ plan_id: sub.plan_id })
                    .eq("id", sub.user_id);
                if (rollbackErr) {
                    console.error(`[expiry-check] Rollback failed for sub ${sub.id}, user ${sub.user_id}:`, rollbackErr, 'Original error:', updateErr);
                }
                continue;
            }

            // ── GRACEFUL DOWNGRADE — Enforce all plan limits ────
            const downgradeSummary = await enforceDowngradeLimits(
                supabase, sub.user_id, starterPlanId
            );
            const prunedText = buildDowngradeSummaryText(downgradeSummary);

            // Get user email
            const { data: profile } = await supabase
                .from("profiles")
                .select("email, full_name")
                .eq("id", sub.user_id)
                .single();
            const userEmail = (profile as ProfileRow | null)?.email;

            // Insert in-app notification (with pruning details)
            await insertNotification(supabase, {
                userId: sub.user_id,
                type: "subscription_expired",
                category: "billing",
                severity: "high",
                title: "Subscription Expired",
                body: `Your ${planName} plan has expired. You've been moved to the free Starter plan.${prunedText} Upgrade anytime to restore your features.`,
                actionUrl: "/dashboard/settings?tab=billing",
            });

            // Send email
            if (userEmail) {
                await triggerEmail(supabaseUrl, supabaseKey, {
                    userEmail,
                    templateKey: "billing-expiry",
                    title: `Your ${planName} plan has expired — Vyxel Flow`,
                    body: `Your ${planName} plan has expired. You've been moved to the free Starter plan.${prunedText} Upgrade anytime to restore your features.`,
                    actionUrl: "https://vyxelflow.com/dashboard/settings?tab=billing",
                    extraData: {
                        plan_name: planName,
                        expires_at: formatDate(sub.expires_at),
                        is_expired: true,
                        downgrade_summary: downgradeSummary,
                    },
                });
            }

            expired++;
            console.log(`[expiry-check] Expired + downgraded user ${sub.user_id} (was ${planName})`);
        }

        console.log(`[expiry-check] Done — warned: ${warned}, expired: ${expired}`);

        return new Response(
            JSON.stringify({ success: true, warned, expired }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (err) {
        console.error("[expiry-check] Fatal error:", err);
        return new Response(
            JSON.stringify({
                error: err instanceof Error ? err.message : "Unknown error",
            }),
            {
                status: 500,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
        );
    }
});
