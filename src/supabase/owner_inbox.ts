/**
 * Owner Inbox · data service
 * ─────────────────────────────────────────────────────────────────────────
 * Reads the `knowledge_gaps` queue (RLS-scoped to the page owner) and resolves
 * a ticket by calling the `/api/messenger/answer-gap` endpoint (which delivers
 * to the customer, un-mutes the AI, and learns the Q&A).
 *
 * Razex Xelite — thin: queries via the browser client, mutations via the API.
 */

import { supabase } from './core/client';
import type { KnowledgeGap } from './types';

export type GapFilter = 'pending' | 'resolved' | 'all';

export interface AnswerGapResult {
    success: boolean;
    error?: string;
    learned?: boolean;
}

export const ownerInboxService = {
    /** Fetch tickets for a page, newest first, filtered by lifecycle bucket. */
    async getGaps(pageId: string, filter: GapFilter = 'pending'): Promise<KnowledgeGap[]> {
        let query = supabase
            .from('knowledge_gaps')
            .select('*')
            .eq('page_id', pageId)
            .order('asked_at', { ascending: false })
            .limit(200);

        if (filter === 'pending') {
            query = query.eq('status', 'pending');
        } else if (filter === 'resolved') {
            query = query.in('status', ['answered', 'learned', 'auto_resumed']);
        }

        const { data, error } = await query;
        if (error) throw error;
        return (data || []) as KnowledgeGap[];
    },

    /** Count of still-pending tickets — drives the sidebar unread badge. */
    async getPendingCount(pageId: string): Promise<number> {
        const { count, error } = await supabase
            .from('knowledge_gaps')
            .select('id', { count: 'exact', head: true })
            .eq('page_id', pageId)
            .eq('status', 'pending');
        if (error) return 0;
        return count ?? 0;
    },

    /** Deliver the owner's answer → customer + un-mute AI + (optionally) learn it. */
    async answerGap(gapId: string, answer: string, saveToBrain = true, category?: string | null, tags?: string[] | null): Promise<AnswerGapResult> {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return { success: false, error: 'Not authenticated' };

        try {
            const reqBody: Record<string, unknown> = { gapId, answer, saveToBrain };
            if (category !== undefined) reqBody.category = category;
            if (tags !== undefined) reqBody.tags = tags;
            const res = await fetch('/api/messenger/answer-gap', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify(reqBody),
            });

            if (!res.ok) {
                let msg = `HTTP ${res.status}`;
                try {
                    const body = await res.json();
                    msg = body.error || msg;
                } catch { /* non-JSON */ }
                return { success: false, error: msg };
            }

            const body = await res.json().catch(() => ({}));
            return { success: true, learned: body.learned };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : 'Network error' };
        }
    },

    /**
     * Delete every resolved (already-answered) question for a page.
     * Direct Supabase delete — RLS ("Users can delete own page gaps") is the
     * security boundary, so no serverless round-trip is needed. Only terminal
     * (answered) rows are touched; pending gaps are never cleared here.
     */
    async clearResolved(pageId: string): Promise<{ success: boolean; deleted?: number; error?: string }> {
        const { data, error } = await supabase
            .from('knowledge_gaps')
            .delete()
            .eq('page_id', pageId)
            .in('status', ['answered', 'learned', 'auto_resumed'])
            .select('id');
        if (error) return { success: false, error: error.message };
        return { success: true, deleted: (data || []).length };
    },

    /**
     * Delete a single question. Direct Supabase delete under owner RLS.
     * `guardAutoLearnOnly` mirrors the old server rule: a customer question
     * with someone waiting must be answered, not deleted. Resolved questions
     * (already answered) can always be removed regardless of source.
     */
    async deleteGap(gapId: string, guardAutoLearnOnly = false): Promise<AnswerGapResult> {
        if (guardAutoLearnOnly) {
            const { data: gap, error: readErr } = await supabase
                .from('knowledge_gaps')
                .select('source, status')
                .eq('id', gapId)
                .maybeSingle();
            if (readErr) return { success: false, error: readErr.message };
            const row = gap as { source?: string; status?: string } | null;
            const stillPending = row?.status === 'pending';
            if (stillPending && row?.source !== 'auto_learn') {
                return { success: false, error: 'Customer questions must be answered, not deleted.' };
            }
        }
        const { error } = await supabase.from('knowledge_gaps').delete().eq('id', gapId);
        if (error) return { success: false, error: error.message };
        return { success: true };
    },
};
