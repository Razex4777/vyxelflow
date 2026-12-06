import { createClient } from "jsr:@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface EmailRequest {
  page_id: string;
  psid: string;
  reason: string;
  admin_email: string;
  customer_name?: string;
  ticket_id?: string;
  title?: string;
  summary?: string;
}

Deno.serve(async (req) => {
  // Handle CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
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

    const body = (await req.json()) as EmailRequest;
    const { page_id, psid, reason, admin_email, customer_name, ticket_id, title, summary } = body;

    // 1. Validate inputs
    if (!page_id) throw new Error("Missing page_id");
    if (!psid) throw new Error("Missing psid");
    if (!reason) throw new Error("Missing reason");
    if (!admin_email) throw new Error("Missing admin_email");
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY not set");

    // 2. Escape HTML to prevent injection
    const escapeHtml = (str: string) => {
      return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    };

    const safeReason = escapeHtml(reason);
    const safeCustomerName = escapeHtml(customer_name || "Unknown");
    const safePsid = escapeHtml(psid);
    const safePageId = escapeHtml(page_id);
    const safeTitle = escapeHtml(title || "");
    const safeSummary = escapeHtml(summary || "");

    // 3. Build the urgence card link — deep-links to the specific ticket in Owner Inbox
    const urgenceCardUrl = ticket_id
      ? `https://vyxel.ai/dashboard/owner-inbox?tab=urgence&urgence=${encodeURIComponent(ticket_id)}`
      : `https://vyxel.ai/dashboard/owner-inbox?tab=urgence`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: Deno.env.get("RESEND_FROM_EMAIL") || "Vyxel Flow <alerts@confirmily-dz.com>",
        to: [admin_email],
        subject: title ? `🚨 [URGENT] ${title} — ${customer_name || 'Customer'}` : `🚨 [URGENT] Intervention Needed: ${customer_name || 'Customer'}`,
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <div style="text-align: center; margin-bottom: 20px;">
              <span style="display: inline-block; background-color: #fef2f2; color: #dc2626; padding: 6px 16px; border-radius: 20px; font-size: 13px; font-weight: 700; letter-spacing: 0.5px;">🚨 URGENT — Needs Your Attention</span>
            </div>
            
            <h2 style="color: #111827; margin-top: 0;">${safeTitle || 'Urgence Protocol Triggered'}</h2>
            <p style="color: #4b5563; font-size: 15px;">Your AI assistant has detected a situation requiring human intervention.</p>
            
            ${safeSummary ? `
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 20px 0;">
              <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px;">Summary</p>
              <p style="margin: 0; color: #374151; font-size: 14px; line-height: 1.5;">${safeSummary}</p>
            </div>
            ` : ''}
            
            <div style="background: #fef3c7; padding: 15px; border-radius: 8px; margin: 20px 0;">
              <p style="margin: 0; font-weight: bold; color: #92400e; font-size: 13px;">Reason for Handover:</p>
              <p style="margin: 5px 0 0 0; color: #b45309; font-size: 14px;">${safeReason}</p>
            </div>

            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 8px 0; border-bottom: 1px solid #eee; color: #666; font-size: 14px;">Customer:</td>
                <td style="padding: 8px 0; border-bottom: 1px solid #eee; font-weight: bold; font-size: 14px;">${safeCustomerName}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; border-bottom: 1px solid #eee; color: #666; font-size: 14px;">Facebook PSID:</td>
                <td style="padding: 8px 0; border-bottom: 1px solid #eee; font-family: monospace; font-size: 13px;">${safePsid}</td>
              </tr>
            </table>

            <div style="margin-top: 30px; text-align: center;">
              <a href="${urgenceCardUrl}" 
                 style="background: #dc2626; color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; font-size: 15px;">
                View Urgence Ticket & Reply
              </a>
            </div>
            <p style="font-size: 12px; color: #6b7280; margin-top: 12px; text-align: center;">
              Click the button above to view the full ticket and reply directly to the customer.
            </p>
            
            <p style="font-size: 12px; color: #999; margin-top: 30px; text-align: center; border-top: 1px solid #eee; padding-top: 20px;">
              This is an automated alert from Vyxel Flow. The AI has been muted for this conversation until you resolve the ticket.
            </p>
          </div>
        `,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(JSON.stringify(data));
    }

    return new Response(JSON.stringify({ success: true, id: data.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
