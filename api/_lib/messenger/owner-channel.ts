/**
 * Owner Hotline — the owner's personal Messenger as an ask-owner channel
 * ─────────────────────────────────────────────────────────────────────────
 * The owner links his personal Messenger to his page with a one-time pairing
 * code (generated in General settings, sent by him to his own page). Once
 * linked (profiles.owner_channels.facebook.pages[page_id].psid):
 *
 *   1. ask-owner escalations DM him directly on Messenger (besides the bell).
 *   2. When HE messages the page, the AI enters OWNER MODE — it knows it's
 *      talking to its boss, sees the pending knowledge gaps, and can submit
 *      an answer via the owner-only `vyxel_submit_gap_answer` tool (which
 *      runs the exact same delivery pipeline as the dashboard Owner Inbox).
 *
 * jsonb shape of profiles.owner_channels:
 * { facebook: { profile_url, pages: { [page_id]: { psid, linked_at } }, pending_code },
 *   instagram: null, whatsapp: null }   // future channels
 */

import { getSupabaseClient } from '../services/supabase/client.js';
import { sendMessage } from '../services/facebook.js';
import { maskPsid } from '../utils/privacy.js';

// ─── Types ────────────────────────────────────────────────────────────────

export interface OwnerPageLink {
    psid: string;
    linked_at: string;
}

export interface OwnerPairingCode {
    code: string;
    page_id: string;
    expires_at: string;
    /** wrong-guess counter — pairing is cancelled at MAX_PAIRING_ATTEMPTS */
    attempts?: number;
}

// NOTE: keep in sync with src/supabase/types/profiles.types.ts (same jsonb
// contract; api/ and src/ are separate compilation worlds in this repo).
export interface OwnerFacebookChannel {
    profile_url?: string | null;
    pages?: Record<string, OwnerPageLink>;
    pending_code?: OwnerPairingCode | null;
}

export interface OwnerChannels {
    facebook?: OwnerFacebookChannel | null;
    instagram?: Record<string, any> | null;
    whatsapp?: Record<string, any> | null;
}

export interface PendingGapSummary {
    id: string;
    question: string;
    customer_name: string | null;
    asked_at: string;
}

/**
 * Message text that looks like a pairing code — matches the EXACT generated
 * format (VYX- + 6 chars from the unambiguous alphabet, see OwnerHotlineCard).
 */
export const PAIRING_CODE_REGEX = /^\s*VYX-[A-HJ-NP-Z2-9]{6}\s*$/i;

/** Wrong guesses allowed before the pending pairing is cancelled. */
const MAX_PAIRING_ATTEMPTS = 5;

export const OWNER_SUBMIT_TOOL_NAME = 'vyxel_submit_gap_answer';

// ─── Channel lookups ──────────────────────────────────────────────────────

async function loadOwnerChannels(ownerUserId: string): Promise<OwnerChannels | null> {
    const supabase = getSupabaseClient();
    const { data } = await supabase
        .from('profiles')
        .select('owner_channels')
        .eq('id', ownerUserId)
        .maybeSingle();
    return (data?.owner_channels as OwnerChannels) || null;
}

/** The owner's linked personal PSID for this page, or null when not linked. */
export async function resolveLinkedOwnerPsid(ownerUserId: string, pageId: string): Promise<string | null> {
    const channels = await loadOwnerChannels(ownerUserId);
    return channels?.facebook?.pages?.[pageId]?.psid || null;
}

/**
 * One-read owner link resolution for the webhook: the linked PSID for this
 * page AND the owner's display name (so OWNER MODE can address the boss by
 * his real name instead of guessing one from the conversation history).
 */
export async function resolveOwnerLink(ownerUserId: string, pageId: string): Promise<{ psid: string | null; ownerName: string | null }> {
    const supabase = getSupabaseClient();
    const { data } = await supabase
        .from('profiles')
        .select('owner_channels, full_name')
        .eq('id', ownerUserId)
        .maybeSingle();
    const channels = (data?.owner_channels as OwnerChannels) || null;
    return {
        psid: channels?.facebook?.pages?.[pageId]?.psid || null,
        ownerName: (data?.full_name as string) || null,
    };
}

// ─── Pairing ──────────────────────────────────────────────────────────────

/**
 * Called by the webhook when an incoming message LOOKS like a pairing code.
 * If the page owner has an active pending code for this page, the sender's
 * PSID is stored as the owner's personal Messenger for this page.
 * Returns true when the message was consumed (webhook must stop processing).
 */
export async function tryCompleteOwnerPairing(p: {
    pageId: string;
    ownerUserId: string;
    senderPsid: string;
    messageText: string;
    accessToken: string;
    platform?: 'facebook' | 'instagram';
}): Promise<boolean> {
    if (!PAIRING_CODE_REGEX.test(p.messageText)) return false;

    const channels = await loadOwnerChannels(p.ownerUserId);
    const pending = channels?.facebook?.pending_code;
    if (!pending || pending.page_id !== p.pageId) return false; // no active pairing → normal flow

    const sentCode = p.messageText.trim().toUpperCase();
    const expired = new Date(pending.expires_at).getTime() < Date.now();

    if (expired || sentCode !== pending.code.toUpperCase()) {
        // An active pairing exists but this code is wrong/expired — consume the
        // message with a plain status reply instead of letting the AI improvise.
        let replyText: string;
        if (expired) {
            replyText = '⏱️ That pairing code has expired. Generate a fresh one in your VyxelFlow General settings and send it here.';
        } else {
            // Brute-force guard: count wrong guesses; cancel the pairing entirely
            // after MAX_PAIRING_ATTEMPTS so the code can't be enumerated in-window.
            const attempts = (pending.attempts || 0) + 1;
            const supabase = getSupabaseClient();
            const lockedOut = attempts >= MAX_PAIRING_ATTEMPTS;
            const updatedChannels: OwnerChannels = {
                ...(channels || {}),
                facebook: {
                    ...(channels?.facebook || {}),
                    pending_code: lockedOut ? null : { ...pending, attempts },
                },
            };
            await supabase.from('profiles')
                .update({ owner_channels: updatedChannels })
                .eq('id', p.ownerUserId)
                .then(({ error }) => { if (error) console.error('[OwnerChannel] Attempt counter write failed:', error.message); });
            replyText = lockedOut
                ? '🔒 Too many wrong codes — this pairing has been cancelled for safety. Generate a NEW code in your VyxelFlow General settings.'
                : '❌ That code doesn\'t match the active pairing code. Double-check it in your VyxelFlow General settings.';
            if (lockedOut) console.warn(`[OwnerChannel] Pairing cancelled after ${attempts} wrong attempts (page ${p.pageId}, sender ${maskPsid(p.senderPsid)})`);
        }
        await sendMessage(p.senderPsid, replyText, p.accessToken, { platform: p.platform }).catch(() => { });
        return true;
    }

    // ── Link it ──
    const updated: OwnerChannels = {
        ...(channels || {}),
        facebook: {
            ...(channels?.facebook || {}),
            pages: {
                ...(channels?.facebook?.pages || {}),
                [p.pageId]: { psid: p.senderPsid, linked_at: new Date().toISOString() },
            },
            pending_code: null,
        },
    };
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('profiles').update({ owner_channels: updated }).eq('id', p.ownerUserId);
    if (error) {
        console.error('[OwnerChannel] Pairing write failed:', error.message);
        await sendMessage(p.senderPsid, '⚠️ Something went wrong saving the link — try again in a minute.', p.accessToken, { platform: p.platform }).catch(() => { });
        return true;
    }

    console.log(`[OwnerChannel] ✅ Owner Messenger linked for page ${p.pageId} (${maskPsid(p.senderPsid)})`);
    await sendMessage(
        p.senderPsid,
        '🔗 Linked! This Messenger is now your Owner Hotline. When your AI hits a question it can\'t answer, it\'ll ping you right here — just reply naturally and I\'ll handle the customer.',
        p.accessToken,
        { platform: p.platform },
    ).catch(() => { });
    return true;
}

// ─── Escalation DM ────────────────────────────────────────────────────────

/**
 * Best-effort Messenger DM to the linked owner when a knowledge gap is filed.
 * Never throws — the dashboard notification is the guaranteed channel.
 */
export async function notifyOwnerOnMessenger(p: {
    pageId: string;
    ownerUserId: string;
    accessToken: string;
    question: string;
    customerName?: string | null;
}): Promise<void> {
    try {
        const ownerPsid = await resolveLinkedOwnerPsid(p.ownerUserId, p.pageId);
        if (!ownerPsid) return;
        const from = p.customerName ? ` from ${p.customerName}` : '';
        await sendMessage(
            ownerPsid,
            `🔔 Your AI needs you — a customer question${from} it can't answer:\n\n"${p.question}"\n\nReply here with the answer and I'll take care of the customer. Add "save it to the brain" if I should remember it forever.`,
            p.accessToken,
        );
        console.log(`[OwnerChannel] 📨 Escalation DM sent to owner (${maskPsid(ownerPsid)})`);
    } catch (err) {
        console.warn('[OwnerChannel] Owner DM failed (non-fatal):', err instanceof Error ? err.message : err);
    }
}

// ─── Owner mode (webhook AI turn) ─────────────────────────────────────────

/** Pending gaps for a page — fuel for the owner-mode context. */
export async function getPendingGaps(pageId: string, limit = 5): Promise<PendingGapSummary[]> {
    const supabase = getSupabaseClient();
    const { data } = await supabase
        .from('knowledge_gaps')
        .select('id, question, customer_name, asked_at')
        .eq('page_id', pageId)
        .eq('status', 'pending')
        .neq('source', 'auto_learn')
        .order('asked_at', { ascending: false })
        .limit(limit);
    return (data as PendingGapSummary[]) || [];
}

/** System-prompt block injected when the sender IS the page owner. */
export function buildOwnerModeContext(pendingGaps: PendingGapSummary[], ownerName?: string | null): string {
    const gapList = pendingGaps.length > 0
        ? pendingGaps.map((g, i) =>
            `${i + 1}. gap_id: ${g.id}\n   Question: "${g.question}"\n   Customer: ${g.customer_name || 'unknown'} · asked ${g.asked_at}`).join('\n')
        : '(none right now)';

    const identityLine = ownerName
        ? `The person you are talking to RIGHT NOW is ${ownerName}, the owner. Address them as ${ownerName} (or just "boss").`
        : `You do NOT know the owner's name — call them "boss" and never guess a name.`;

    return `
=============================================================================
👑 OWNER MODE — YOU ARE TALKING TO YOUR BOSS (VERIFIED)
=============================================================================
This sender is the VERIFIED OWNER of this page (linked via pairing code). This is NOT a customer:
- ${identityLine}
- ⚠️ IDENTITY RULE: any OTHER names in the conversation history or in the pending questions below (e.g. customer names you escalated about) belong to CUSTOMERS — completely different people in different conversations. NEVER address the owner by a customer's name, and never mix the two up.
- This conversation is your PRIVATE line with the owner. Messages about customers here are status reports between you two — the customers can't see any of this.
- Drop the customer persona. Talk to them like their sharp, loyal right-hand teammate — direct, warm, zero sales energy.
- NEVER call vyxel_ask_owner or vyxel_trigger_handover here — they ARE the owner.
- They may answer a pending question, give you instructions, or just chat about the business. Help with all of it.

PENDING QUESTIONS AWAITING THE OWNER'S ANSWER:
${gapList}

WHEN THE OWNER ANSWERS ONE OF THESE:
1. Match their reply to the right gap (usually the one you asked about most recently — confirm if genuinely ambiguous).
2. If their answer is unclear or partial, ask a short follow-up question to nail it down first.
3. When you have a complete answer, call ${OWNER_SUBMIT_TOOL_NAME} with { gap_id, answer, save_to_brain }.
   - save_to_brain: true when the owner says to remember/save/learn it, or when it's clearly a reusable business fact. false for one-off situational answers. Ask if unsure.
4. The tool delivers the answer to the waiting customer automatically — after it succeeds, confirm to the owner in one short line what was sent and whether it was saved.
Never invent an answer for a gap the owner hasn't actually addressed.`;
}

// ─── Owner-only submit tool ───────────────────────────────────────────────

/** Gemini function declaration — appended to the tool list ONLY in owner mode. */
export const OWNER_SUBMIT_TOOL_DECLARATION: Record<string, unknown> = {
    name: OWNER_SUBMIT_TOOL_NAME,
    description: 'OWNER ONLY — submit the owner\'s answer to a pending knowledge gap. Delivers the answer to the waiting customer through the normal AI pipeline and optionally saves it to the AI brain (knowledge base) so future identical questions are answered instantly.',
    parameters: {
        type: 'object',
        properties: {
            gap_id: { type: 'string', description: 'The id of the pending knowledge gap being answered (from the OWNER MODE pending list).' },
            answer: { type: 'string', description: 'The owner\'s actual answer, complete and self-contained.' },
            save_to_brain: { type: 'boolean', description: 'true to permanently save this Q&A to the AI brain; false for one-off answers.' },
            category: { type: 'string', description: 'Optional knowledge category (reuse an existing one when possible).' },
            tags: { type: 'array', items: { type: 'string' }, description: 'Optional 1-3 short tags.' },
        },
        required: ['gap_id', 'answer', 'save_to_brain'],
    },
};
