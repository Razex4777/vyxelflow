/**
 * Mention provider · Facebook Post
 * Reads the synced `feed_cache` on the selected page (no network call) and
 * injects the post's content + per-post insight metrics when mentioned.
 */

import type { CachedPost } from '@/supabase/types/facebook_page.types';
import type { MentionItem, MentionProvider, MentionSourceContext } from '../types';

const MAX_ITEMS = 60;

const postCache = new Map<string, CachedPost>();

function truncate(text: string, max: number): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + '…';
}

function formatCount(n: number | null | undefined): string {
    if (!n) return '0';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
}

/** Dedup engaging + latest into one list, engaging (top performers) first. */
function collectPosts(ctx: MentionSourceContext): CachedPost[] {
    const feed = (ctx.page as { feed_cache?: { engaging?: CachedPost[]; latest?: CachedPost[] } } | null)?.feed_cache;
    if (!feed) return [];
    const seen = new Set<string>();
    const deduped: CachedPost[] = [];
    for (const post of [...(feed.engaging || []), ...(feed.latest || [])]) {
        if (!seen.has(post.id)) {
            seen.add(post.id);
            deduped.push(post);
        }
    }
    return deduped;
}

export const postMentionProvider: MentionProvider = {
    kind: 'post',

    async fetchItems(ctx: MentionSourceContext): Promise<MentionItem[]> {
        const posts = collectPosts(ctx);
        postCache.clear();
        return posts.slice(0, MAX_ITEMS).map((post) => {
            postCache.set(post.id, post);
            const label = post.message_summary || post.message || `${post.type} post`;
            return {
                kind: 'post' as const,
                id: post.id,
                title: truncate(label, 80),
                subtitle: `❤ ${formatCount(post.likes)} · 💬 ${formatCount(post.comments)} · ↗ ${formatCount(post.shares)}`,
                meta: post.type,
                keywords: (post.hashtags || []).join(' '),
            };
        });
    },

    async buildContext(item: MentionItem, ctx: MentionSourceContext): Promise<string> {
        const post = postCache.get(item.id) ?? collectPosts(ctx).find((p) => p.id === item.id);
        if (!post) return `Facebook post "${item.title}" (no longer in the synced feed cache).`;

        const metrics = [
            `Likes: ${formatCount(post.likes)}`,
            `Comments: ${formatCount(post.comments)}`,
            `Shares: ${formatCount(post.shares)}`,
            post.reach != null ? `Reach: ${formatCount(post.reach)}` : '',
            post.impressions != null ? `Impressions: ${formatCount(post.impressions)}` : '',
            post.clicks != null ? `Clicks: ${formatCount(post.clicks)}` : '',
            post.video_views != null ? `Video views: ${formatCount(post.video_views)}` : '',
            `Engagement score: ${post.engagement_score}`,
        ].filter(Boolean);

        const lines = [
            `Post type: ${post.type}${post.is_pinned ? ' (pinned)' : ''} | Published: ${post.created_at}`,
            post.message ? `Content: ${truncate(post.message, 1200)}` : 'Content: (no text)',
            post.hashtags?.length ? `Hashtags: ${post.hashtags.join(' ')}` : '',
            `Metrics: ${metrics.join(' | ')}`,
            post.top_comments?.length
                ? `Top comments:\n${post.top_comments.slice(0, 5).map((c) => `- ${truncate(c, 200)}`).join('\n')}`
                : '',
            post.visual_summary ? `Visual summary: ${truncate(post.visual_summary, 500)}` : '',
            `Permalink: ${post.permalink}`,
        ].filter(Boolean);
        return lines.join('\n');
    },
};
