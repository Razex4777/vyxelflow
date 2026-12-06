/**
 * Weekly Digest Edge Function
 * Runs via GitHub Actions cron (every Monday at 6 AM UTC).
 * 
 * Flow:
 *  1. Fetch users with weekly_digest_enabled = true + matching day
 *  2. Aggregate last 7 days: messages, unique users, protocol activity, sentiment
 *  3. Create in-app notification (notifications table)
 *  4. Dispatch digest email via send-notification-email Edge Function
 */

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface DigestUser {
    user_id: string;
    weekly_digest_day: string;
}

interface ProfileEmail {
    email: string;
}

interface DigestStats {
    messageCount: number;
    uniqueUsers: number;
    protocolEvents: number;
    sentimentPositive: number;
    sentimentNegative: number;
    sentimentNeutral: number;
}

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") {
        return new Response(null, { headers: corsHeaders });
    }

    try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const supabase = createClient(supabaseUrl, supabaseKey);

        // 1. Get today's day of week (UTC to align with cron schedule)
        const now = new Date();
        const dayOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][now.getUTCDay()];

        console.log(`[WeeklyDigest] Running for day: ${dayOfWeek}`);

        // 2. Fetch users with digest enabled for today
        const { data: preferences, error: prefsError } = await supabase
            .from("notification_preferences")
            .select("user_id, weekly_digest_day")
            .eq("weekly_digest_enabled", true)
            .eq("weekly_digest_day", dayOfWeek);

        if (prefsError) {
            console.error("[WeeklyDigest] Failed to fetch preferences:", prefsError);
            return new Response(
                JSON.stringify({ error: "Failed to fetch preferences" }),
                { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        if (!preferences || preferences.length === 0) {
            console.log("[WeeklyDigest] No users scheduled for today");
            return new Response(
                JSON.stringify({ success: true, message: "No users scheduled for today", processed: 0 }),
                { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const sinceISO = sevenDaysAgo.toISOString();

        const results: Array<{
            userId: string;
            email: string | null;
            stats: DigestStats;
        }> = [];

        // 3. Process each user
        for (const pref of preferences as DigestUser[]) {
            const userId = pref.user_id;

            try {
                // Get user's connected pages
                const { data: pages } = await supabase
                    .from("facebook_pages")
                    .select("page_id")
                    .eq("user_id", userId);

                const pageIds = pages?.map((p: { page_id: string }) => p.page_id) || [];

                if (pageIds.length === 0) {
                    console.log(`[WeeklyDigest] User ${userId} has no pages, skipping`);
                    continue;
                }

                // Aggregate stats across all pages
                let totalMessages = 0;
                const uniquePsids = new Set<string>();
                let totalProtocolEvents = 0;
                let sentimentPositive = 0;
                let sentimentNegative = 0;
                let sentimentNeutral = 0;

                for (const pageId of pageIds) {
                    // Message count + unique users
                    const { data: chatLogs } = await supabase
                        .from("chat_logs")
                        .select("id, user_sender_id, sentiment")
                        .eq("page_id", pageId)
                        .eq("role", "user")
                        .gte("timestamp", sinceISO);

                    if (chatLogs) {
                        totalMessages += chatLogs.length;
                        for (const log of chatLogs) {
                            uniquePsids.add(log.user_sender_id);
                            if (log.sentiment === "positive") sentimentPositive++;
                            else if (log.sentiment === "negative") sentimentNegative++;
                            else sentimentNeutral++;
                        }
                    }

                    // Protocol activity
                    const { count: protocolCount } = await supabase
                        .from("protocol_logs")
                        .select("id", { count: "exact", head: true })
                        .eq("page_id", pageId)
                        .gte("created_at", sinceISO);

                    totalProtocolEvents += protocolCount || 0;
                }

                const stats: DigestStats = {
                    messageCount: totalMessages,
                    uniqueUsers: uniquePsids.size,
                    protocolEvents: totalProtocolEvents,
                    sentimentPositive,
                    sentimentNegative,
                    sentimentNeutral,
                };

                // 4. Create in-app notification
                const digestTitle = "📊 Your Weekly Performance Digest";
                const digestBody = `Last 7 days: ${stats.messageCount} messages from ${stats.uniqueUsers} customers. ${stats.protocolEvents} protocol events. Tap to see insights.`;

                await supabase.from("notifications").insert({
                    user_id: userId,
                    type: "weekly_digest",
                    category: "insights",
                    severity: "info",
                    title: digestTitle,
                    body: digestBody,
                    action_url: "/dashboard/overview",
                });

                // 5. Get user email for digest email
                const { data: profile } = await supabase
                    .from("profiles")
                    .select("email")
                    .eq("id", userId)
                    .single();

                const userEmail = (profile as ProfileEmail | null)?.email || null;

                // 6. Dispatch email via send-notification-email Edge Function
                if (userEmail) {
                    try {
                        const controller = new AbortController();
                        const timeoutId = setTimeout(() => controller.abort(), 15000);

                        const emailRes = await fetch(`${supabaseUrl}/functions/v1/send-notification-email`, {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                                Authorization: `Bearer ${supabaseKey}`,
                            },
                            body: JSON.stringify({
                                user_email: userEmail,
                                notification_type: "weekly_digest",
                                template_key: "digest",
                                title: digestTitle,
                                body: digestBody,
                                action_url: "https://vyxelflow.com/dashboard/overview",
                                extra_data: {
                                    messageCount: stats.messageCount,
                                    uniqueUsers: stats.uniqueUsers,
                                    protocolEvents: stats.protocolEvents,
                                    sentimentPositive: stats.sentimentPositive,
                                    sentimentNegative: stats.sentimentNegative,
                                    sentimentNeutral: stats.sentimentNeutral,
                                    period: "7 days",
                                },
                            }),
                            signal: controller.signal,
                        });

                        clearTimeout(timeoutId);

                        if (!emailRes.ok) {
                            const errText = await emailRes.text();
                            console.error(`[WeeklyDigest] Email dispatch failed for user ${userId}: ${emailRes.status} - ${errText.slice(0, 200)}`);
                        } else {
                            console.log(`[WeeklyDigest] ✅ Digest email sent for user ${userId}`);
                        }
                    } catch (emailErr) {
                        console.error(`[WeeklyDigest] Email dispatch error for ${userId}:`, emailErr);
                    }
                }

                results.push({ userId, email: userEmail, stats });
            } catch (userErr) {
                console.error(`[WeeklyDigest] Error processing user ${userId}:`, userErr);
            }
        }

        console.log(`[WeeklyDigest] ✅ Processed ${results.length} users`);

        return new Response(
            JSON.stringify({ success: true, processed: results.length, results }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (err) {
        console.error("[WeeklyDigest] Fatal error:", err);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }
});
