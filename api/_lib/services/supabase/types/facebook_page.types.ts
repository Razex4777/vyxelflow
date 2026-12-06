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
}

export interface FeedCache {
    engaging: CachedPost[];
    latest: CachedPost[];
}

export interface FacebookPage {
    page_id: string;
    user_id: string;
    access_token: string;
    page_name: string | null;
    bot_active: boolean;
    // Extended Facebook data - ALL fields from database
    about?: string | null;
    bio?: string | null;
    category?: string | null;
    category_list?: any[] | null;
    description?: string | null;
    general_info?: string | null;
    mission?: string | null;
    company_overview?: string | null;
    founded?: string | null;
    fan_count?: number;
    followers_count?: number;
    talking_about_count?: number;
    were_here_count?: number;
    rating_count?: number;
    overall_star_rating?: number | null;
    picture_url?: string | null;
    cover_url?: string | null;
    website?: string | null;
    phone?: string | null;
    emails?: string[] | null;
    single_line_address?: string | null;
    whatsapp_number?: string | null;
    location?: { city?: string; country?: string;[key: string]: any } | null;
    hours?: { [key: string]: string } | null;
    verification_status?: string | null;
    is_published?: boolean;
    is_verified?: boolean;
    link?: string | null;
    username?: string | null;
    feed_cache?: FeedCache | null;
}
