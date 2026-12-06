import { useState, useEffect, useCallback, useMemo } from 'react';
import { useBeforeUnload, useLocation } from 'react-router-dom';
import { deepEqual } from '../../../../../utils/deepEqual';
import { protocolsService } from '../../../../../supabase/protocols';
import { usePage } from '../../../../../global/contexts/PageContext';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { useUnsavedChanges } from '../../../../../global';
import { supabase } from '../../../../../supabase/core/client';
import { usePlanLimits } from '../../../../../services/billing/hooks/usePlanLimits';

import type {
    PageProtocols,
    UrgenceConfig,
    AntiSpamConfig,
    EngagementConfig,
    VoiceConfig,
    AnticipatorySoulConfig,
    CommentBridgeConfig,
    CommentModerationConfig
} from '../../../../../supabase/types/protocols.types';
import {
    DEFAULT_URGENCE_CONFIG,
    DEFAULT_ANTI_SPAM_CONFIG,
    DEFAULT_ENGAGEMENT_CONFIG,
    DEFAULT_VOICE_CONFIG,
    DEFAULT_ANTICIPATORY_SOUL_CONFIG,
    DEFAULT_COMMENT_BRIDGE_CONFIG,
    DEFAULT_COMMENT_MODERATION_CONFIG
} from '../../../../../supabase/types/protocols.types';

/**
 * Pristine, all-defaults protocols row for a page that has never been
 * configured (getProtocolsByPage returned null). Seeding BOTH `protocols`
 * and `originalProtocols` with this baseline is what lets the very first
 * edit register as dirty — without it, `originalProtocols` stays null and
 * `isDirty` can never flip, so the unsaved-changes banner never appears.
 */
const buildDefaultProtocols = (pageId: string): PageProtocols => ({
    id: '',
    page_id: pageId,
    user_id: '',
    urgence: DEFAULT_URGENCE_CONFIG,
    anti_spam: DEFAULT_ANTI_SPAM_CONFIG,
    engagement: DEFAULT_ENGAGEMENT_CONFIG,
    voice: DEFAULT_VOICE_CONFIG,
    anticipatory_soul: DEFAULT_ANTICIPATORY_SOUL_CONFIG,
    comment_bridge: DEFAULT_COMMENT_BRIDGE_CONFIG,
    comment_moderation: DEFAULT_COMMENT_MODERATION_CONFIG,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
} as PageProtocols);

export const useProtocolsLogic = () => {
    const { pages, selectedPageId, isLoading: pagesLoading } = usePage();
    const { setUnsavedChanges } = useUnsavedChanges();
    const location = useLocation();
    const { success, error: toastError, warning } = useToast();
    const { canEnableProtocol, maxProtocols, planName } = usePlanLimits();

    const isUrgenceView = location.pathname.includes('/urgence');
    const isAntiSpamView = location.pathname.includes('/anti-spam');
    const isEngagementView = location.pathname.includes('/engagement');
    const isVoiceView = location.pathname.includes('/voice');
    const isAnticipatorySoulView = location.pathname.includes('/anticipatory-soul');
    const isCommentBridgeView = location.pathname.includes('/comment-bridge');
    const isCommentModerationView = location.pathname.includes('/comment-moderation');
    const isHub = !isUrgenceView && !isAntiSpamView && !isEngagementView && !isVoiceView && !isAnticipatorySoulView && !isCommentBridgeView && !isCommentModerationView;

    // State
    const [originalProtocols, setOriginalProtocols] = useState<PageProtocols | null>(null);
    const [protocols, setProtocols] = useState<PageProtocols | null>(null);
    const [loading, setLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Deep compare helper
    const isDirty = useMemo(() => {
        if (!protocols || !originalProtocols) return false;
        const getComparable = (p: PageProtocols) => {
            const { updated_at, created_at, ...rest } = p;
            return rest;
        };
        return !deepEqual(getComparable(protocols), getComparable(originalProtocols));
    }, [protocols, originalProtocols]);

    // Warn on page reload
    useBeforeUnload(
        useCallback((e) => {
            if (isDirty) {
                e.preventDefault();
                e.returnValue = '';
            }
        }, [isDirty])
    );

    // Fetch protocols for selected page
    const fetchProtocols = useCallback(async (pageId: string) => {
        try {
            setLoading(true);
            const data = await protocolsService.getProtocolsByPage(pageId);
            // No row yet → seed a pristine all-defaults baseline so the first
            // edit flips `isDirty` and surfaces the unsaved-changes banner.
            const seed = data ?? buildDefaultProtocols(pageId);
            setProtocols(seed);
            setOriginalProtocols(seed);
        } catch (err: any) {
            console.error('Error fetching protocols:', err);
            toastError("Failed to load protocol settings.");
        } finally {
            setLoading(false);
        }
    }, [toastError]);

    useEffect(() => {
        if (selectedPageId) {
            fetchProtocols(selectedPageId);
        }
    }, [selectedPageId, fetchProtocols]);

    // ── Shared limit-exceeded revert helper ──
    const revertProtocolAfterDelay = useCallback(
        (protocolKey: keyof Pick<PageProtocols, 'urgence' | 'anti_spam' | 'engagement' | 'voice' | 'anticipatory_soul' | 'comment_bridge' | 'comment_moderation'>) => {
            setTimeout(() => {
                setProtocols(prev => {
                    if (!prev) return prev;
                    const cfg = prev[protocolKey];
                    return { ...prev, [protocolKey]: { ...cfg, enabled: false } };
                });
                warning(`${planName} limit reached — max ${maxProtocols} protocols`, {
                    label: 'Upgrade',
                    onClick: () => { window.location.href = '/dashboard/settings/billing'; },
                });
            }, 400);
        },
        [planName, maxProtocols, warning],
    );

    const isAtProtocolLimit = useCallback(() => {
        const currentCount = [
            protocols?.urgence?.enabled,
            protocols?.anti_spam?.enabled,
            protocols?.engagement?.enabled,
            protocols?.voice?.enabled,
            protocols?.anticipatory_soul?.enabled,
            protocols?.comment_bridge?.enabled,
            protocols?.comment_moderation?.enabled,
        ].filter(Boolean).length;
        return !canEnableProtocol(currentCount);
    }, [protocols, canEnableProtocol]);

    // Helper for urgence updates
    const updateUrgence = useCallback((updates: Partial<UrgenceConfig>) => {
        const exceedsLimit = updates.enabled === true && isAtProtocolLimit();

        setProtocols((prev: PageProtocols | null) => {
            if (!prev) {
                if (!selectedPageId) return null;
                return {
                    ...buildDefaultProtocols(selectedPageId),
                    urgence: { ...DEFAULT_URGENCE_CONFIG, ...updates },
                } as PageProtocols;
            }
            return {
                ...prev,
                urgence: { ...prev.urgence, ...updates }
            };
        });

        if (exceedsLimit) revertProtocolAfterDelay('urgence');
    }, [selectedPageId, isAtProtocolLimit, revertProtocolAfterDelay]);

    // Helper for anti-spam updates
    const updateAntiSpam = useCallback((updates: Partial<AntiSpamConfig>) => {
        const exceedsLimit = updates.enabled === true && isAtProtocolLimit();

        setProtocols((prev: PageProtocols | null) => {
            if (!prev) {
                if (!selectedPageId) return null;
                return {
                    ...buildDefaultProtocols(selectedPageId),
                    anti_spam: { ...DEFAULT_ANTI_SPAM_CONFIG, ...updates },
                } as PageProtocols;
            }
            return {
                ...prev,
                anti_spam: { ...prev.anti_spam, ...updates }
            };
        });

        if (exceedsLimit) revertProtocolAfterDelay('anti_spam');
    }, [selectedPageId, isAtProtocolLimit, revertProtocolAfterDelay]);

    // Helper for engagement updates
    const updateEngagement = useCallback((updates: Partial<EngagementConfig>) => {
        const exceedsLimit = updates.enabled === true && isAtProtocolLimit();

        setProtocols((prev: PageProtocols | null) => {
            if (!prev) {
                if (!selectedPageId) return null;
                return {
                    ...buildDefaultProtocols(selectedPageId),
                    engagement: { ...DEFAULT_ENGAGEMENT_CONFIG, ...updates },
                } as PageProtocols;
            }
            return {
                ...prev,
                engagement: { ...prev.engagement, ...updates }
            };
        });

        if (exceedsLimit) revertProtocolAfterDelay('engagement');
    }, [selectedPageId, isAtProtocolLimit, revertProtocolAfterDelay]);

    // Helper for voice updates
    const updateVoice = useCallback((updates: Partial<VoiceConfig>) => {
        const exceedsLimit = updates.enabled === true && isAtProtocolLimit();

        setProtocols((prev: PageProtocols | null) => {
            if (!prev) {
                if (!selectedPageId) return null;
                return {
                    ...buildDefaultProtocols(selectedPageId),
                    voice: { ...DEFAULT_VOICE_CONFIG, ...updates },
                } as PageProtocols;
            }
            return {
                ...prev,
                voice: { ...prev.voice, ...updates }
            };
        });

        if (exceedsLimit) revertProtocolAfterDelay('voice');
    }, [selectedPageId, isAtProtocolLimit, revertProtocolAfterDelay]);

    // Helper for soul updates
    const updateAnticipatorySoul = useCallback((updates: Partial<AnticipatorySoulConfig>) => {
        const exceedsLimit = updates.enabled === true && isAtProtocolLimit();

        setProtocols((prev: PageProtocols | null) => {
            if (!prev) {
                if (!selectedPageId) return null;
                return {
                    ...buildDefaultProtocols(selectedPageId),
                    anticipatory_soul: { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG, ...updates },
                } as PageProtocols;
            }
            return {
                ...prev,
                anticipatory_soul: { ...prev.anticipatory_soul, ...updates },
                comment_bridge: prev.comment_bridge
            };
        });

        if (exceedsLimit) revertProtocolAfterDelay('anticipatory_soul');
    }, [selectedPageId, isAtProtocolLimit, revertProtocolAfterDelay]);

    // Helper for comment bridge updates
    // Auto-disables ai_filtering if keywords drop below 5 — keeps the
    // saved state in sync with the runtime gate in detectSmartKeywords.
    const updateCommentBridge = useCallback((updates: Partial<CommentBridgeConfig>) => {
        const exceedsLimit = updates.enabled === true && isAtProtocolLimit();

        setProtocols((prev: PageProtocols | null) => {
            if (!prev) {
                if (!selectedPageId) return null;
                const seedKeywords = updates.keywords ?? DEFAULT_COMMENT_BRIDGE_CONFIG.keywords;
                const normalizedUpdates: Partial<CommentBridgeConfig> =
                    seedKeywords.length < 5 ? { ...updates, ai_filtering: false } : updates;
                return {
                    ...buildDefaultProtocols(selectedPageId),
                    comment_bridge: { ...DEFAULT_COMMENT_BRIDGE_CONFIG, ...normalizedUpdates },
                } as PageProtocols;
            }
            const merged: CommentBridgeConfig = { ...prev.comment_bridge, ...updates };
            if (merged.keywords.length < 5 && merged.ai_filtering) {
                merged.ai_filtering = false;
            }
            return {
                ...prev,
                comment_bridge: merged
            };
        });

        if (exceedsLimit) revertProtocolAfterDelay('comment_bridge');
    }, [selectedPageId, isAtProtocolLimit, revertProtocolAfterDelay]);

    // Helper for comment moderation updates
    const updateCommentModeration = useCallback((updates: Partial<CommentModerationConfig>) => {
        const exceedsLimit = updates.enabled === true && isAtProtocolLimit();

        setProtocols((prev: PageProtocols | null) => {
            if (!prev) {
                if (!selectedPageId) return null;
                return {
                    ...buildDefaultProtocols(selectedPageId),
                    comment_moderation: { ...DEFAULT_COMMENT_MODERATION_CONFIG, ...updates },
                } as PageProtocols;
            }
            return {
                ...prev,
                comment_moderation: { ...prev.comment_moderation, ...updates }
            };
        });

        if (exceedsLimit) revertProtocolAfterDelay('comment_moderation');
    }, [selectedPageId, isAtProtocolLimit, revertProtocolAfterDelay]);
    const saveChanges = useCallback(async () => {
        if (!selectedPageId || !protocols) return;
        try {
            setIsSaving(true);
            const { created_at, updated_at, id, ...updates } = protocols;
            // First-ever save uses the seeded baseline whose `id` is '' — an
            // empty string is not a valid UUID, so drop it and let the DB
            // generate the primary key on insert (real rows keep their id).
            if (id) (updates as any).id = id;
            // Defensive: legacy rows created before comment_moderation existed
            // would otherwise upsert with `undefined` and lose the column.
            if (!updates.comment_moderation) {
                (updates as any).comment_moderation = DEFAULT_COMMENT_MODERATION_CONFIG;
            }
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Authentication required");

            const finalData = await protocolsService.upsertProtocols({
                ...updates,
                page_id: selectedPageId,
                user_id: user.id
            });

            if (finalData) {
                setProtocols(finalData);
                setOriginalProtocols(finalData);
                success("Protocols updated successfully!");
            }
        } catch (err: any) {
            console.error('Error saving protocols:', err);
            toastError(err.message || "Failed to persist changes.");
        } finally {
            setIsSaving(false);
        }
    }, [selectedPageId, protocols, success, toastError]);

    // Reset Changes
    const resetChanges = useCallback(() => {
        setProtocols(originalProtocols);
    }, [originalProtocols]);

    // Sync with global unsaved changes context
    useEffect(() => {
        setUnsavedChanges({
            isDirty,
            isSaving,
            onSave: saveChanges,
            onReset: resetChanges,
        });
    }, [isDirty, isSaving, saveChanges, resetChanges, setUnsavedChanges]);

    // Config extraction
    const urgenceConfig: UrgenceConfig = { ...DEFAULT_URGENCE_CONFIG, ...protocols?.urgence };
    const antiSpamConfig: AntiSpamConfig = { ...DEFAULT_ANTI_SPAM_CONFIG, ...protocols?.anti_spam };
    const engagementConfig: EngagementConfig = { ...DEFAULT_ENGAGEMENT_CONFIG, ...protocols?.engagement };
    const voiceConfig: VoiceConfig = { ...DEFAULT_VOICE_CONFIG, ...protocols?.voice };
    const soulConfig: AnticipatorySoulConfig = { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG, ...protocols?.anticipatory_soul };
    const commentBridgeConfig: CommentBridgeConfig = { ...DEFAULT_COMMENT_BRIDGE_CONFIG, ...protocols?.comment_bridge };
    const commentModerationConfig: CommentModerationConfig = {
        ...DEFAULT_COMMENT_MODERATION_CONFIG,
        ...protocols?.comment_moderation,
        keyword_filter: { ...DEFAULT_COMMENT_MODERATION_CONFIG.keyword_filter, ...(protocols?.comment_moderation?.keyword_filter || {}) },
        ai_filter: { ...DEFAULT_COMMENT_MODERATION_CONFIG.ai_filter, ...(protocols?.comment_moderation?.ai_filter || {}) },
        pii_protection: { ...DEFAULT_COMMENT_MODERATION_CONFIG.pii_protection, ...(protocols?.comment_moderation?.pii_protection || {}) },
        spam_patterns: { ...DEFAULT_COMMENT_MODERATION_CONFIG.spam_patterns, ...(protocols?.comment_moderation?.spam_patterns || {}) },
        repeat_offender: { ...DEFAULT_COMMENT_MODERATION_CONFIG.repeat_offender, ...(protocols?.comment_moderation?.repeat_offender || {}) },
        coordinated_detection: { ...DEFAULT_COMMENT_MODERATION_CONFIG.coordinated_detection, ...(protocols?.comment_moderation?.coordinated_detection || {}) },
        media_moderation: { ...DEFAULT_COMMENT_MODERATION_CONFIG.media_moderation, ...(protocols?.comment_moderation?.media_moderation || {}) },
        attachment_guard: { ...DEFAULT_COMMENT_MODERATION_CONFIG.attachment_guard, ...(protocols?.comment_moderation?.attachment_guard || {}) },
    };

    const enabledCount = [
        urgenceConfig.enabled,
        antiSpamConfig.enabled,
        engagementConfig.enabled,
        voiceConfig.enabled,
        soulConfig.enabled,
        commentBridgeConfig.enabled,
        commentModerationConfig.enabled
    ].filter(Boolean).length;

    const totalCount = 7;

    return {
        pages,
        selectedPageId,
        pagesLoading,
        isUrgenceView,
        isAntiSpamView,
        isEngagementView,
        isVoiceView,
        isAnticipatorySoulView,
        isCommentBridgeView,
        isCommentModerationView,
        isHub,
        protocols,
        loading,
        isSaving,
        isDirty,
        urgenceConfig,
        antiSpamConfig,
        engagementConfig,
        voiceConfig,
        soulConfig,
        commentBridgeConfig,
        commentModerationConfig,
        updateUrgence,
        updateAntiSpam,
        updateEngagement,
        updateVoice,
        updateAnticipatorySoul,
        updateCommentBridge,
        updateCommentModeration,
        saveChanges,
        resetChanges,
        enabledCount,
        totalCount
    };
};
