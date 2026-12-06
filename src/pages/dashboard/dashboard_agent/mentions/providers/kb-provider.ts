/**
 * Mention provider · Knowledge Base
 * Lists the page's KB entries (active + inactive) and injects the full Q&A
 * as authoritative context when mentioned.
 */

import { knowledgeBaseService } from '@/supabase/knowledge_base';
import type { KnowledgeBaseEntry } from '@/supabase/types';
import type { MentionItem, MentionProvider, MentionSourceContext } from '../types';

const MAX_ITEMS = 100;

/** Raw rows kept from the last list call so buildContext avoids a re-fetch. */
const rowCache = new Map<string, KnowledgeBaseEntry>();

function truncate(text: string, max: number): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + '…';
}

export const kbMentionProvider: MentionProvider = {
    kind: 'kb',

    async fetchItems(ctx: MentionSourceContext): Promise<MentionItem[]> {
        if (!ctx.pageId) return [];
        const entries = await knowledgeBaseService.list(ctx.pageId, 'all');
        rowCache.clear();
        return entries.slice(0, MAX_ITEMS).map((entry) => {
            rowCache.set(entry.id, entry);
            return {
                kind: 'kb' as const,
                id: entry.id,
                title: truncate(entry.question, 80),
                subtitle: truncate(entry.answer, 90),
                meta: entry.category || 'General',
                keywords: (entry.tags || []).join(' '),
            };
        });
    },

    async buildContext(item: MentionItem, ctx: MentionSourceContext): Promise<string> {
        let entry = rowCache.get(item.id);
        if (!entry && ctx.pageId) {
            const entries = await knowledgeBaseService.list(ctx.pageId, 'all');
            entry = entries.find((e) => e.id === item.id);
        }
        if (!entry) return `Knowledge Base entry "${item.title}" (no longer available).`;

        const lines = [
            `Question: ${entry.question}`,
            `Answer: ${truncate(entry.answer, 2000)}`,
            `Category: ${entry.category || 'General'}`,
        ];
        if (entry.tags?.length) lines.push(`Tags: ${entry.tags.join(', ')}`);
        lines.push(`Status: ${entry.is_active ? 'active (injected into the live AI)' : 'inactive'}`);
        if (entry.hit_count) lines.push(`Used by the AI ${entry.hit_count} time(s)`);
        return lines.join('\n');
    },
};
