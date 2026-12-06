/**
 * Facebook Feed Context Builder
 * Formats cached posts/reels from Supabase into AI-friendly context
 */

// ============================================
// TYPES
// ============================================

export interface CachedPost {
    id: string;
    type: 'post' | 'reel' | 'video' | 'photo' | 'link' | 'status';
    message: string | null;
    message_summary: string | null;
    media_type: 'none' | 'image' | 'video' | 'link' | 'carousel';
    media_url: string | null;
    permalink: string;
    likes: number;
    comments: number;
    shares: number;
    engagement_score: number;
    hashtags: string[];
    top_comments: string[];
    is_pinned: boolean;
    created_at: string;
    visual_summary?: string | null;
    processed_for_vision?: boolean;
    // Per-post insights (v25.0 Graph API)
    reach?: number | null;
    impressions?: number | null;
    clicks?: number | null;
    engaged_users?: number | null;
    video_views?: number | null;
}

export interface FeedCache {
    engaging: CachedPost[];
    latest: CachedPost[];
}

export interface FeedContext {
    engaging: CachedPost[];
    latest: CachedPost[];
    topHashtags: string[];
    hasReels: boolean;
    hasVideos: boolean;
    pinnedPost: CachedPost | null;
}

// ============================================
// HELPERS
// ============================================

/**
 * Get relative time in English
 */
function getRelativeTimeEnglish(dateStr: string): string {
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-US');
}

/**
 * Get emoji for post type
 */
function getPostTypeEmoji(type: CachedPost['type']): string {
    switch (type) {
        case 'reel': return '🎬';
        case 'video': return '📹';
        case 'photo': return '📷';
        case 'link': return '🔗';
        default: return '📝';
    }
}

/**
 * Get English label for post type
 */
function getPostTypeLabel(type: CachedPost['type']): string {
    switch (type) {
        case 'reel': return 'Reel';
        case 'video': return 'Video';
        case 'photo': return 'Photo';
        case 'link': return 'Link';
        default: return 'Post';
    }
}

/**
 * Extract top hashtags from all posts
 */
function extractTopHashtags(posts: CachedPost[], limit: number = 5): string[] {
    const hashtagCounts: Record<string, number> = {};
    for (const post of posts) {
        for (const tag of post.hashtags) {
            hashtagCounts[tag] = (hashtagCounts[tag] || 0) + 1;
        }
    }
    return Object.entries(hashtagCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([tag]) => tag);
}

// ============================================
// CONTEXT BUILDER
// ============================================

/**
 * Build feed context from cached data
 */
export function buildFeedContext(feedCache: FeedCache | null): FeedContext | null {
    if (!feedCache) return null;

    const engaging = feedCache.engaging || [];
    const latest = feedCache.latest || [];
    const allPosts = [...engaging, ...latest];

    if (allPosts.length === 0) return null;

    return {
        engaging,
        latest,
        topHashtags: extractTopHashtags(allPosts),
        hasReels: allPosts.some(p => p.type === 'reel'),
        hasVideos: allPosts.some(p => p.type === 'video'),
        pinnedPost: allPosts.find(p => p.is_pinned) || null
    };
}

/**
 * Formats a single post for the prompt (English headers, content remains as-is)
 */
function formatPost(post: CachedPost): string {
    const emoji = getPostTypeEmoji(post.type);
    const label = getPostTypeLabel(post.type);
    const time = getRelativeTimeEnglish(post.created_at);
    const engagement = post.engagement_score > 0 ? `🔥 ${post.engagement_score}` : '';

    let text = `${emoji} [${label}] ${time} ${engagement}\n`;
    if (post.message_summary) text += `"${post.message_summary}"\n`;

    if (post.visual_summary) {
        text += `👁️ Visual: ${post.visual_summary}\n`;
    }

    // Per-post insight metrics (when available)
    const insightParts: string[] = [];
    if (post.reach) insightParts.push(`Reach: ${post.reach.toLocaleString()}`);
    if (post.impressions) insightParts.push(`Views: ${post.impressions.toLocaleString()}`);
    if (post.clicks) insightParts.push(`Clicks: ${post.clicks.toLocaleString()}`);
    if (post.engaged_users) insightParts.push(`Engaged: ${post.engaged_users.toLocaleString()}`);
    if (post.video_views) insightParts.push(`Video Views: ${post.video_views.toLocaleString()}`);
    if (insightParts.length > 0) {
        text += `📊 Insights: ${insightParts.join(' | ')}\n`;
    }

    if (post.top_comments && post.top_comments.length > 0) {
        text += `💬 Customer Feedback:\n`;
        post.top_comments.forEach(comment => {
            text += `   - "${comment}"\n`;
        });
    }

    if (post.media_url) {
        text += `⚠️ MEDIA URL: ${post.media_url}\n`;
    }

    text += `📄 Post Link (reference only, do NOT use for media): ${post.permalink}`;
    return text;
}

/**
 * Format feed context for AI prompt (English Structure)
 */
export function formatFeedContextForPrompt(context: FeedContext | null): string {
    if (!context) return '';

    const sections: string[] = [
        '==================================================',
        '📰 FACEBOOK PAGE CONTENT (Posts & Reels)',
        '=================================================='
    ];

    // 1. Most Engaging Posts
    if (context.engaging.length > 0) {
        sections.push('\n🔝 TOP PERFORMING CONTENT:');
        context.engaging.slice(0, 3).forEach(post => {
            sections.push('\n' + formatPost(post));
            sections.push('---');
        });
    }

    // 2. Latest Posts
    if (context.latest.length > 0) {
        sections.push('\n🆕 LATEST UPDATES:');
        context.latest.slice(0, 3).forEach(post => {
            sections.push('\n' + formatPost(post));
            sections.push('---');
        });
    }

    // 3. Topics
    if (context.topHashtags.length > 0) {
        sections.push(`\n🏷️ TOP TOPICS: ${context.topHashtags.join(' ')}`);
    }

    // AI Instructions (In English for model clarity)
    sections.push('\n💡 CONTENT INSTRUCTIONS:');
    sections.push('- Use "Customer Feedback" to understand common issues or requests.');
    sections.push('- If the user asks for "what\'s new", refer to LATEST UPDATES.');
    sections.push('- Provide links (🔗) when mentioning specific products or posts.');
    if (context.hasReels) sections.push('- The page has Reels! Mention them if visual guides are needed.');
    if (context.hasVideos) sections.push('- The page has Long-form Videos for deeper explanations.');

    return sections.join('\n');
}

/**
 * Check if feed context exists
 */
export function hasFeedContext(feedCache: FeedCache | null): boolean {
    return !!(feedCache?.engaging?.length || feedCache?.latest?.length);
}
