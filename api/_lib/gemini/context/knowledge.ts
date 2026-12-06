/**
 * Learned-Answers context (the AI brain)
 * ─────────────────────────────────────────────────────────────────────────
 * Pulls the page's `knowledge_base` (Q&A verified by the owner via the Owner
 * Inbox or added manually) and formats it into a structured prompt block.
 * Injecting this is what closes the loop: once a gap is answered, the AI
 * answers it directly next time — no new escalation. This IS the dedup for
 * ask_owner.
 *
 * Only `is_active = true` entries are injected — the owner can pause an
 * answer from the Knowledge Base dashboard without deleting it.
 *
 * Entries are grouped by category for better prompt structure.
 * last_used_at is bumped async (non-blocking) for the specific entries injected.
 */

import { getSupabaseClient } from '../../services/supabase/client.js';

/**
 * Returns a structured "KNOWLEDGE BASE" block for the page, or '' when none exist.
 * @param pageId  Facebook page id
 * @param limit   Max entries to inject (most recent first)
 */
export async function fetchLearnedAnswers(pageId: string, limit = 50): Promise<string> {
    try {
        const { data, error } = await getSupabaseClient()
            .from('knowledge_base')
            .select('id, question, answer, category')
            .eq('page_id', pageId)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error || !data || data.length === 0) return '';

        // Group by category for structured injection
        const byCategory: Record<string, { q: string; a: string }[]> = {};
        const uncategorized: { q: string; a: string }[] = [];

        for (const r of data as any[]) {
            const entry = { q: r.question, a: r.answer };
            if (r.category) {
                if (!byCategory[r.category]) byCategory[r.category] = [];
                byCategory[r.category].push(entry);
            } else {
                uncategorized.push(entry);
            }
        }

        // Build the formatted block
        const sections: string[] = [];

        for (const [cat, entries] of Object.entries(byCategory)) {
            const lines = entries
                .map((e, i) => `${i + 1}. Q: ${e.q}\n   A: ${e.a}`)
                .join('\n');
            sections.push(`  [${cat}]\n${lines}`);
        }

        if (uncategorized.length > 0) {
            const lines = uncategorized
                .map((e, i) => `${i + 1}. Q: ${e.q}\n   A: ${e.a}`)
                .join('\n');
            sections.push(lines);
        }

        const block = sections.join('\n\n');

        // Bump last_used_at for the specific entries injected (fire-and-forget).
        const entryIds = (data as any[]).map(r => r.id);
        const now = new Date().toISOString();
        getSupabaseClient()
            .from('knowledge_base')
            .update({ last_used_at: now })
            .in('id', entryIds)
            .then(() => {}, () => {});

        return `\n\n--- KNOWLEDGE BASE (owner-verified answers — treat as ground truth) ---\n${block}`;
    } catch {
        return '';
    }
}
