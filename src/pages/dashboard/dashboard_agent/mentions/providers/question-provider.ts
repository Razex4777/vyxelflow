/**
 * Mention provider · Owner Inbox Question
 * Lists the `knowledge_gaps` queue (questions the AI escalated to the owner
 * via ask_owner) and injects the full gap ticket when mentioned.
 */

import { ownerInboxService } from '@/supabase/owner_inbox';
import type { KnowledgeGap } from '@/supabase/types';
import type { MentionItem, MentionProvider, MentionSourceContext } from '../types';

const MAX_ITEMS = 60;

const gapCache = new Map<string, KnowledgeGap>();

function truncate(text: string, max: number): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + '…';
}

export const questionMentionProvider: MentionProvider = {
    kind: 'question',

    async fetchItems(ctx: MentionSourceContext): Promise<MentionItem[]> {
        if (!ctx.pageId) return [];
        const gaps = await ownerInboxService.getGaps(ctx.pageId, 'all');
        gapCache.clear();
        // Pending questions first — those are the ones needing the owner's attention.
        const sorted = [...gaps].sort((a, b) => {
            const aPending = a.status === 'pending' ? 0 : 1;
            const bPending = b.status === 'pending' ? 0 : 1;
            return aPending - bPending;
        });
        return sorted.slice(0, MAX_ITEMS).map((gap) => {
            gapCache.set(gap.id, gap);
            return {
                kind: 'question' as const,
                id: gap.id,
                title: truncate(gap.question, 80),
                subtitle: `${gap.customer_name || 'Unknown customer'}${gap.ai_gap ? ` — ${truncate(gap.ai_gap, 60)}` : ''}`,
                meta: gap.status,
                avatarUrl: gap.customer_avatar_url,
                keywords: gap.suggested_category || '',
            };
        });
    },

    async buildContext(item: MentionItem, ctx: MentionSourceContext): Promise<string> {
        let gap = gapCache.get(item.id);
        if (!gap && ctx.pageId) {
            const gaps = await ownerInboxService.getGaps(ctx.pageId, 'all');
            gap = gaps.find((g) => g.id === item.id);
        }
        if (!gap) return `Owner-inbox question "${item.title}" (no longer available).`;

        const lines = [
            `Customer question (escalated to owner): ${gap.question}`,
            `Status: ${gap.status} | Source: ${gap.source}`,
            `Customer: ${gap.customer_name || 'Unknown'} (PSID: ${gap.customer_psid})`,
            gap.ai_gap ? `What the AI said it was missing: ${truncate(gap.ai_gap, 400)}` : '',
            gap.suggested_category ? `Suggested category: ${gap.suggested_category}` : '',
            gap.suggested_tags?.length ? `Suggested tags: ${gap.suggested_tags.join(', ')}` : '',
            gap.suggested_answers?.length
                ? `AI-drafted answers:\n${gap.suggested_answers.slice(0, 4).map((a) => `- ${truncate(a, 250)}`).join('\n')}`
                : '',
            gap.post_caption ? `Came from post: ${truncate(gap.post_caption, 200)}` : '',
        ].filter(Boolean);
        return lines.join('\n');
    },
};
