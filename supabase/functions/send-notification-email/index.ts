/**
 * Send Notification Email Edge Function
 * Handles all notification email types via Resend API - LIGHT themed templates
 */

import { createClient } from "jsr:@supabase/supabase-js@2";
import { getUrgenceEmailHtml } from "./templates/urgence-template.ts";
import { getMessageEmailHtml } from "./templates/message-template.ts";
import { getApprovalEmailHtml } from "./templates/approval-template.ts";
import { getDigestEmailHtml, type DigestStats } from "./templates/digest-template.ts";
import { getSystemEmailHtml } from "./templates/system-template.ts";
import { getBillingSuccessEmailHtml, getBillingExpiryEmailHtml, getBillingRenewalEmailHtml } from "./templates/billing-template.ts";
import { getDirectorEmailHtml } from "./templates/director-template.ts";

interface EmailRequest {
  user_email: string;
  notification_type: string;
  template_key: string;
  title: string;
  body: string;
  action_url?: string;
  extra_data?: Record<string, unknown>;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth: require service_role JWT — verify via Supabase Auth SDK
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const token = authHeader.slice("Bearer ".length);
    const authClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
    const { error: authError } = await authClient.auth.getUser(token);
    if (!authError) {
      // Valid user token, but this endpoint only accepts service_role
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    // getUser fails for service_role tokens — verify role claim + expiry
    try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (payload.role !== "service_role" || (payload.exp && payload.exp * 1000 < Date.now())) throw new Error();
    } catch {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    if (!resendApiKey) {
      console.error("[NotificationEmail] RESEND_API_KEY not configured");
      return new Response(
        JSON.stringify({ error: "Email service not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: EmailRequest = await req.json();
    const { user_email, template_key, title, body: emailBody, action_url, extra_data } = body;

    if (!user_email || !title || !emailBody) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let htmlContent = "";

    switch (template_key) {
      case "urgence":
        htmlContent = getUrgenceEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          senderName: extra_data?.sender_name as string | undefined,
          senderPsid: extra_data?.sender_psid as string | undefined,
          reason: extra_data?.reason as string | undefined,
        });
        break;

      case "message":
        htmlContent = getMessageEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          senderName: extra_data?.sender_name as string | undefined,
          senderPsid: extra_data?.sender_psid as string | undefined,
          preview: extra_data?.preview as string | undefined,
        });
        break;

      case "approval":
        htmlContent = getApprovalEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          toolName: extra_data?.tool_name as string | undefined,
          providerName: extra_data?.provider_name as string | undefined,
          aiReason: extra_data?.ai_reason as string | undefined,
          senderName: extra_data?.sender_name as string | undefined,
        });
        break;

      case "digest":
        htmlContent = getDigestEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          stats: extra_data as unknown as DigestStats | undefined,
        });
        break;

      case "billing-success":
        htmlContent = getBillingSuccessEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          planName: extra_data?.plan_name as string | undefined,
          amount: extra_data?.amount as string | undefined,
          billingCycle: extra_data?.billing_cycle as string | undefined,
          autoRenew: extra_data?.auto_renew as boolean | undefined,
        });
        break;

      case "billing-expiry":
        htmlContent = getBillingExpiryEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          planName: extra_data?.plan_name as string | undefined,
          daysLeft: extra_data?.days_left as string | undefined,
          expiresAt: extra_data?.expires_at as string | undefined,
          isExpired: extra_data?.is_expired as boolean | undefined,
        });
        break;

      case "billing-renewed":
        htmlContent = getBillingRenewalEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          planName: extra_data?.plan_name as string | undefined,
          newExpiresAt: extra_data?.new_expires_at as string | undefined,
        });
        break;

      case "director":
        htmlContent = getDirectorEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          pageName: extra_data?.page_name as string | undefined,
        });
        break;

      case "system":
      default:
        const extraInfo: Record<string, string> = {};
        if (extra_data) {
          for (const [key, value] of Object.entries(extra_data)) {
            if (value && typeof value === "string") {
              extraInfo[key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ")] = value;
            }
          }
        }
        htmlContent = getSystemEmailHtml({
          title,
          body: emailBody,
          actionUrl: action_url,
          severity: extra_data?.severity as string | undefined,
          extraInfo: Object.keys(extraInfo).length > 0 ? extraInfo : undefined,
        });
        break;
    }

    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "Vyxel Flow <alerts@confirmily-dz.com>";

    // Fallback: If no verified domain, set RESEND_FROM_EMAIL to 'onboarding@resend.dev'
    // (can only send to the email registered on your Resend account)

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [user_email],
        subject: title,
        html: htmlContent,
      }),
    });

    if (!res.ok) {
      const errorData = await res.text();
      console.error("[NotificationEmail] Resend API rejected the request.");
      console.error("[NotificationEmail] Status:", res.status);
      console.error("[NotificationEmail] Error Details:", errorData);
      console.error("[NotificationEmail] TIP: Ensure RESEND_FROM_EMAIL uses your verified domain (confirmily-dz.com). For testing without a verified domain, set to 'onboarding@resend.dev' (can only send to your Resend registered email).");

      return new Response(
        JSON.stringify({ error: errorData || "Failed to send email" }),
        { status: res.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await res.json();
    console.log(`[NotificationEmail] ✅ Email sent successfully (id: ${data.id})`);

    return new Response(
      JSON.stringify({ success: true, id: data.id }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[NotificationEmail] Error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
