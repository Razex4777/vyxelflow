import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { HandoverService } from '../_lib/messenger/handover-service.js';
import { sendMessage } from '../_lib/services/facebook.js';
import { getChatHistory } from '../_lib/services/supabase/chat.js';
import { saveChatMessage } from '../_lib/services/supabase/chat-mutations.js';
import { getPageConfig } from '../_lib/services/supabase/pages.js';
import { getSupabaseClient } from '../_lib/services/supabase/client.js';
import { generateAIResponse } from '../_lib/gemini/index.js';
import { notify } from '../_lib/services/notifications/dispatcher.js';
import { maskPsid } from '../_lib/utils/privacy.js';

/**
 * CONSOLIDATED RESUME ENDPOINT
 * ─────────────────────────────────────────────────────────────────────────
 * Merges proactive-resume + gap-sla-resume into one serverless function to
 * stay under Vercel Hobby's 12-function cap.
 *
 * Actions (body.action):
 *   'proactive_resume'  — AI replies to a customer left on hold (takeover)
 *   'gap_sla_resume'    — Owner didn't answer in time; honest fallback
 *
 * Default (no action field) = 'proactive_resume' for back-compat with the
 * existing edge-handover-resume Worker cron body.
 *
 * Auth: shared secret (RESUME_SHARED_SECRET) — internal caller only.
 */

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function serviceClient() {
    return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
}

// ─── Proactive Resume (takeover) ─────────────────────────────────────────

interface ProactiveResumeRequest {
    pageId: string;
    psid: string;
}

function isValidProactiveBody(body: unknown): body is ProactiveResumeRequest {
    if (!body || typeof body !== 'object') return false;
    const obj = body as Record<string, unknown>;
    return typeof obj.pageId === 'string' && obj.pageId.length > 0 &&
        typeof obj.psid === 'string' && obj.psid.length > 0;
}

async function handleProactiveResume(req: VercelRequest, res: VercelResponse) {
    if (!isValidProactiveBody(req.body)) {
        return res.status(400).json({ error: 'Missing or invalid pageId/psid' });
    }

    const { pageId, psid } = req.body;
    const maskedPsid = maskPsid(psid);

    try {
        // 1. Handover must still be active for this PSID (else already resolved).
        const urgence = await HandoverService.getUrgenceConfig(pageId);
        if (!urgence?.active_handovers?.[psid]) {
            console.log(`[ProactiveResume] No active handover for ${maskedPsid} — skip`);
            return res.status(200).json({ skipped: true, reason: 'no_active_handover' });
        }

        // 2. The latest message must be FROM the client (still waiting, unanswered).
        const { data: lastRows } = await getSupabaseClient()
            .from('chat_logs')
            .select('role, message')
            .eq('page_id', pageId)
            .eq('user_sender_id', psid)
            .order('timestamp', { ascending: false })
            .limit(1);

        const lastRow = lastRows?.[0];
        if (!lastRow || lastRow.role !== 'user') {
            console.log(`[ProactiveResume] Latest message not from client (${lastRow?.role ?? 'none'}) for ${maskedPsid} — skip`);
            return res.status(200).json({ skipped: true, reason: 'not_waiting' });
        }

        // 3. Page config / access token.
        const pageConfig = await getPageConfig(pageId);
        if (!pageConfig?.access_token) {
            return res.status(400).json({ error: 'Page config missing access_token' });
        }

        // 4. Generate a normal AI reply to the pending client message.
        const pendingText: string = lastRow.message || '';
        const history = await getChatHistory(pageId, psid, 10);
        console.log(`[ProactiveResume] Generating proactive reply for ${maskedPsid} (${history.length} history entries)`);

        const aiResult = await generateAIResponse(
            pendingText,
            history,
            pageConfig,
            [],
            null,
            null,
            null,
        );

        if (!aiResult.success || !aiResult.text) {
            console.error(`[ProactiveResume] AI generation failed for ${maskedPsid}`);
            return res.status(500).json({ error: 'AI generation failed' });
        }

        // 5. Resolve the handover FIRST (so the next cron tick won't re-pick it).
        //    Auto-resume: the urgence_ticket stays ACTIVE in the Owner Inbox.
        await HandoverService.resolveHandover(pageId, psid, { resolveTicket: false });

        const fbResult = await sendMessage(psid, aiResult.text, pageConfig.access_token);
        if (!fbResult.success) {
            console.error(`[ProactiveResume] Send failed for ${maskedPsid} (handover already resolved)`);
            return res.status(502).json({ error: 'Failed to send message via Facebook' });
        }

        await saveChatMessage({
            page_id: pageId,
            user_sender_id: psid,
            message: aiResult.text,
            role: 'assistant',
        });

        console.log(`[ProactiveResume] Proactively resumed + answered ${maskedPsid}`);
        return res.status(200).json({ success: true, message: aiResult.text });
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error(`[ProactiveResume] Error for ${maskedPsid}:`, errorMessage);
        return res.status(500).json({ error: errorMessage });
    }
}

// ─── Gap SLA Resume (ask_owner timeout) ──────────────────────────────────

interface GapSlaResumeRequest {
    gapId: string;
}

function isValidGapSlaBody(body: unknown): body is GapSlaResumeRequest {
    if (!body || typeof body !== 'object') return false;
    const o = body as Record<string, unknown>;
    return typeof o.gapId === 'string' && o.gapId.length > 0;
}

async function handleGapSlaResume(req: VercelRequest, res: VercelResponse) {
    if (!isValidGapSlaBody(req.body)) {
        return res.status(400).json({ error: 'Missing or invalid gapId' });
    }
    const { gapId } = req.body;

    try {
        const supabase = serviceClient();

        // 1. Load the gap — must still be pending (owner may have just answered).
        const { data: gap, error: gapErr } = await supabase
            .from('knowledge_gaps')
            .select('id, page_id, customer_psid, customer_name, question, ai_gap, status')
            .eq('id', gapId)
            .single();

        if (gapErr || !gap) return res.status(404).json({ error: 'Gap not found' });
        if (gap.status !== 'pending') {
            return res.status(200).json({ skipped: true, reason: 'already_resolved' });
        }

        // Atomic claim — the conditional status flip only succeeds for ONE worker.
        // Concurrent cron ticks that read the same pending row lose the claim here
        // and skip, preventing duplicate fallback sends. On any later failure we
        // revert to 'pending' so the next tick retries.
        const { data: claimed } = await supabase
            .from('knowledge_gaps')
            .update({ status: 'auto_resumed' })
            .eq('id', gap.id)
            .eq('status', 'pending')
            .select('id');
        if (!claimed || claimed.length === 0) {
            return res.status(200).json({ skipped: true, reason: 'claimed_by_other_worker' });
        }
        const revertClaim = () =>
            supabase.from('knowledge_gaps').update({ status: 'pending' }).eq('id', gap.id).eq('status', 'auto_resumed').then(() => {});

        const maskedPsid = maskPsid(gap.customer_psid);

        // 2. Page config / token.
        const pageConfig = await getPageConfig(gap.page_id);
        if (!pageConfig?.access_token) {
            await revertClaim();
            return res.status(400).json({ error: 'Page config missing access_token' });
        }

        // 3. Un-mute FIRST so a failed send still leaves the AI answering normally.
        //    SLA auto-resume: any urgence_ticket stays ACTIVE for the owner.
        await HandoverService.resolveHandover(gap.page_id, gap.customer_psid, { resolveTicket: false }).catch(() => {});

        // 4. Let the AI WRITE the honest "still confirming" message itself — no
        //    fixed text. It runs with the real conversation history so it matches
        //    the customer's language and the page's voice. The instruction forbids
        //    guessing the value it never got from the owner.
        const history = await getChatHistory(gap.page_id, gap.customer_psid, 10);
        const slaInstruction =
            'SYSTEM TASK — write ONE short message to the customer, in THEIR language and your normal voice. ' +
            'They earlier asked: "' + (gap.ai_gap || gap.question || 'a detail') + '". ' +
            'You still do not have the exact answer from the team. Apologize briefly for the wait, tell them ' +
            'you are still confirming and will follow up as soon as you have it, and invite them to ask anything else ' +
            'meanwhile. CRITICAL: do NOT invent or estimate the specific detail they asked about — you do not know it. ' +
            'Output ONLY the message to the customer.';

        const aiResult = await generateAIResponse(
            slaInstruction,
            history,
            pageConfig,
            [],
            null,
            null,
            null,
        );

        const slaText = (aiResult.success && aiResult.text) ? aiResult.text : '';
        if (!slaText) {
            console.error(`[GapSlaResume] AI SLA message generation failed for ${maskedPsid}`);
            await revertClaim(); // let the next tick retry
            return res.status(500).json({ error: 'AI SLA message generation failed' });
        }

        const fbResult = await sendMessage(gap.customer_psid, slaText, pageConfig.access_token);
        if (!fbResult.success) {
            // Nothing was delivered — revert the claim so the gap stays pending
            // and is retried, instead of being marked delivered with no send.
            console.error(`[GapSlaResume] Send failed for ${maskedPsid} — reverting claim to pending`);
            await revertClaim();
            return res.status(502).json({ error: 'Failed to send SLA message via Facebook' });
        }

        await saveChatMessage({
            page_id: gap.page_id,
            user_sender_id: gap.customer_psid,
            message: slaText,
            role: 'assistant',
            metadata: { source: 'ask_owner_sla_fallback', gap_id: gap.id },
        });

        // 5. Record the delivered answer (status already 'auto_resumed' from the claim).
        const now = new Date().toISOString();
        await supabase.from('knowledge_gaps').update({
            answer: slaText,
            delivered_at: now,
        }).eq('id', gap.id);

        // 6. Notify + email the owner — they missed the SLA window.
        const { data: page } = await supabase.from('facebook_pages').select('user_id').eq('page_id', gap.page_id).single();
        if (page?.user_id) {
            notify({
                type: 'gap_sla_expired',
                userId: page.user_id,
                pageId: gap.page_id,
                severity: 'critical',
                senderPsid: gap.customer_psid,
                senderName: gap.customer_name || maskedPsid,
                actionUrl: `/dashboard/owner-inbox?gap=${gap.id}`,
                sendEmail: true,
                templateData: { senderName: gap.customer_name || maskedPsid, gapId: gap.id },
            }).catch(() => {});
        }

        console.log(`[GapSlaResume] SLA expired — auto-resumed ${maskedPsid} for gap ${gap.id}`);
        return res.status(200).json({ success: true });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        console.error('[GapSlaResume] Error:', msg);
        return res.status(500).json({ error: msg });
    }
}

// ─── Main handler ─────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const sharedSecret = process.env.RESUME_SHARED_SECRET;
    const auth = req.headers.authorization || '';
    if (!sharedSecret || auth !== `Bearer ${sharedSecret}`) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const action = (req.body as Record<string, unknown>)?.action as string || 'proactive_resume';

    switch (action) {
        case 'proactive_resume':
            return handleProactiveResume(req, res);
        case 'gap_sla_resume':
            return handleGapSlaResume(req, res);
        default:
            return res.status(400).json({ error: `Unknown action: ${action}` });
    }
}
