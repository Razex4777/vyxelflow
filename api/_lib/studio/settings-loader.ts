/**
 * Studio · Shared settings loader
 * ─────────────────────────────────────────────────────────────────────────
 * Single read-side helper for `studio_settings` so every backend that
 * needs to honor a flag (analyzer, publish, planner, notifications) hits
 * the same defaults when the row hasn't been materialized yet.
 *
 * Razex Xelite — keep DEFAULTS in lockstep with settings-handlers.ts.
 * If the schema ever drifts, update both at once.
 */

import { createClient } from '@supabase/supabase-js';

export interface StudioSettingsRow {
    enabled_content_types: string[];
    default_scheduling_mode: 'manual' | 'ai' | 'hybrid';
    approval_required_before_publish: boolean;
    smart_skip_enabled: boolean;
    auto_pause_on_bad_performance: boolean;
    max_posts_per_day: number;
    active_days: string[];
    posting_hours_start: string;
    posting_hours_end: string;
    min_hours_between_posts: number;
    avoid_back_to_back_same_type: boolean;
    ai_planner_mode: 'conservative' | 'balanced' | 'aggressive';
    notify_in_app: boolean;
    notify_email: boolean;
    auto_analyze_on_upload: boolean;
    auto_extract_text_from_pdfs: boolean;
    allow_stock_fallback: boolean;
    auto_scan_fb_posts: boolean;
    storage_warning_threshold_pct: number;
}

export const STUDIO_SETTINGS_DEFAULTS: StudioSettingsRow = {
    enabled_content_types: ['text', 'photo', 'carousel', 'story'],
    default_scheduling_mode: 'manual',
    approval_required_before_publish: true,
    smart_skip_enabled: false,
    auto_pause_on_bad_performance: false,
    max_posts_per_day: 3,
    active_days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    posting_hours_start: '08:00:00',
    posting_hours_end: '22:00:00',
    min_hours_between_posts: 3,
    avoid_back_to_back_same_type: true,
    ai_planner_mode: 'balanced',
    notify_in_app: true,
    notify_email: true,
    auto_analyze_on_upload: true,
    auto_extract_text_from_pdfs: true,
    allow_stock_fallback: false,
    auto_scan_fb_posts: false,
    storage_warning_threshold_pct: 80,
};

/**
 * Load the settings row for a page, falling back to defaults when the row
 * hasn't been materialized yet. Never throws — settings are advisory and
 * a misread should never break the calling background task.
 */
export async function loadStudioSettings(pageId: string): Promise<StudioSettingsRow> {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return STUDIO_SETTINGS_DEFAULTS;

    try {
        const supabase = createClient(url, key, {
            auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data } = await supabase
            .from('studio_settings')
            .select('*')
            .eq('page_id', pageId)
            .maybeSingle();

        if (!data) return STUDIO_SETTINGS_DEFAULTS;

        // Coalesce per-field so a partially-saved row (or a future schema
        // addition) never produces undefined values.
        return {
            ...STUDIO_SETTINGS_DEFAULTS,
            ...Object.fromEntries(
                Object.entries(data).filter(([_, v]) => v !== null && v !== undefined),
            ),
        } as StudioSettingsRow;
    } catch (err) {
        console.warn('[studio/settings-loader] read failed, using defaults', err instanceof Error ? err.message : err);
        return STUDIO_SETTINGS_DEFAULTS;
    }
}
