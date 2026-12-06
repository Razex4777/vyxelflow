/**
 * Send Backup Codes Edge Function
 * Emails backup recovery codes to the user via Resend API.
 * Requires service_role JWT (same auth pattern as send-notification-email).
 */

import { createClient } from "jsr:@supabase/supabase-js@2";
import { getBackupCodesEmailHtml } from "./templates/backup-codes-template.ts";

interface BackupCodesRequest {
  user_email: string;
  backup_codes: string[];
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
    // Auth: require service_role JWT
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const token = authHeader.slice("Bearer ".length);
    const authClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
    const { error: authError } = await authClient.auth.getUser(token);
    if (!authError) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (payload.role !== "service_role" || (payload.exp && payload.exp * 1000 < Date.now())) throw new Error();
    } catch {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      console.error("[BackupCodes] RESEND_API_KEY not configured");
      return new Response(
        JSON.stringify({ error: "Email service not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: BackupCodesRequest = await req.json();
    const { user_email, backup_codes } = body;

    if (!user_email || !backup_codes || !Array.isArray(backup_codes) || backup_codes.length === 0) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: user_email, backup_codes" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const htmlContent = getBackupCodesEmailHtml({ backup_codes });
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "Vyxel Flow <alerts@confirmily-dz.com>";

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [user_email],
        subject: "Your Backup Recovery Codes — Vyxel Flow",
        html: htmlContent,
      }),
    });

    if (!res.ok) {
      const errorData = await res.text();
      console.error("[BackupCodes] Resend API rejected:", res.status, errorData);
      return new Response(
        JSON.stringify({ error: errorData || "Failed to send email" }),
        { status: res.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await res.json();
    console.log(`[BackupCodes] Email sent (id: ${data.id})`);

    return new Response(
      JSON.stringify({ success: true, id: data.id }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[BackupCodes] Error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
