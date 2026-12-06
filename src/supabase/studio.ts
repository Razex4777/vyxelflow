/**
 * Studio · Frontend service layer
 * ─────────────────────────────────────────────────────────────────────────
 * Thin wrapper around /api/utils?action=studio-* endpoints. Every call is
 * authenticated with the user's Supabase JWT.
 *
 * Razex Xelite — keep this file thin. Heavy lifting belongs server-side.
 */

import { supabase } from './core';

// ─── Types ────────────────────────────────────────────────────────────
export type StudioAssetType = 'video' | 'image' | 'audio' | 'document' | 'text' | 'link' | 'hashtag_set';
export type StudioAssetStatus = 'analyzing' | 'ready' | 'failed';
export type StudioLifecycle = 'one-time' | 'evergreen' | 'seasonal';

/**
 * Calendar slot content_types we actually publish.
 *
 * Razex Xelite — kept in lockstep with the DB constraint and the
 * monthly-planner's PlannerContentType union. reel / video / live / poll
 * / auto were aspirational; we don't ship a video render pipeline, FB
 * Graph doesn't expose feed-post polls, and 'auto' was a planning-only
 * synonym we never resolved. Adding any of these back means lifting all
 * three layers (DB check + planner validator + this list) together.
 */
export const STUDIO_CONTENT_TYPES = [
    'text', 'photo', 'carousel', 'story',
] as const;
export type StudioContentType = typeof STUDIO_CONTENT_TYPES[number];

export const STUDIO_SLOT_STATUSES = [
    'draft', 'scheduled', 'awaiting_user', 'publishing', 'published', 'failed', 'skipped',
] as const;
export type StudioSlotStatus = typeof STUDIO_SLOT_STATUSES[number];

/**
 * Per-slot publish mode — replaces the old auto_publish boolean.
 *   - auto    → fire at scheduled_at, no confirmation needed
 *   - manual  → flip to awaiting_user + notify the owner; they tap Publish now
 *   - smart   → AI gates timing (Phase 5); behaves like 'auto' in v1
 */
export const STUDIO_PUBLISH_MODES = ['auto', 'manual', 'smart'] as const;
export type StudioPublishMode = typeof STUDIO_PUBLISH_MODES[number];

export interface StudioAsset {
    id: string;
    type: StudioAssetType;
    title: string | null;
    description: string | null;
    ai_summary: string | null;
    thumbnail_url: string | null;
    content: string | null;
    link_url: string | null;
    link_preview: Record<string, unknown> | null;
    hashtags: string[] | null;
    lifecycle: StudioLifecycle | null;
    topic: string[] | null;
    tone: string[] | null;
    used_count: number;
    last_used_at: string | null;
    status: StudioAssetStatus;
    mime_type: string | null;
    file_size_bytes: number | null;
    created_at: string;
}

export interface StudioCalendarSlot {
    id: string;
    scheduled_at: string;
    scheduled_date: string;
    content_type: StudioContentType;
    status: StudioSlotStatus;
    caption: string | null;
    hashtags: string[] | null;
    asset_ids: string[] | null;
    source: string | null;
    auto_publish: boolean | null;
    publish_mode: StudioPublishMode | null;
    fb_post_id: string | null;
    published_at: string | null;
    failure_reason: string | null;
}

interface CreateUploadUrlResponse {
    assetId: string;
    uploadUrl: string;
    uploadToken: string;
    storageKey: string;
}

// ─── Activity payload (Graph v25 + studio_publish_logs) ──────────────
export type StudioReactionTotals = {
    like: number; love: number; care: number; haha: number; wow: number; sad: number; angry: number;
};

export interface StudioActivityPost {
    id: string;
    message: string | null;
    created_time: string;
    permalink_url: string | null;
    full_picture: string | null;
    status_type: string | null;
    attachments: Array<{
        type: string | null;
        media_type: string | null;
        url: string | null;
        title: string | null;
        media_image: string | null;
    }>;
    counts: {
        likes: number;
        comments: number;
        shares: number;
        total_reactions: number;
        reactions_by_type: StudioReactionTotals;
    };
    insights: {
        impressions: number | null;
        reach: number | null;
        clicks: number | null;
        engaged_users: number | null;
    };
}

export interface StudioPublishLog {
    id: string;
    slot_id: string | null;
    fb_post_id: string | null;
    outcome: 'success' | 'failure' | 'skipped';
    error_message: string | null;
    attempted_at: string;
}

export interface StudioActivityPayload {
    page: { pageId: string; pageName: string | null; pictureUrl: string | null };
    posts: StudioActivityPost[];
    publishLogs: StudioPublishLog[];
    warning: string | null;
    fetchedAt: string;
}

// ─── Monthly planner ─────────────────────────────────────────────────
export type StudioPlannerMode = 'conservative' | 'balanced' | 'aggressive';

export interface PlannedDraftSlot {
    scheduled_at: string;       // ISO timestamp
    content_type: StudioContentType;
    asset_ids: string[];
    caption: string;
    hashtags: string[];
    reason: string;
}

export interface MonthlyPlannerResult {
    planId: string;
    insertedSlots: number;
    draftSlots: PlannedDraftSlot[];
    summary: {
        assetsConsidered: number;
        eventsConsidered: number;
        recentPostsConsidered: number;
        insightsAvailable: boolean;
        daysRemaining: number;
    };
}

// ─── Studio Settings ─────────────────────────────────────────────────
export interface StudioSettings {
    page_id: string;
    user_id?: string;
    enabled_content_types: StudioContentType[];
    default_scheduling_mode: 'manual' | 'ai' | 'hybrid';
    approval_required_before_publish: boolean;
    smart_skip_enabled: boolean;
    auto_pause_on_bad_performance: boolean;
    max_posts_per_day: number;
    active_days: string[];
    posting_hours_start: string; // 'HH:MM:SS'
    posting_hours_end: string;
    min_hours_between_posts: number;
    avoid_back_to_back_same_type: boolean;
    ai_planner_mode: StudioPlannerMode;
    notify_in_app: boolean;
    notify_email: boolean;
    auto_analyze_on_upload: boolean;
    auto_extract_text_from_pdfs: boolean;
    allow_stock_fallback: boolean;
    auto_scan_fb_posts: boolean;
    storage_warning_threshold_pct: number;
    created_at?: string;
    updated_at?: string;
}

// ─── Slot CRUD body shapes ───────────────────────────────────────────
export interface SlotCreateInput {
    pageId: string;
    scheduled_at: string;          // ISO timestamp
    content_type: StudioContentType;
    status?: StudioSlotStatus;
    caption?: string | null;
    hashtags?: string[];
    asset_ids?: string[];
    auto_publish?: boolean;
    publish_mode?: StudioPublishMode;
    source?: 'manual' | 'ai_planner' | 'ai_regenerated';
}

export interface SlotUpdateInput {
    slotId: string;
    scheduled_at?: string;
    content_type?: StudioContentType;
    status?: StudioSlotStatus;
    caption?: string | null;
    hashtags?: string[];
    asset_ids?: string[];
    auto_publish?: boolean;
    publish_mode?: StudioPublishMode;
}

// ─── Helpers ──────────────────────────────────────────────────────────
async function authedRequest<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    action: string,
    init: { query?: Record<string, string>; body?: unknown } = {},
): Promise<T> {
    const { data: sessionData } = await supabase.auth.getSession();
    const jwt = sessionData.session?.access_token;
    if (!jwt) throw new Error('not authenticated');

    const url = new URL('/api/utils', window.location.origin);
    url.searchParams.set('action', action);
    if (init.query) {
        for (const [k, v] of Object.entries(init.query)) {
            if (v) url.searchParams.set(k, v);
        }
    }

    const res = await fetch(url.toString(), {
        method,
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${jwt}`,
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = (json as { error?: string }).error || `request failed (${res.status})`;
        throw new Error(msg);
    }
    return json as T;
}

// ─── Public API ───────────────────────────────────────────────────────
export const studioService = {
    async listAssets(pageId: string): Promise<StudioAsset[]> {
        const data = await authedRequest<{ assets: StudioAsset[] }>('GET', 'studio-list-assets', {
            query: { pageId },
        });
        return data.assets;
    },

    async createTextAsset(input: {
        pageId: string;
        kind: 'text' | 'link' | 'hashtag_set';
        title?: string;
        content?: string;
        linkUrl?: string;
        hashtags?: string[];
    }): Promise<StudioAsset> {
        const data = await authedRequest<{ asset: StudioAsset }>('POST', 'studio-create-text-asset', { body: input });
        return data.asset;
    },

    async deleteAsset(assetId: string): Promise<void> {
        await authedRequest<{ success: boolean }>('DELETE', 'studio-delete-asset', { body: { assetId } });
    },

    /**
     * Razex Xelite — pulls recent posts from the connected FB page,
     * downloads any image attachments into the page's bucket, and
     * inserts one studio_assets row per post (image or text). Skips
     * posts that have already been imported. Safe to re-run.
     */
    async scanFbPage(input: { pageId: string; limit?: number }): Promise<{
        summary: {
            imported: number;
            imagesImported: number;
            videosImported: number;
            textsImported: number;
            skippedDuplicates: number;
            failed: number;
            postsAnalyzed: number;
        };
        message?: string;
    }> {
        return authedRequest('POST', 'studio-scan-fb-page', { body: input });
    },

    async uploadFile(input: {
        pageId: string;
        file: File;
        type: 'video' | 'image' | 'audio' | 'document';
        onProgress?: (pct: number) => void;
    }): Promise<{ assetId: string }> {
        const signed = await authedRequest<CreateUploadUrlResponse>('POST', 'studio-create-upload-url', {
            body: {
                pageId: input.pageId,
                type: input.type,
                mimeType: input.file.type || 'application/octet-stream',
                sizeBytes: input.file.size,
                fileName: input.file.name,
            },
        });

        await uploadWithProgress(signed.uploadUrl, input.file, input.onProgress);

        await authedRequest<{ success: boolean }>('POST', 'studio-finalize-asset', {
            body: { assetId: signed.assetId },
        });

        return { assetId: signed.assetId };
    },

    // ── Calendar slot CRUD ──────────────────────────────────────
    async listSlots(pageId: string, monthStart?: string): Promise<StudioCalendarSlot[]> {
        const data = await authedRequest<{ slots: StudioCalendarSlot[] }>('GET', 'studio-list-slots', {
            query: { pageId, ...(monthStart ? { monthStart } : {}) },
        });
        return data.slots;
    },

    async createSlot(input: SlotCreateInput): Promise<StudioCalendarSlot> {
        const data = await authedRequest<{ slot: StudioCalendarSlot }>('POST', 'studio-create-slot', { body: input });
        return data.slot;
    },

    async updateSlot(input: SlotUpdateInput): Promise<StudioCalendarSlot> {
        const data = await authedRequest<{ slot: StudioCalendarSlot }>('PATCH', 'studio-update-slot', { body: input });
        return data.slot;
    },

    async deleteSlot(slotId: string): Promise<void> {
        await authedRequest<{ success: boolean }>('DELETE', 'studio-delete-slot', { body: { slotId } });
    },

    async publishNow(slotId: string): Promise<{
        ok: boolean;
        status: 'published' | 'awaiting_user' | 'failed' | 'skipped';
        slotId: string;
        fbPostId?: string;
        error?: string;
    }> {
        return authedRequest('POST', 'studio-publish-now', { body: { slotId } });
    },

    async bulkSaveSlots(input: {
        pageId: string;
        slots: SlotCreateInput[];
        replaceMonthStart?: string;
    }): Promise<{ inserted: number; slots: StudioCalendarSlot[] }> {
        return authedRequest('POST', 'studio-bulk-save-slots', { body: input });
    },

    // ── Live activity (real FB engagement) ──────────────────────
    async getActivity(pageId: string, limit = 15): Promise<StudioActivityPayload> {
        return authedRequest<StudioActivityPayload>('GET', 'studio-activity', {
            query: { pageId, limit: String(limit) },
        });
    },

    // ── AI Monthly Planner ──────────────────────────────────────
    async generateMonthlyPlan(input: {
        pageId: string;
        monthStart: string; // YYYY-MM-01
        plannerMode?: StudioPlannerMode;
    }): Promise<MonthlyPlannerResult> {
        return authedRequest<MonthlyPlannerResult>('POST', 'studio-generate-monthly-plan', { body: input });
    },

    // ── Studio settings ─────────────────────────────────────────
    async getSettings(pageId: string): Promise<{ settings: StudioSettings; isDefault: boolean }> {
        return authedRequest<{ settings: StudioSettings; isDefault: boolean }>('GET', 'studio-get-settings', {
            query: { pageId },
        });
    },

    async updateSettings(input: Partial<StudioSettings> & { pageId: string }): Promise<{ settings: StudioSettings }> {
        return authedRequest<{ settings: StudioSettings }>('PATCH', 'studio-update-settings', { body: input });
    },
};

// ─── Upload-progress helper ───────────────────────────────────────────
function uploadWithProgress(url: string, file: File, onProgress?: (pct: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', url, true);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

        if (onProgress && xhr.upload) {
            xhr.upload.onprogress = (e) => {
                if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
            };
        }

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) resolve();
            else reject(new Error(`upload failed (${xhr.status})`));
        };
        xhr.onerror = () => reject(new Error('upload network error'));
        xhr.onabort = () => reject(new Error('upload aborted'));
        xhr.send(file);
    });
}

// ─── Misc helpers used by the UI ──────────────────────────────────────
export function detectAssetType(file: File): 'video' | 'image' | 'audio' | 'document' {
    const mime = file.type;
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('audio/')) return 'audio';
    return 'document';
}

export function formatBytes(bytes: number | null | undefined): string {
    // Razex Xelite — falsy check used to swallow the legitimate 0-byte case
    // (assets that are still uploading or genuinely empty placeholders) and
    // print "—". Only treat null/undefined as missing.
    if (bytes == null) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
