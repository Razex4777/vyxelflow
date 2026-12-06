/**
 * Human-takeover settings snapshot for a single page.
 *
 * Keeps the Owner Inbox honest about when the AI will resume without coupling
 * the ticket detail to the broader AI Settings route state.
 */

import { useEffect, useState } from 'react';
import { supabase } from '@/supabase/core/client';

export interface TakeoverSettings {
    humanTakeoverEnabled: boolean;
    resumeTimeoutMinutes: number;
    maxUnattendedMessages: number;
    proactiveResume: boolean;
}

const DEFAULT_TAKEOVER_SETTINGS: TakeoverSettings = {
    humanTakeoverEnabled: true,
    resumeTimeoutMinutes: 5,
    maxUnattendedMessages: 1,
    proactiveResume: true,
};

type TakeoverSettingsRow = {
    human_takeover_enabled?: boolean | null;
    resume_timeout_minutes?: number | null;
    max_unattended_messages?: number | null;
    proactive_resume?: boolean | null;
};

function toTakeoverSettings(row: TakeoverSettingsRow | null): TakeoverSettings {
    return {
        humanTakeoverEnabled: row?.human_takeover_enabled ?? DEFAULT_TAKEOVER_SETTINGS.humanTakeoverEnabled,
        resumeTimeoutMinutes: row?.resume_timeout_minutes ?? DEFAULT_TAKEOVER_SETTINGS.resumeTimeoutMinutes,
        maxUnattendedMessages: row?.max_unattended_messages ?? DEFAULT_TAKEOVER_SETTINGS.maxUnattendedMessages,
        proactiveResume: row?.proactive_resume ?? DEFAULT_TAKEOVER_SETTINGS.proactiveResume,
    };
}

export function useTakeoverSettings(pageId: string | null) {
    const [settings, setSettings] = useState<TakeoverSettings>(DEFAULT_TAKEOVER_SETTINGS);
    const [isLoading, setIsLoading] = useState(Boolean(pageId));

    useEffect(() => {
        let isCurrent = true;

        if (!pageId) {
            setSettings(DEFAULT_TAKEOVER_SETTINGS);
            setIsLoading(false);
            return () => { isCurrent = false; };
        }

        setSettings(DEFAULT_TAKEOVER_SETTINGS);
        setIsLoading(true);

        supabase
            .from('chatbot_settings')
            .select('human_takeover_enabled, resume_timeout_minutes, max_unattended_messages, proactive_resume')
            .eq('page_id', pageId)
            .maybeSingle()
            .then(({ data, error }) => {
                if (!isCurrent) return;

                if (error) {
                    console.error('[useTakeoverSettings] Failed to load takeover settings:', error.message);
                    setSettings(DEFAULT_TAKEOVER_SETTINGS);
                } else {
                    setSettings(toTakeoverSettings(data as TakeoverSettingsRow | null));
                }

                setIsLoading(false);
            })
            .catch((error: unknown) => {
                if (!isCurrent) return;
                const message = error instanceof Error ? error.message : 'Unknown error';
                console.error('[useTakeoverSettings] Failed to load takeover settings:', message);
                setSettings(DEFAULT_TAKEOVER_SETTINGS);
                setIsLoading(false);
            });

        return () => { isCurrent = false; };
    }, [pageId]);

    return { settings, isLoading };
}
