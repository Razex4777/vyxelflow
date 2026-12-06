/**
 * Studio · Monthly Planner — shared types.
 * Razex Xelite — keep contracts minimal, narrow, and exhaustive.
 */

export type PlannerMode = 'conservative' | 'balanced' | 'aggressive';

/**
 * Supported publish surfaces — kept tight on purpose.
 *
 * `reel` / `video` / `story-video` need a render pipeline we don't have.
 * `live` needs streaming infra. `poll` isn't exposed on Graph for feed
 * posts (only for live videos). `auto` was a planning-only synonym we
 * never resolved. All five are gone so the planner never schedules
 * something the publisher can't ship.
 */
export type PlannerContentType =
    | 'text'
    | 'photo'
    | 'carousel'
    | 'story';

export interface PlannerAsset {
    id: string;
    type: string;
    title: string | null;
    description: string | null;
    ai_summary: string | null;
    lifecycle: string | null;
    topic: string[] | null;
    tone: string[] | null;
    used_count: number;
    last_used_at: string | null;
}

export interface PlannerSettings {
    max_posts_per_day: number;
    active_days: string[]; // ['mon', 'tue', ...]
    posting_hours_start: string; // 'HH:MM:SS' from postgres TIME
    posting_hours_end: string;
    min_hours_between_posts: number;
    avoid_back_to_back_same_type: boolean;
    enabled_content_types: string[];
    ai_planner_mode: PlannerMode;
}

export interface PlannerNiche {
    niche: string | null;
    primary_topics: string[];
    forbidden_topics: string[];
    preferred_tone: string | null;
    language: string | null;
    posting_frequency: string | null;
    goals: string[];
    notes: string | null;
}

export interface PlannerBrandKit {
    primary_color: string | null;
    secondary_color: string | null;
    accent_color: string | null;
    brand_voice: string | null;
    do_phrases: string[];
    dont_phrases: string[];
}

export interface PlannerEvent {
    title: string;
    description: string | null;
    event_date: string; // YYYY-MM-DD
    event_type: string | null;
    importance: string | null;
}

export interface PlannerInsightsCache {
    reach_28d: number | null;
    followers_total: number | null;
    followers_delta_28d: number | null;
    best_hours: number[];
    engagement_rate: number | null;
    audience_demographics: Record<string, unknown>;
}

export interface PlannerRecentPostStat {
    post_id: string;
    created_time: string;
    content_summary: string | null;
    likes: number;
    comments: number;
    shares: number;
    impressions: number | null;
    reach: number | null;
    engaged_users: number | null;
}

export interface PlannerContext {
    pageId: string;
    pageName: string | null;
    monthStart: Date; // first day of target month at 00:00 UTC
    plannerMode: PlannerMode;
    niche: PlannerNiche;
    brandKit: PlannerBrandKit;
    settings: PlannerSettings;
    events: PlannerEvent[];
    assets: PlannerAsset[];
    insights: PlannerInsightsCache | null;
    recentPosts: PlannerRecentPostStat[];
    accessToken: string;
}

export interface PlannerSlot {
    scheduled_at: string; // ISO timestamp
    content_type: PlannerContentType;
    asset_ids: string[];
    caption: string;
    hashtags: string[];
    reason: string;
}

export interface MonthlyPlannerInput {
    pageId: string;
    userId: string;
    monthStart: Date;
    plannerMode?: PlannerMode;
}

export interface MonthlyPlannerResult {
    planId: string;
    slots: PlannerSlot[];
    totalSlots: number;
    rawResponse: unknown;
    summary: {
        assetsConsidered: number;
        eventsConsidered: number;
        recentPostsConsidered: number;
        insightsAvailable: boolean;
        daysRemaining: number;
    };
}
