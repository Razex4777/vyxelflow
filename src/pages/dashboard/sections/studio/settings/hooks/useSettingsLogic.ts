/**
 * Studio · Settings — `useSettingsLogic` hook
 * ─────────────────────────────────────────────────────────────────────────
 * Loads the current `studio_settings` row, exposes it as draft state, and
 * publishes dirty/save/reset to the global UnsavedChangesContext so the
 * dashboard-level banner runs the review/commit flow.
 *
 * Razex Xelite — pure hook, no JSX. Keep <250 lines.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { studioService, type StudioSettings } from '../../../../../../supabase/studio';

/**
 * Trim 'HH:MM:SS' (Postgres time) → 'HH:MM' for the <input type="time"> UI.
 * Stays a no-op for already-trimmed values.
 */
export function timeForInput(raw: string | null | undefined): string {
    if (!raw) return '08:00';
    const m = raw.match(/^(\d{2}:\d{2})/);
    return m ? m[1] : '08:00';
}

export interface SettingsLogicState {
    settings: StudioSettings | null;
    draft: StudioSettings | null;
    isLoading: boolean;
    isSaving: boolean;
    isDirty: boolean;
    error: string | null;
    isFreshlyMaterialized: boolean;
}

export function useSettingsLogic(pageId: string | null) {
    const [settings, setSettings] = useState<StudioSettings | null>(null);
    const [draft, setDraft] = useState<StudioSettings | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isFreshlyMaterialized, setIsFreshlyMaterialized] = useState(false);

    // ── Load on page change ───────────────────────────────────
    const refresh = useCallback(async () => {
        if (!pageId) return;
        setIsLoading(true);
        setError(null);
        try {
            const res = await studioService.getSettings(pageId);
            setSettings(res.settings);
            setDraft(res.settings);
            setIsFreshlyMaterialized(res.isDefault);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load settings');
        } finally {
            setIsLoading(false);
        }
    }, [pageId]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    // ── Mutators ─────────────────────────────────────────────
    const patch = useCallback((p: Partial<StudioSettings>) => {
        setDraft((prev) => (prev ? { ...prev, ...p } : prev));
    }, []);

    const toggleContentType = useCallback((type: StudioSettings['enabled_content_types'][number]) => {
        setDraft((prev) => {
            if (!prev) return prev;
            const has = prev.enabled_content_types.includes(type);
            const next = has
                ? prev.enabled_content_types.filter((t) => t !== type)
                : [...prev.enabled_content_types, type];
            // Never let the list go empty — at least one type must stay on.
            if (next.length === 0) return prev;
            return { ...prev, enabled_content_types: next };
        });
    }, []);

    const toggleActiveDay = useCallback((day: string) => {
        setDraft((prev) => {
            if (!prev) return prev;
            const has = prev.active_days.includes(day);
            const next = has ? prev.active_days.filter((d) => d !== day) : [...prev.active_days, day];
            if (next.length === 0) return prev;
            return { ...prev, active_days: next };
        });
    }, []);

    // ── Dirty detection (deep-compare via JSON) ──────────────
    const isDirty = useMemo(() => {
        if (!settings || !draft) return false;
        return JSON.stringify(settings) !== JSON.stringify(draft);
    }, [settings, draft]);

    // ── Save / reset ─────────────────────────────────────────
    const save = useCallback(async () => {
        if (!pageId || !draft || !isDirty || isSaving) return;

        // Razex Xelite — client-side guard mirrors the server rule. If
        // posting_hours_start >= posting_hours_end we refuse to call the
        // API so the user keeps the banner open and the inline error
        // visible in CalendarSection.
        const startMatch = String(draft.posting_hours_start || '').match(/^(\d{1,2}):(\d{2})/);
        const endMatch = String(draft.posting_hours_end || '').match(/^(\d{1,2}):(\d{2})/);
        if (startMatch && endMatch) {
            const startMin = Number(startMatch[1]) * 60 + Number(startMatch[2]);
            const endMin = Number(endMatch[1]) * 60 + Number(endMatch[2]);
            if (Number.isFinite(startMin) && Number.isFinite(endMin) && endMin <= startMin) {
                setError('Posting hours: end time must be after start time.');
                return;
            }
        }

        setIsSaving(true);
        setError(null);
        try {
            const result = await studioService.updateSettings({
                pageId,
                enabled_content_types: draft.enabled_content_types,
                default_scheduling_mode: draft.default_scheduling_mode,
                approval_required_before_publish: draft.approval_required_before_publish,
                smart_skip_enabled: draft.smart_skip_enabled,
                auto_pause_on_bad_performance: draft.auto_pause_on_bad_performance,
                max_posts_per_day: draft.max_posts_per_day,
                active_days: draft.active_days,
                posting_hours_start: draft.posting_hours_start,
                posting_hours_end: draft.posting_hours_end,
                min_hours_between_posts: draft.min_hours_between_posts,
                avoid_back_to_back_same_type: draft.avoid_back_to_back_same_type,
                ai_planner_mode: draft.ai_planner_mode,
                notify_in_app: draft.notify_in_app,
                notify_email: draft.notify_email,
                auto_analyze_on_upload: draft.auto_analyze_on_upload,
                auto_extract_text_from_pdfs: draft.auto_extract_text_from_pdfs,
                allow_stock_fallback: draft.allow_stock_fallback,
                auto_scan_fb_posts: draft.auto_scan_fb_posts,
                storage_warning_threshold_pct: draft.storage_warning_threshold_pct,
            });
            setSettings(result.settings);
            setDraft(result.settings);
            setIsFreshlyMaterialized(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Save failed');
        } finally {
            setIsSaving(false);
        }
    }, [pageId, draft, isDirty, isSaving]);

    const reset = useCallback(() => {
        setDraft(settings);
    }, [settings]);

    const state: SettingsLogicState = {
        settings,
        draft,
        isLoading,
        isSaving,
        isDirty,
        error,
        isFreshlyMaterialized,
    };

    return {
        state,
        actions: { refresh, patch, toggleContentType, toggleActiveDay, save, reset },
    };
}
