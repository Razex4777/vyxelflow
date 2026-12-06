/**
 * Urgence Reply Handler — close the urgence-ticket loop
 * ─────────────────────────────────────────────────────────────────────────
 * The owner (from the Owner Inbox "Urgence" tab) sends a reply to an urgence
 * ticket. The owner's text is NOT sent directly to the customer — instead it's
 * injected as context so the AI can craft a natural, on-brand reply (same
 * pattern as answer-gap.ts for knowledge gaps).
 *
 * Flow:
 *   1. Load the urgence ticket.
 *   2. Resolve the handover (un-mute the AI) in protocols.urgence.
 *   3. Feed the owner's reply as a system-resume context to Gemini.
 *   4. Gemini generates a natural customer-facing reply.
 *   5. That AI reply is sent to the customer + logged.
 *   6. The ticket is marked resolved with the owner_reply stored.
 *
 * Routed via: /api/utils?action=urgence-reply
 */

import type { VercelRequest } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { HandoverService } from '../messenger/handover-service.js';
import { getChatHistory } from '../services/supabase/chat.js';
import { saveChatMessage } from '../services/supabase/chat-mutations.js';
import { getPageConfig } from '../services/supabase/pages.js';
import { getChatbotSettings } from '../services/supabase/pages.js';
import { generateAIResponse } from '../gemini/index.js';
import { maskPsid } from '../utils/privacy.js';
import { getVoiceConfig } from '../services/supabase.js';
import { buildTTSContext } from '../ai-chat-webhook/message-processing/tts-context.js';
import { sanitizeToolLeakage } from '../ai-chat-webhook/message-processing/sanitize.js';
import { sendWithTTS } from '../messenger/tts-handler.js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function service() {
    return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
}

interface UrgenceReplyRequest {
    ticketId: string;
    reply: string;
}

function isValidRequest(body: unknown): body is UrgenceReplyRequest {
    if (!body || typeof body !== 'object') return false;
    const o = body as Record<string, unknown>;
    return typeof o.ticketId === 'string' && o.ticketId.length > 0 &&
        typeof o.reply === 'string' && o.reply.trim().length > 0;
}

export async function handleUrgenceReply(req: VercelRequest): Promise<{ status: number; data: any }> {
    if (!isValidRequest(req.body)) {
        return { status: 400, data: { error: 'Missing or invalid ticketId/reply' } };
    }

    const { ticketId, reply } = req.body;

    // Auth: verify the caller owns the ticket's page
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return { status: 401, data: { error: 'Missing Authorization header' } };
    }

    const jwt = authHeader.slice('Bearer '.length).trim();
    const supabaseAnon = createClient(
        SUPABASE_URL,
        process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
        { auth: { persistSession: false } }
    );
    const { data: userData, error: userError } = await supabaseAnon.auth.getUser(jwt);
    if (userError || !userData.user) {
        return { status: 401, data: { error: 'Unauthorized' } };
    }

    const supabase = service();

    // 1. Load the ticket
    const { data: ticket, error: ticketErr } = await supabase
        .from('urgence_tickets')
        .select('*')
        .eq('id', ticketId)
        .single();

    if (ticketErr || !ticket) {
        return { status: 404, data: { error: 'Urgence ticket not found' } };
    }

    // Verify page ownership
    const { data: page, error: pageErr } = await supabase
        .from('facebook_pages')
        .select('user_id')
        .eq('page_id', ticket.page_id)
        .single();
    if (pageErr || !page || page.user_id !== userData.user.id) {
        return { status: 403, data: { error: 'Forbidden' } };
    }

    // Idempotency: already resolved (fast path)
    if (ticket.status === 'resolved') {
        return { status: 200, data: { skipped: true, reason: 'already_resolved' } };
    }

    // ── Atomic claim: transition active → processing so concurrent requests lose ──
    const { data: claimed, error: claimErr } = await supabase
        .from('urgence_tickets')
        .update({ status: 'processing' })
        .eq('id', ticketId)
        .eq('status', 'active')
        .select('id')
        .single();

    if (claimErr || !claimed) {
        return { status: 200, data: { skipped: true, reason: 'already_resolved_or_processing' } };
    }

    const now = new Date().toISOString();
    const maskedPsid = maskPsid(ticket.customer_psid);

    // Helper: roll back the ticket to 'active' if anything fails downstream.
    // ONLY safe BEFORE delivery — once the customer message is sent, rolling
    // back would let a retry resend the same reply. `delivered` gates that.
    let delivered = false;
    const rollback = async () => {
        try {
            await supabase
                .from('urgence_tickets')
                .update({ status: 'active' })
                .eq('id', ticket.id);
        } catch { /* best-effort */ }
    };
    // After a successful send, failures must settle the ticket as resolved
    // (the customer HAS been answered) instead of making it retryable — AND
    // un-mute the AI, mirroring the happy path, so the customer isn't left
    // stuck in handover with the AI silent on their next message.
    const resolveAfterDelivery = async () => {
        await HandoverService.resolveHandover(ticket.page_id, ticket.customer_psid).catch((e) => {
            console.error('[UrgenceReply] Post-delivery handover resolve failed:', e instanceof Error ? e.message : e);
        });
        try {
            await supabase
                .from('urgence_tickets')
                .update({ status: 'resolved', resolved_at: new Date().toISOString(), owner_reply: reply })
                .eq('id', ticket.id);
        } catch { /* best-effort */ }
    };

    try {
        // 1. Feed the owner's reply to the AI as context
        const history = await getChatHistory(ticket.page_id, ticket.customer_psid, 10);
        const pageConfig = await getPageConfig(ticket.page_id);
        if (!pageConfig?.access_token) {
            await rollback();
            return { status: 400, data: { error: 'Page config missing access_token' } };
        }
        const chatbotSettings = await getChatbotSettings(ticket.page_id).catch(() => null);

        const resumePrompt = `[SYSTEM RESUME — OWNER ANSWERED]
The owner of the business just reviewed an urgent situation and provided this guidance:
"""
${reply}
"""
Context: ${ticket.title} — ${ticket.summary}
The customer's issue: ${ticket.reason}

HOW TO USE THE OWNER'S GUIDANCE:
- If it is a FACT or a decision: address the customer's concern naturally with it, as if you always knew this.
- If it is an INSTRUCTION (e.g. "check our website", "search the web", "look it up"): EXECUTE it NOW with your tools, extract the actual information, and reply with the REAL result. NEVER forward the errand to the customer, and NEVER reply before the tools have returned.
- Do NOT quote the owner or say "the owner told me".
- Do NOT call vyxel_trigger_handover or vyxel_ask_owner again — the owner has just handled this.
Keep your normal conversational style and language.`;

        const aiResult = await generateAIResponse(
            resumePrompt,
            history,
            pageConfig,
            [],
            null,
            chatbotSettings,
            null,
            page.user_id, // enable the tool loop (owner guidance can be an instruction)
        );

        // ── Fail closed: if AI generation fails, do NOT send raw owner reply ──
        // (could leak internal notes). Keep the ticket open for manual review.
        if (!aiResult.success || !aiResult.text) {
            console.error('[UrgenceReply] AI generation failed — ticket kept open, raw reply NOT sent');
            await rollback();
            return { status: 502, data: { error: 'AI generation failed — ticket kept open for manual review' } };
        }

        // Send through the SAME voice pipeline as the webhook: Voice protocol
        // decides text vs voice, annotator runs when enabled, annotation persisted.
        const sentMessage = sanitizeToolLeakage(aiResult.text);
        const voiceConfig = await getVoiceConfig(ticket.page_id).catch(() => null);
        const lastUserMsg = [...history].reverse().find(h => h.role === 'user');
        const userSentVoice = lastUserMsg?.content?.includes('[🎤') ? { type: 'audio' } : undefined;
        const ttsContext = buildTTSContext(voiceConfig, chatbotSettings, userSentVoice, sentMessage, ticket.reason || '', history);

        const sendResult = await sendWithTTS(ttsContext, {
            senderId: ticket.customer_psid,
            accessToken: pageConfig.access_token,
            platform: 'facebook',
        });
        if (!sendResult.success) {
            await rollback();
            return { status: 502, data: { error: 'Failed to send message via Facebook' } };
        }
        delivered = true;
        await saveChatMessage({
            page_id: ticket.page_id,
            user_sender_id: ticket.customer_psid,
            message: sendResult.usedVoice ? `[🔊 VOICE] ${sentMessage}` : sentMessage,
            role: 'assistant',
            metadata: {
                source: 'urgence_reply',
                ticket_id: ticket.id,
                owner_context: reply.slice(0, 200),
                ...(sendResult.ttsAnnotation
                    ? {
                        tts: {
                            annotated_text: sendResult.ttsAnnotation.annotatedText,
                            annotator: sendResult.ttsAnnotation.annotator,
                            tags_count: sendResult.ttsAnnotation.tagCount,
                        },
                    }
                    : {}),
            },
        });

        // 2. Un-mute the AI (resolve handover) — AFTER the message is durably sent
        await HandoverService.resolveHandover(ticket.page_id, ticket.customer_psid).catch((e) => {
            console.error('[UrgenceReply] Handover resolve failed:', e instanceof Error ? e.message : e);
        });

        // 3. Mark the ticket as resolved
        await supabase
            .from('urgence_tickets')
            .update({
                status: 'resolved',
                resolved_at: now,
                owner_reply: reply,
            })
            .eq('id', ticket.id);

        console.log(`[UrgenceReply] ✅ Resolved ticket ${ticket.id} for ${maskedPsid}`);
        return { status: 200, data: { success: true, delivered: true } };
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        console.error('[UrgenceReply] FATAL Error:', msg);
        if (delivered) {
            // Customer already got the reply — settle the ticket, never retry-resend.
            console.warn('[UrgenceReply] Post-delivery failure — settling ticket as resolved');
            await resolveAfterDelivery();
            return { status: 200, data: { success: true, delivered: true, warning: 'post-delivery persistence failed' } };
        }
        await rollback();
        return { status: 500, data: { error: 'Internal error' } };
    }
}

/**
 * Resolve an urgence ticket without sending a reply (just un-mute the AI).
 * The owner clicks "Resolve" on a ticket they handled outside the system.
 */
export async function handleUrgenceResolve(req: VercelRequest): Promise<{ status: number; data: any }> {
    if (req.method !== 'POST') return { status: 405, data: { error: 'Method not allowed' } };

    const ticketId = req.body?.ticketId as string;
    if (!ticketId) {
        return { status: 400, data: { error: 'Missing ticketId' } };
    }

    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return { status: 401, data: { error: 'Missing Authorization header' } };
    }

    const jwt = authHeader.slice('Bearer '.length).trim();
    const supabaseAnon = createClient(
        SUPABASE_URL,
        process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
        { auth: { persistSession: false } }
    );
    const { data: userData, error: userError } = await supabaseAnon.auth.getUser(jwt);
    if (userError || !userData.user) {
        return { status: 401, data: { error: 'Unauthorized' } };
    }

    const supabase = service();

    const { data: ticket, error: ticketErr } = await supabase
        .from('urgence_tickets')
        .select('id, page_id, customer_psid, status')
        .eq('id', ticketId)
        .single();

    if (ticketErr || !ticket) {
        return { status: 404, data: { error: 'Ticket not found' } };
    }

    // Verify ownership
    const { data: page } = await supabase
        .from('facebook_pages')
        .select('user_id')
        .eq('page_id', ticket.page_id)
        .single();
    if (!page || page.user_id !== userData.user.id) {
        return { status: 403, data: { error: 'Forbidden' } };
    }

    if (ticket.status === 'resolved') {
        return { status: 200, data: { skipped: true, reason: 'already_resolved' } };
    }

    // Un-mute the AI
    await HandoverService.resolveHandover(ticket.page_id, ticket.customer_psid).catch((e) => {
        console.error('[UrgenceResolve] Handover resolve failed:', e instanceof Error ? e.message : e);
    });

    // Mark ticket resolved
    await supabase
        .from('urgence_tickets')
        .update({
            status: 'resolved',
            resolved_at: new Date().toISOString(),
        })
        .eq('id', ticket.id);

    return { status: 200, data: { success: true } };
}
