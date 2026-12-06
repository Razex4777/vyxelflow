/**
 * Conversation Compaction — Rolling Long-Term Memory
 * ─────────────────────────────────────────────────────────────────────────
 * Replaces the old destructive cleanup (which DELETED chat_logs rows beyond
 * historyLimit, giving the bot permanent amnesia). Instead, once a
 * conversation reaches CHAT_CONFIG.compact.threshold messages, the older
 * messages are folded into the customer's rolling summary in
 * `conversation_summaries` — the same row the backfill feature writes, and
 * the same slot the prompt already injects every turn as prior-conversation
 * context (userContext.priorConversationSummary).
 *
 * Memory model after compaction:
 *   • chat_logs (last historyLimit rows)  → short-term, verbatim
 *   • conversation_summaries.summary      → long-term, compressed facts
 * Raw chat_logs rows are NEVER deleted here — Live Inbox history and
 * quote-reply mid resolution (getChatMessageByMid) depend on them.
 *
 * Watermark: `last_summarized_at` marks how far the summary covers. Each run
 * summarizes only rows AFTER the watermark and OLDER than the keepRecent
 * boundary, then advances the watermark. Runs are serialized per user by the
 * webhook's message lock (compaction fires while the lock is still held).
 */

import { getSupabaseClient } from '../../../../services/supabase/client.js';
import { CHAT_CONFIG } from '../../../../gemini/config.js';
import { maskPsid } from '../../../../utils/privacy.js';
import { summarizeWithGemini } from '../conversation-backfill/index.js';

/** Safety cap on rows summarized per run (one run fires per incoming message) */
const MAX_ROWS_PER_RUN = 100;

interface CompactableRow {
    message: string;
    role: string;
    timestamp: string;
}

/** Merge prompt: existing rolling memory + new messages → one updated memory */
function buildMergePrompt(maxChars: number): string {
    return `You maintain the long-term memory of a business page's conversation with ONE customer. You are given the CURRENT MEMORY (may be empty) and NEW MESSAGES that just aged out of the recent window. Produce ONE updated memory that merges both.

Rules:
- Keep only durable, business-relevant facts: who the customer is, what they wanted, products/services discussed, prices quoted, promises or commitments made, orders/decisions, complaints, and still-open items.
- Newer information overrides older (e.g. an updated price or changed decision).
- Drop greetings, small talk, and anything with no future value.
- Write in the SAME LANGUAGE as the conversation.
- Hard limit: ${maxChars} characters. Plain text only — no labels, headers, or formatting.

Output ONLY the updated memory text.`;
}

/**
 * Fold messages that aged out of the recent window into the rolling summary.
 * Cheap no-op for small conversations (single COUNT query). Never throws —
 * memory maintenance must not break the reply path.
 */
export async function compactConversationIfNeeded(pageId: string, psid: string): Promise<void> {
    try {
        const { threshold, keepRecent, minBatch, summaryMaxChars } = CHAT_CONFIG.compact;
        const supabase = getSupabaseClient();

        // 1. Cheap gate: is this conversation big enough to need compaction?
        const { count, error: countError } = await supabase
            .from('chat_logs')
            .select('*', { count: 'exact', head: true })
            .eq('page_id', pageId)
            .eq('user_sender_id', psid);
        if (countError || !count || count < threshold) return;

        // 2. Current rolling summary + watermark (row may not exist yet)
        const { data: summaryRow } = await supabase
            .from('conversation_summaries')
            .select('summary, message_count, last_summarized_at')
            .eq('page_id', pageId)
            .eq('psid', psid)
            .maybeSingle();

        // 3. Boundary timestamp: the keepRecent-th newest message. Everything
        // OLDER than this is eligible for folding into long-term memory.
        const { data: boundaryRows } = await supabase
            .from('chat_logs')
            .select('timestamp')
            .eq('page_id', pageId)
            .eq('user_sender_id', psid)
            .order('timestamp', { ascending: false })
            .range(keepRecent - 1, keepRecent - 1);
        const boundaryTs: string | undefined = boundaryRows?.[0]?.timestamp;
        if (!boundaryTs) return;

        // 4. Uncompacted old rows: after the watermark, before the boundary
        let query = supabase
            .from('chat_logs')
            .select('message, role, timestamp')
            .eq('page_id', pageId)
            .eq('user_sender_id', psid)
            .lt('timestamp', boundaryTs)
            .order('timestamp', { ascending: true })
            .limit(MAX_ROWS_PER_RUN);
        if (summaryRow?.last_summarized_at) {
            query = query.gt('timestamp', summaryRow.last_summarized_at);
        }
        const { data: rows } = await query;
        const compactable = (rows || []) as CompactableRow[];

        // Amortize Gemini cost: wait until a meaningful batch accumulated
        if (compactable.length < minBatch) return;

        console.log(`[Compact] 🧠 Folding ${compactable.length} message(s) into long-term memory for ${maskPsid(psid)} (conversation: ${count} rows)`);

        // 5. Merge with Gemini: current memory + aged-out messages → new memory
        const transcript = compactable
            .map((r) => `${r.role === 'user' ? 'Customer' : 'Business'}: ${r.message}`)
            .join('\n');
        const mergeInput = summaryRow?.summary
            ? `CURRENT MEMORY:\n${summaryRow.summary}\n\nNEW MESSAGES:\n${transcript}`
            : `CURRENT MEMORY:\n(empty — first compaction)\n\nNEW MESSAGES:\n${transcript}`;

        const merged = await summarizeWithGemini(mergeInput, [], {
            systemPrompt: buildMergePrompt(summaryMaxChars),
            maxOutputTokens: 1024,
            maxLength: summaryMaxChars,
        });
        if (!merged) {
            console.warn(`[Compact] Gemini merge failed for ${maskPsid(psid)} — watermark NOT advanced, will retry next turn`);
            return;
        }

        // 6. Persist + advance the watermark to the newest compacted row
        const { error: upsertError } = await supabase
            .from('conversation_summaries')
            .upsert({
                page_id: pageId,
                psid,
                summary: merged,
                message_count: (summaryRow?.message_count || 0) + compactable.length,
                last_summarized_at: compactable[compactable.length - 1].timestamp,
            }, { onConflict: 'page_id,psid' });

        if (upsertError) {
            console.error(`[Compact] Failed to store merged memory: ${upsertError.message}`);
            return;
        }

        console.log(`[Compact] ✅ Memory updated (${merged.length} chars) for ${maskPsid(psid)} — watermark → ${compactable[compactable.length - 1].timestamp}`);
    } catch (error) {
        // Never let memory maintenance break the reply path
        console.warn('[Compact] Non-critical error:', error instanceof Error ? error.message : error);
    }
}
