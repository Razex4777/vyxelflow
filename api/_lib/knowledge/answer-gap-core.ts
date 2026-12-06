/**
 * ANSWER GAP — core engine (transport-agnostic)
 * ─────────────────────────────────────────────────────────────────────────
 * One engine, two entry points:
 *   • /api/messenger/answer-gap  — dashboard Owner Inbox (HTTP, JWT/secret auth)
 *   • vyxel_submit_gap_answer    — Owner Hotline tool (owner answers on Messenger)
 *
 * The owner's text is NOT sent directly to the customer — it's injected as
 * context (fact OR instruction, tools enabled) so the AI crafts a natural,
 * on-brand reply, delivered through the same voice pipeline as the webhook.
 */

import { createClient } from '@supabase/supabase-js';
import { HandoverService } from '../messenger/handover-service.js';
import { getChatHistory } from '../services/supabase/chat.js';
import { saveChatMessage } from '../services/supabase/chat-mutations.js';
import { getPageConfig, getChatbotSettings } from '../services/supabase/pages.js';
import { generateAIResponse } from '../gemini/index.js';
import { notify } from '../services/notifications/dispatcher.js';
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

/**
 * Canonical form of a question — the exact-match dedup key.
 * Mirrors edge-mcp's `normalizeQuestion` (Latin + Arabic punctuation).
 */
function normalizeQuestion(q: string): string {
    return (q || '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/^[\s?!.,:;؟،؛…"'«»]+|[\s?!.,:;؟،؛…"'«»]+$/g, '')
        .trim();
}

/** Word-ish runs in ANY script (Latin, Arabic, Cyrillic, CJK…). */
function tokenize(text: string): string[] {
    return normalizeQuestion(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
}

/**
 * Weighs every word by how RARE it is across this page's own questions.
 *
 * Deliberately NOT a hardcoded stop-word list: such a list only covers the
 * languages someone thought to type out, and silently does nothing for the
 * rest. Let the corpus decide what is filler instead — a word appearing in most
 * of the page's questions ("the", "واش", "quels") carries almost no signal and
 * gets a weight near 0, while a rare one ("refund", "القنوات", "livraison")
 * dominates. Plain IDF: log(N / df). Language-agnostic, nothing to maintain.
 *
 * Mirrors `buildQuestionIdf` in edge-mcp's knowledge-base/shared.ts.
 */
function buildQuestionIdf(questions: string[]): Map<string, number> {
    const docFreq = new Map<string, number>();
    for (const q of questions) {
        for (const word of new Set(tokenize(q))) {
            docFreq.set(word, (docFreq.get(word) || 0) + 1);
        }
    }
    const total = Math.max(questions.length, 1);
    const idf = new Map<string, number>();
    for (const [word, df] of docFreq) {
        idf.set(word, Math.log(total / df));
    }
    return idf;
}

/** An unseen word is maximally informative — treat it as rare, not as filler. */
const UNSEEN_IDF = 1.5;
/**
 * Both questions must be at least this covered by their shared meaning.
 *
 * Calibrated on real data. The discriminator is the WEAKER side's coverage:
 *   real duplicate  ("…تدعمها المنصة؟" vs "…تدعمها منصة VyxelFlow؟")  → 0.53
 *   containment     ("prices?" ⊂ "prices for enterprise in Europe?")   → 0.07
 *   unrelated       ("channels?" vs "plans?")                          → 0.06
 * A duplicate holds ~0.5 on BOTH sides; containment collapses on the longer
 * one (its extra words carry real meaning). 0.40 sits in the wide gap between.
 */
const SAME_QUESTION_THRESHOLD = 0.40;

/**
 * True when two questions ask the SAME thing.
 *
 * Exact normalization is not enough in practice: Auto Learn re-phrases the same
 * question slightly on different passes ("واش هي القنوات اللي تدعمها المنصة؟" vs
 * "واش هي القنوات اللي تدعمها منصة VyxelFlow؟"), and each variant hashed to a
 * different key, so the brain accumulated near-identical cards.
 */
export function isSameQuestion(a: string, b: string, idf?: Map<string, number>): boolean {
    const na = normalizeQuestion(a);
    const nb = normalizeQuestion(b);
    if (!na || !nb) return false;
    if (na === nb) return true;

    const ta = new Set(tokenize(na));
    const tb = new Set(tokenize(nb));
    if (!ta.size || !tb.size) return false;

    const weight = (w: string) => (idf ? (idf.get(w) ?? UNSEEN_IDF) : 1);

    // Coverage must hold in BOTH directions. Scoring only the smaller set makes
    // containment look like identity: "what are your prices?" is fully contained
    // in "what are your prices for enterprise customers in Europe?", so the
    // smaller side scores 100% and the two get merged — even though the second
    // asks something materially narrower. Requiring the LARGER side to clear the
    // bar too means the extra words must themselves be low-signal (filler) for
    // the questions to count as the same.
    let sharedWeight = 0;
    let weightA = 0;
    let weightB = 0;
    for (const word of ta) {
        const w = weight(word);
        weightA += w;
        if (tb.has(word)) sharedWeight += w;
    }
    for (const word of tb) {
        weightB += weight(word);
    }
    if (weightA === 0 || weightB === 0) return false;

    return sharedWeight / weightA >= SAME_QUESTION_THRESHOLD
        && sharedWeight / weightB >= SAME_QUESTION_THRESHOLD;
}

/**
 * Find an existing brain card that already asks this question (exact or
 * near-duplicate).
 *
 * Returns `{ id }` on a hit, `{ id: null }` when the question is genuinely new,
 * and `{ failed: true }` when the lookup itself could not be completed.
 *
 * The three outcomes must stay distinct. PostgREST reports query failures
 * through `{ error }` rather than by throwing, so collapsing a failed lookup
 * into "no match" (the old behaviour) meant a transient DB error silently
 * created the very duplicate this function exists to prevent.
 */
async function findExistingEntry(
    supabase: ReturnType<typeof service>,
    pageId: string,
    question: string,
): Promise<{ id: string | null; failed?: boolean }> {
    try {
        const { data, error } = await supabase
            .from('knowledge_base')
            .select('id, question')
            .eq('page_id', pageId);

        if (error) {
            console.error('[AnswerGap] Duplicate lookup failed:', error.message);
            return { id: null, failed: true };
        }
        if (!data?.length) return { id: null };

        // Weight words by rarity across this page's own questions.
        const rows = data as { id: string; question: string }[];
        const idf = buildQuestionIdf([...rows.map((r) => r.question), question]);

        const hit = rows.find((row) => isSameQuestion(question, row.question, idf));
        return { id: hit ? hit.id : null };
    } catch (e) {
        console.error('[AnswerGap] Duplicate lookup threw:', e instanceof Error ? e.message : e);
        return { id: null, failed: true };
    }
}

export interface ExecuteAnswerGapParams {
    gapId: string;
    answer: string;
    saveToBrain: boolean;
    /** undefined = fall back to the AI's suggestion; null = no category */
    overrideCategory?: string | null;
    overrideTags?: string[] | null;
    /** When set, the gap's page MUST belong to this user (browser callers). */
    requireOwnerUserId?: string | null;
}

export interface ExecuteAnswerGapResult {
    status: number;
    data: Record<string, unknown>;
}

export async function executeAnswerGap(p: ExecuteAnswerGapParams): Promise<ExecuteAnswerGapResult> {
    const { gapId, answer, saveToBrain, overrideCategory, overrideTags } = p;
    const supabase = service();

    // 1. Load the gap
    console.log('[AnswerGap] Loading gap:', gapId);
    const { data: gap, error: gapErr } = await supabase
        .from('knowledge_gaps')
        .select('id, page_id, customer_psid, customer_name, question, ai_gap, status, asked_at, suggested_category, suggested_tags, source')
        .eq('id', gapId)
        .single();

    if (gapErr || !gap) {
        console.error('[AnswerGap] Gap load failed:', gapErr?.message);
        return { status: 404, data: { error: 'Gap not found' } };
    }
    console.log('[AnswerGap] Gap loaded:', gap.id, 'status:', gap.status, 'page:', gap.page_id);

    // Page owner id — used for the ownership check, the MCP profile, and notify
    const { data: pageOwner } = await supabase
        .from('facebook_pages')
        .select('user_id')
        .eq('page_id', gap.page_id)
        .single();
    const ownerProfileId = pageOwner?.user_id || null;

    if (p.requireOwnerUserId && ownerProfileId !== p.requireOwnerUserId) {
        return { status: 403, data: { error: 'Forbidden' } };
    }

    // Idempotency: already resolved
    if (gap.status === 'learned' || gap.status === 'answered') {
        return { status: 200, data: { skipped: true, reason: 'already_resolved' } };
    }

    // 1b. Claim the gap as 'answered' BEFORE the external send to prevent
    //     concurrent retries from double-sending the customer. `.select('id')`
    //     verifies exactly this request won the claim — 0 rows means a
    //     concurrent caller got there first (the earlier status read is stale).
    const now = new Date().toISOString();
    const { data: claimedRows, error: claimErr } = await supabase.from('knowledge_gaps')
        .update({ status: 'answered', answer, answered_at: now })
        .eq('id', gap.id)
        .in('status', ['pending']) // only claim if still pending
        .select('id');
    if (claimErr) {
        // A real DB error is transient/server-side → 5xx so the caller retries.
        // (A terminal conflict is the zero-row case handled just below.)
        console.error('[AnswerGap] Failed to claim gap:', claimErr.message);
        return { status: 500, data: { error: 'Gap claim failed — try again' } };
    }
    if (!claimedRows || claimedRows.length === 0) {
        return { status: 200, data: { skipped: true, reason: 'already_claimed' } };
    }

    // Downstream failures must leave the gap RETRYABLE — revert the claim.
    const revertClaim = async () => {
        try {
            await supabase.from('knowledge_gaps')
                .update({ status: 'pending', answer: null, answered_at: null })
                .eq('id', gap.id)
                .eq('status', 'answered');
        } catch { /* best-effort */ }
    };

    const isAutoLearn = gap.source === 'auto_learn';
    const maskedPsid = isAutoLearn ? 'auto_learn' : maskPsid(gap.customer_psid);

    // ── Auto Learn path: no customer to deliver to, just learn it ──
    if (isAutoLearn) {
        console.log('[AnswerGap] Auto Learn gap — skipping Messenger delivery, saving to brain directly');
        let brainSaved = false;
        const finalCategory = overrideCategory !== undefined ? overrideCategory : ((gap as any).suggested_category || null);
        const finalTags = overrideTags !== undefined ? overrideTags : ((gap as any).suggested_tags || null);

        // `question` is what a CUSTOMER would ask ("واش هي الخطط والأسعار؟").
        // `ai_gap` is the internal note explaining why Auto Learn asked
        // ("customers keep asking about paid plans and we have no details").
        // Preferring ai_gap here stored the internal note AS the question, so the
        // brain ended up with cards no customer would ever match against.
        const brainQuestion = String(gap.question || gap.ai_gap || '').trim();
        if (!brainQuestion) {
            await revertClaim();
            return { status: 400, data: { error: 'Gap has no question text to learn' } };
        }

        // Dedup: the owner may answer the same clarification twice (re-asked in a
        // later pass, or answered from both the dashboard and Messenger). Update
        // the existing card instead of stacking a near-identical one.
        //
        // A FAILED lookup is not "no duplicate" — treating it as such is how a
        // transient DB error would create the duplicate we are trying to avoid.
        // Revert and let the owner retry instead.
        const existing = await findExistingEntry(supabase, gap.page_id, brainQuestion);
        if (existing.failed) {
            await revertClaim();
            return { status: 500, data: { error: 'Could not check the knowledge base — try again' } };
        }

        // The lookup and the write must not interleave with a concurrent gap for
        // the same page, or both could find no match and both insert. The RPC
        // takes a per-page advisory lock and re-checks inside it.
        const { data: savedId, error: brainErr } = await supabase.rpc('answer_gap_upsert_brain_card', {
            p_page_id: gap.page_id,
            p_existing_id: existing.id,
            p_question: brainQuestion,
            p_answer: answer,
            p_gap_id: gap.id,
            p_category: finalCategory,
            p_tags: finalTags,
        });
        if (brainErr) {
            // The ONLY purpose of an auto-learn gap is the brain write — if it
            // failed, don't mark anything terminal; revert so the owner can retry.
            console.error('[AnswerGap] knowledge_base upsert failed:', brainErr.message);
            await revertClaim();
            return { status: 500, data: { error: 'Failed to save to the knowledge base — try again' } };
        }
        if (existing.id) {
            console.log(`[AnswerGap] Updated existing brain card ${existing.id} instead of creating a duplicate`);
        } else {
            console.log(`[AnswerGap] Created brain card ${savedId}`);
        }
        brainSaved = true;

        await supabase.from('knowledge_gaps').update({
            status: 'learned',
            saved_to_brain: true,
            delivered_at: now,
        }).eq('id', gap.id);

        console.log(`[AnswerGap] ✅ Auto Learn gap ${gap.id} learned`);
        return { status: 200, data: { success: true, learned: brainSaved } };
    }

    // ── Normal path: deliver to customer via Messenger ──

    // 2. Page config / token
    console.log('[AnswerGap] Loading page config for:', gap.page_id);
    const pageConfig = await getPageConfig(gap.page_id);
    if (!pageConfig?.access_token) {
        console.error('[AnswerGap] No access token for page:', gap.page_id, 'config exists:', !!pageConfig);
        await revertClaim();
        return { status: 400, data: { error: 'Page config missing access_token' } };
    }

    // 3. Feed the owner's answer to the AI as context — the AI writes the
    //    actual customer-facing reply in its own voice, not the raw owner text.
    const customerQuestion = gap.ai_gap || gap.question || '';
    const history = await getChatHistory(gap.page_id, gap.customer_psid, 10);
    const chatbotSettings = await getChatbotSettings(gap.page_id).catch(() => null);

    const resumePrompt = `[SYSTEM RESUME — OWNER ANSWERED]
The owner of the business just answered the question you escalated. Here is what the owner said:
"""
${answer}
"""
The customer originally asked: "${customerQuestion}"

HOW TO USE THE OWNER'S ANSWER:
- If it is a FACT (a price, a policy, a detail): reply to the customer naturally with it, as if you always knew it.
- If it is an INSTRUCTION (e.g. "check our website", "search the web", "look it up in the sheet"): EXECUTE it NOW with your tools, extract the actual information, and reply with the REAL result. NEVER forward the errand to the customer ("go check the site yourself" = total failure), and NEVER reply before the tools have returned.
- Do NOT quote the owner or say "the owner told me" — the knowledge is simply yours.
- Do NOT call vyxel_ask_owner again for this question — it has just been answered.
Keep your normal conversational style and language.`;

    console.log('[AnswerGap] Generating AI reply using owner answer as context...');
    const aiResult = await generateAIResponse(
        resumePrompt,
        history,
        pageConfig,
        [],   // no media
        null, // no user context
        chatbotSettings,
        null, // no behavior context
        ownerProfileId, // enable the tool loop (owner answers can be instructions)
    );

    if (!aiResult.success || !aiResult.text) {
        // ── Fail closed: NEVER send the owner's raw text to the customer ──
        // (it can contain internal notes/instructions — same policy as the
        // urgence handler). Revert the claim so the answer stays retryable.
        console.error('[AnswerGap] AI generation failed — raw owner answer NOT sent, gap reverted to pending');
        await revertClaim();
        return { status: 502, data: { error: 'AI generation failed — try again' } };
    } else {
        // 5. Send the AI's polished reply through the SAME voice pipeline as
        //    the webhook: Voice protocol decides text vs voice, the annotator
        //    runs when enabled, and the annotation is persisted for continuity.
        const aiReply = sanitizeToolLeakage(aiResult.text);
        console.log('[AnswerGap] AI reply generated (' + aiReply.length + ' chars), sending to customer:', maskPsid(gap.customer_psid));

        const voiceConfig = await getVoiceConfig(gap.page_id).catch(() => null);
        const lastUserMsg = [...history].reverse().find(h => h.role === 'user');
        const userSentVoice = lastUserMsg?.content?.includes('[🎤') ? { type: 'audio' } : undefined;
        const ttsContext = buildTTSContext(voiceConfig, chatbotSettings, userSentVoice, aiReply, customerQuestion, history);

        const sendResult = await sendWithTTS(ttsContext, {
            senderId: gap.customer_psid,
            accessToken: pageConfig.access_token,
            platform: 'facebook',
        });
        if (!sendResult.success) {
            console.error('[AnswerGap] Send failed:', JSON.stringify(sendResult).slice(0, 200));
            await revertClaim();
            return { status: 502, data: { error: 'Failed to send message via Facebook' } };
        }
        console.log(`[AnswerGap] Send OK (${sendResult.usedVoice ? 'voice' : 'text'})`);
        await saveChatMessage({
            page_id: gap.page_id,
            user_sender_id: gap.customer_psid,
            message: sendResult.usedVoice ? `[🔊 VOICE] ${aiReply}` : aiReply,
            role: 'assistant',
            metadata: {
                source: 'owner_inbox',
                gap_id: gap.id,
                owner_context: answer.slice(0, 200),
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
    }

    // 4. Un-mute the AI — ONLY AFTER the customer has actually been answered.
    //    (Doing this up-front would leave the customer un-muted on a failed
    //    generation/send, so the AI would re-respond and re-guess the fact.)
    console.log('[AnswerGap] Resolving handover (un-muting AI)...');
    await HandoverService.resolveHandover(gap.page_id, gap.customer_psid).catch((e) => {
        console.error('[AnswerGap] Handover resolve failed:', e instanceof Error ? e.message : e);
    });

    // 5. Learn it — the magic. Future identical questions get answered instantly.
    let brainSaved = false;
    if (saveToBrain) {
        const finalCategory = overrideCategory !== undefined ? overrideCategory : ((gap as any).suggested_category || null);
        const finalTags = overrideTags !== undefined ? overrideTags : ((gap as any).suggested_tags || null);
        const { error: brainErr } = await supabase.from('knowledge_base').insert({
            page_id: gap.page_id,
            question: gap.ai_gap || gap.question,
            answer,
            source: 'owner_inbox',
            gap_id: gap.id,
            is_active: true,
            category: finalCategory,
            tags: finalTags,
        });
        if (brainErr) {
            console.error('[AnswerGap] knowledge_base insert failed:', brainErr.message);
        } else {
            brainSaved = true;
        }
    }

    // 6. Mark the gap with final status + timeline
    const { error: finalErr } = await supabase.from('knowledge_gaps').update({
        status: brainSaved ? 'learned' : 'answered',
        saved_to_brain: brainSaved,
        delivered_at: now,
    }).eq('id', gap.id);
    if (finalErr) {
        console.error('[AnswerGap] Failed to set final gap status:', finalErr.message);
        // Don't fail the whole request — the answer WAS delivered to the customer.
    }

    // 7. Notify owner: delivered + learned (in-app only)
    if (pageOwner?.user_id) {
        notify({
            type: 'gap_answered',
            userId: pageOwner.user_id,
            pageId: gap.page_id,
            senderPsid: gap.customer_psid,
            senderName: gap.customer_name || maskedPsid,
            actionUrl: `/dashboard/owner-inbox?gap=${gap.id}`,
            sendEmail: true,
            templateData: { senderName: gap.customer_name || maskedPsid, gapId: gap.id },
        }).catch(() => { });
    }

    console.log(`[AnswerGap] ✅ Delivered + ${brainSaved ? 'learned' : 'answered'} gap ${gap.id} for ${maskedPsid}`);
    return { status: 200, data: { success: true, learned: brainSaved } };
}
