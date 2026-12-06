/**
 * Comment Bridge — Page Posts Fetcher
 *
 * Pulls the operator's most recent posts directly from Graph API so the
 * post-picker UI shows what they actually have on Facebook (not a stale
 * cache). Uses the operator's own page access token, so all calls are
 * scoped to one page.
 *
 * Razex Xelite — kept lean: one function, JSON-strict shape.
 */

const GRAPH_API_VERSION = 'v25.0';

/** Normalized representation of a post for the picker UI. */
export interface PickablePost {
    /** Full prefixed id from Graph (e.g. `pageId_postId`). */
    id: string;
    /** Short id (after the underscore) — what the matcher uses internally. */
    shortId: string;
    /** First line of the post message (or the message_summary if available). */
    message: string;
    /** Date the post was created (ISO). */
    createdAt: string;
    /** Permalink for the operator to open the post in a new tab. */
    permalink: string;
    /** Thumbnail URL when available (Graph's `full_picture`). */
    thumbnail: string | null;
    /** Engagement counts to help the operator scan the list. */
    likes: number;
    comments: number;
}

interface GraphPost {
    id: string;
    message?: string;
    created_time?: string;
    permalink_url?: string;
    full_picture?: string;
    likes?: { summary?: { total_count?: number } };
    comments?: { summary?: { total_count?: number } };
}

/**
 * Pull the page's recent posts from Graph and shape them for the UI.
 *
 * @param pageId      page Graph ID
 * @param accessToken page access token (must include pages_read_engagement)
 * @param limit       max posts to return (default 25, hard-capped at 100)
 */
export async function getRecentPagePosts(
    pageId: string,
    accessToken: string,
    limit: number = 25,
): Promise<PickablePost[]> {
    if (!pageId || !accessToken) return [];

    const fields = [
        'id',
        'message',
        'created_time',
        'permalink_url',
        'full_picture',
        'likes.summary(true).limit(0)',
        'comments.summary(true).limit(0)',
    ].join(',');

    const url =
        `https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(pageId)}/posts` +
        `?fields=${encodeURIComponent(fields)}` +
        `&limit=${Math.min(Math.max(1, limit), 100)}` +
        `&access_token=${encodeURIComponent(accessToken)}`;

    try {
        const res = await fetch(url);
        if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            console.warn('[CommentBridge] getRecentPagePosts failed:', errBody?.error?.message || res.statusText);
            return [];
        }
        const json = (await res.json()) as { data?: GraphPost[] };
        const list = json.data || [];

        return list.map((p) => {
            const idx = p.id.lastIndexOf('_');
            const shortId = idx === -1 ? p.id : p.id.slice(idx + 1);
            const msg = (p.message || '').split('\n')[0]?.trim() || '(no caption)';
            return {
                id: p.id,
                shortId,
                message: msg.length > 120 ? msg.slice(0, 120) + '…' : msg,
                createdAt: p.created_time || '',
                permalink: p.permalink_url || `https://www.facebook.com/${p.id}`,
                thumbnail: p.full_picture || null,
                likes: p.likes?.summary?.total_count || 0,
                comments: p.comments?.summary?.total_count || 0,
            };
        });
    } catch (err) {
        console.warn('[CommentBridge] getRecentPagePosts exception:', err);
        return [];
    }
}
