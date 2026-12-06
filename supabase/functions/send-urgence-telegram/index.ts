import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const verifyServiceRole = async (req: Request): Promise<boolean> => {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice("Bearer ".length);
  // Verify JWT via Supabase Auth SDK — validates signature + expiry
  const authClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { error: authError } = await authClient.auth.getUser(token);
  if (!authError) return false; // Valid user token, but we only accept service_role
  // getUser fails for service_role tokens — verify role claim + expiry
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload.role !== "service_role" || (payload.exp && payload.exp * 1000 < Date.now())) return false;
    return true;
  } catch { return false; }
};

const escapeHtml = (str: string): string =>
  str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");

const buildInlineKeyboard = (pageId: string, psid: string) => ({
  inline_keyboard: [[{ text: "View Conversation", url: `https://vyxel.ai/dashboard/facebook-insights?page=${encodeURIComponent(pageId)}&psid=${encodeURIComponent(psid)}` }]],
});

const sendTelegramMessage = async (botToken: string, payload: Record<string, unknown>) => {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Telegram API error: ${data.description || JSON.stringify(data)}`);
  return data;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    if (!(await verifyServiceRole(req))) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const body = (await req.json()) as { page_id: string; psid: string; reason: string; customer_name?: string };
    const { page_id, psid, reason, customer_name } = body;
    if (!page_id) throw new Error("Missing page_id");
    if (!psid) throw new Error("Missing psid");
    if (!reason) throw new Error("Missing reason");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: protocolData, error: dbError } = await supabase.from("protocols").select("urgence").eq("page_id", page_id).single();
    if (dbError || !protocolData?.urgence) throw new Error("Protocol config not found for this page");

    const urgence = protocolData.urgence as { telegram_enabled: boolean; telegram_bot_token: string | null; telegram_chat_id: string | null };
    if (!urgence.telegram_enabled) throw new Error("Telegram alerts are not enabled for this page");
    if (!urgence.telegram_bot_token || !urgence.telegram_chat_id) throw new Error("Telegram bot token or chat ID not configured");

    const text = [`<b>Urgence Protocol Triggered</b>`, ``, `<b>Reason:</b>`, `<code>${escapeHtml(reason)}</code>`, ``, `<b>Customer PSID:</b> ${escapeHtml(psid)}`, `<b>Customer Name:</b> ${escapeHtml(customer_name || "Unknown")}`].join("\n");
    const data = await sendTelegramMessage(urgence.telegram_bot_token, { chat_id: urgence.telegram_chat_id, text, parse_mode: "HTML", reply_markup: buildInlineKeyboard(page_id, psid) });

    return new Response(JSON.stringify({ success: true, message_id: data.result?.message_id }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
