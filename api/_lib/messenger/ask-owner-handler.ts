/**
 * Ask-the-Owner · System-prompt instruction + follow-up handler (Vercel-only)
 * ─────────────────────────────────────────────────────────────────────────
 * NO fixed/hard-coded customer text lives anywhere in this flow. The AI always
 * writes what the customer sees, in their language and the page's voice.
 *
 * The INITIAL escalation runs on the edge MCP worker as the built-in
 * `vyxel_ask_owner` tool (files the ticket, mutes the AI, notifies the owner)
 * and returns an INSTRUCTION; the AI's own next turn writes the reassurance.
 *
 * What stays here (Vercel-only, not tool calls):
 *  - `buildAskOwnerInstruction()` — teaches the model WHEN to escalate.
 *  - `handleAskOwnerFollowUp()`   — runs at the top-of-webhook mute check when
 *    a customer messages again WHILE awaiting the owner. It is NOT a tool call
 *    (the AI is muted, there is no live turn), so it can't produce AI text — it
 *    just records the impatience and re-pings the owner, staying silent to the
 *    customer until the owner answers or the SLA resumes the AI.
 */

import { getSupabaseClient } from '../services/supabase/client.js';
import { notify, getPageOwnerId } from '../services/notifications/dispatcher.js';
import { maskPsid } from '../utils/privacy.js';

// ─── System-prompt instruction ────────────────────────────────────────────

/**
 * System-prompt rule that teaches the model WHEN to call `vyxel_ask_owner`.
 * Injected only when ask-owner is enabled for the page. The tool itself is the
 * built-in served by the edge MCP worker.
 *
 * If the page has persistent knowledge categories, they're listed so the AI
 * can tag its escalation with the right one — preventing duplicate categories
 * (price vs costs vs Pricing).
 */
export async function buildAskOwnerInstruction(pageId?: string): Promise<string> {
    // Fetch the page's EXISTING categories and tags so the AI reuses them
    // instead of minting near-duplicates (price vs costs vs Pricing). Only when
    // nothing in the list fits should it generate a fresh one.
    let categoryBlock = '';
    if (pageId) {
        try {
            const supabase = getSupabaseClient();
            const [{ data: cats }, { data: kbTags }, { data: gapTags }] = await Promise.all([
                supabase
                    .from('knowledge_categories')
                    .select('name')
                    .eq('page_id', pageId)
                    .order('sort_order', { ascending: true })
                    .limit(30),
                supabase
                    .from('knowledge_base')
                    .select('tags')
                    .eq('page_id', pageId)
                    .limit(200),
                supabase
                    .from('knowledge_gaps')
                    .select('suggested_tags')
                    .eq('page_id', pageId)
                    .limit(200),
            ]);

            // Union of every tag ever used on this page (deduped, case-insensitive).
            const seen = new Map<string, string>();
            const collect = (arr: any[] | null, key: string) => {
                for (const row of arr || []) {
                    for (const t of (row?.[key] || []) as string[]) {
                        const clean = String(t).trim();
                        if (clean && !seen.has(clean.toLowerCase())) seen.set(clean.toLowerCase(), clean);
                    }
                }
            };
            collect(kbTags as any[], 'tags');
            collect(gapTags as any[], 'suggested_tags');
            const existingTags = [...seen.values()].slice(0, 40);

            const lines: string[] = [];
            if (cats && cats.length > 0) {
                lines.push(`EXISTING CATEGORIES for this page: ${cats.map((c: any) => c.name).join(', ')}. Pass the best-matching one as "category". Only if NONE fits should you omit it (the owner assigns a new one).`);
            }
            if (existingTags.length > 0) {
                lines.push(`EXISTING TAGS already in use on this page: ${existingTags.join(', ')}. REUSE the ones that fit — do not invent a near-duplicate of an existing tag. Only add a brand-new tag when nothing in this list describes the question.`);
            }
            if (lines.length > 0) categoryBlock = '\n\n' + lines.join('\n');
        } catch { /* non-fatal */ }
    }

    return [
        '',
        '=============================================================================',
        "DON'T KNOW A FACT? ASK THE OWNER FIRST — vyxel_ask_owner (CRITICAL)",
        '=============================================================================',
        'The single worst thing you can do is INVENT a fact. The moment a customer asks for a SPECIFIC piece of information about this business that you do not actually have, your FIRST move is to ask the owner — never to guess, estimate, or say "probably". This works for ANY kind of business (services, agency, restaurant, clinic, school, software, shop — whatever this page is).',
        '',
        'Call `vyxel_ask_owner` when a customer asks for a specific business fact that is NOT in your business context, NOT in the LEARNED ANSWERS section, and NOT returned by a tool. In plain terms: any concrete detail, policy, availability, commitment, figure, or specification that you were never actually told. If you catch yourself about to type a specific value and you are not 100% sure it is real, STOP and ask the owner instead.',
        '',
        'How to do it:',
        '1. Call `vyxel_ask_owner` with { message: <one clear sentence describing exactly what you need from the owner> }. page_id and psid are added for you automatically.',
        '2. You SHOULD also pass optional "category" and "tags" (1-3 short keywords). ALWAYS prefer the EXISTING CATEGORIES / EXISTING TAGS listed below — reuse an existing one whenever it fits. Only invent a NEW category or tag when nothing in those lists matches. This keeps the owner\'s knowledge base clean instead of littered with duplicates.',
        '3. The tool files the question for the owner and returns you an instruction. FOLLOW it: reply to the customer in ONE short message, in THEIR language and your normal voice, telling them you are confirming this with the team and will get right back to them.',
        '4. In that reply you are FORBIDDEN from stating the specific value the customer asked about — you do not know it yet, so naming one would be a lie. Just reassure them warmly.',
        '',
        'Hard rules:',
        '- The message you file MUST describe what the customer ACTUALLY asked, anchored to their exact words in THIS conversation. NEVER guess, assume, or substitute the topic — if the customer never mentioned a subject (pricing, delivery, anything), it must NOT appear in your escalation.',
        '- If the customer\'s request is AMBIGUOUS (e.g. "can you ask them for me?" without saying what), do NOT escalate yet. First ask the customer ONE short clarifying question — or, if the immediately previous messages make the topic obvious, use THAT topic. Only call the tool once you know exactly what they want answered.',
        '- Ask the owner FIRST, before you ever type a number you are unsure about.',
        '- Only escalate GENUINE unknown facts. Greetings, small talk, or anything you can answer from your context / LEARNED ANSWERS → just answer normally, no tool.',
        '- Once a fact is in LEARNED ANSWERS it IS known — answer it directly, do not re-ask the owner.',
        '- This is DIFFERENT from vyxel_trigger_handover (that is for angry / legal / "give me a human" situations). vyxel_ask_owner is purely for a missing FACT.',
        categoryBlock,
    ].join('\n');
}

// ─── Follow-up handler (Vercel-only, mute-check path — NOT a tool call) ──────

export async function handleAskOwnerFollowUp(p: {
    pageId: string;
    psid: string;
    accessToken: string | null;
    platform?: 'page' | 'instagram';
}): Promise<void> {
    const supabase = getSupabaseClient();

    const { data: gap } = await supabase
        .from('knowledge_gaps')
        .select('id, follow_up_count, customer_name, customer_avatar_url')
        .eq('page_id', p.pageId)
        .eq('customer_psid', p.psid)
        .eq('status', 'pending')
        .order('asked_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    const newCount = (gap?.follow_up_count ?? 0) + 1;
    if (gap?.id) {
        await supabase.from('knowledge_gaps').update({ follow_up_count: newCount }).eq('id', gap.id);
    }

    // No customer message here: the AI is muted (no live turn to author text) and
    // we never send fixed/template copy. We only record the impatience on the
    // ticket and re-ping the owner so they see the customer is waiting.
    const ownerId = await getPageOwnerId(p.pageId);
    if (ownerId) {
        notify({
            type: 'gap_followup',
            userId: ownerId,
            pageId: p.pageId,
            severity: 'high',
            senderPsid: p.psid,
            senderName: gap?.customer_name || maskPsid(p.psid),
            senderAvatar: gap?.customer_avatar_url || undefined,
            actionUrl: `/dashboard/owner-inbox${gap?.id ? `?gap=${gap.id}` : ''}`,
            sendEmail: true,
            templateData: {
                senderName: gap?.customer_name || maskPsid(p.psid),
                followUps: String(newCount),
                gapId: gap?.id || '',
            },
        }).catch(() => {});
    }

    console.log(`[AskOwner] Follow-up #${newCount} from ${maskPsid(p.psid)} while awaiting owner.`);
}
