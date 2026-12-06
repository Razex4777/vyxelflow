/**
 * Shared location interface for Facebook page location data
 */
export interface FacebookPageLocation {
    city?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
    state?: string;
    street?: string;
    zip?: string;
}

export interface MediaItem {
    url: string;
    type: 'image' | 'video';
}

export interface CachedPost {
    id: string;
    type: 'post' | 'reel' | 'video' | 'photo' | 'link' | 'status';
    message: string | null;
    message_summary: string | null;
    media_type: 'none' | 'image' | 'video' | 'link' | 'carousel';
    media_urls: MediaItem[];  // Array of all media items
    permalink: string;
    likes: number;
    comments: number;
    shares: number;
    engagement_score: number;
    hashtags: string[];
    top_comments: string[];
    is_pinned: boolean;
    created_at: string;
    visual_summary?: string | null;  // Formatted multi-line summary
    processed_for_vision?: boolean;
    // Per-post Graph API v25.0 insights (Tier 1 enrichment)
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

/**
 * Page-level insights cached from Graph API.
 * Populated by the edge-sync-fb-pages worker on each sync tick.
 */
export interface PageInsights {
    page_impressions: number;
    page_engaged_users: number;
    page_post_engagements: number;
    page_fan_adds: number;
    page_content_activity: number;
    fetched_at: string;
}

export interface FacebookPage {
    page_id: string;  // Primary key
    page_name: string | null;
    access_token: string;
    user_id: string | null;
    created_at: string;
    updated_at: string;

    // Basic Information
    about: string | null;
    bio: string | null;
    category: string | null;
    category_list: { id: string; name: string }[] | null;
    description: string | null;
    general_info: string | null;
    mission: string | null;
    company_overview: string | null;
    founded: string | null;

    // Engagement Metrics (nullable - may be unavailable due to permissions)
    fan_count?: number | null;
    followers_count?: number | null;
    talking_about_count?: number | null;
    were_here_count?: number | null;
    rating_count?: number | null;
    overall_star_rating?: number | null;

    // Visual Assets
    picture_url: string | null;
    cover_url: string | null;

    // Contact Information
    website: string | null;
    phone: string | null;
    emails: string[] | null;
    single_line_address: string | null;
    whatsapp_number: string | null;

    // Location Details
    location: FacebookPageLocation | null;

    // Business Hours
    hours: Record<string, string> | null;

    // Verification & Status
    verification_status: string | null;
    is_published: boolean;
    is_verified: boolean;

    // Social Links
    link: string | null;
    username: string | null;
    bot_active: boolean;
    feed_cache: FeedCache | null;
    feed_cache_synced_at: string | null;
    page_insights: PageInsights | null;
}

export interface FacebookPageInsert {
    page_id: string;
    page_name?: string | null;
    access_token: string;
    user_id?: string | null;

    // Extended fields (all optional on insert)
    about?: string | null;
    bio?: string | null;
    category?: string | null;
    category_list?: { id: string; name: string }[] | null;
    description?: string | null;
    fan_count?: number | null;
    followers_count?: number | null;
    talking_about_count?: number | null;
    were_here_count?: number | null;
    rating_count?: number | null;
    overall_star_rating?: number | null;
    picture_url?: string | null;
    cover_url?: string | null;
    website?: string | null;
    phone?: string | null;
    emails?: string[] | null;
    location?: FacebookPageLocation | null;
    hours?: Record<string, string> | null;
    is_verified?: boolean;
    link?: string | null;
    username?: string | null;
}

export interface FacebookPageUpdate {
    page_name?: string | null;
    access_token?: string;
    updated_at?: string;
    user_id?: string | null;
    bot_active?: boolean;

    // Extended fields
    about?: string | null;
    bio?: string | null;
    category?: string | null;
    category_list?: { id: string; name: string }[] | null;
    description?: string | null;
    fan_count?: number | null;
    followers_count?: number | null;
    talking_about_count?: number | null;
    were_here_count?: number | null;
    rating_count?: number | null;
    overall_star_rating?: number | null;
    picture_url?: string | null;
    cover_url?: string | null;
    website?: string | null;
    phone?: string | null;
    emails?: string[] | null;
    location?: FacebookPageLocation | null;
    hours?: Record<string, string> | null;
    is_verified?: boolean;
    link?: string | null;
    username?: string | null;
    feed_cache?: FeedCache | null;
    feed_cache_synced_at?: string | null;
    page_insights?: PageInsights | null;
    verification_status?: string | null;
    single_line_address?: string | null;
    whatsapp_number?: string | null;
}
