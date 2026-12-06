import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Outlet, useBeforeUnload } from 'react-router-dom';
import { deepEqual } from '../../../../utils/deepEqual';
import { chatbotSettingsService } from '../../../../supabase';
import { usePage } from '../../../../global/contexts/PageContext';
import { NoPagesState } from './components/NoPagesState';
import { useToast } from '../../../../global/contexts/ToastContext';
import { useUnsavedChanges } from '../../../../global';
import CrystalLoader from '../../../../global/components/ui/CrystalLoader';
import type { ChatbotSettings, AISettingsContextType } from '../../../../supabase/types';

// Module-level cache to eliminate skeleton flashes on re-mounts
const settingsCache: Record<string, ChatbotSettings> = {};
const settingsLoadedPaths: Record<string, boolean> = {};

export { default as GeneralSettings } from './sections/general';

const AISettingsLayout = () => {
    const { pages, selectedPageId, isLoading: pagesLoading } = usePage();
    const { setUnsavedChanges, clearAll } = useUnsavedChanges();

    // State
    const [originalSettings, setOriginalSettings] = useState<ChatbotSettings | null>(() => selectedPageId ? (settingsCache[selectedPageId] || null) : null);
    const [settings, setSettings] = useState<ChatbotSettings | null>(() => selectedPageId ? (settingsCache[selectedPageId] || null) : null);
    const [loading, setLoading] = useState(() => selectedPageId ? !settingsLoadedPaths[selectedPageId] : false);
    const { success, error: toastError } = useToast();
    const [isSaving, setIsSaving] = useState(false);

    // Deep compare helper using lodash.isequal
    const isDirty = useMemo(() => {
        if (!settings || !originalSettings) return false;

        const getComparable = (s: ChatbotSettings) => {
            const { updated_at, created_at, ...rest } = s;
            return rest;
        };

        return !deepEqual(getComparable(settings), getComparable(originalSettings));
    }, [settings, originalSettings]);

    // Warn on page reload
    useBeforeUnload(
        useCallback(
            (e) => {
                if (isDirty) {
                    e.preventDefault();
                    e.returnValue = '';
                }
            },
            [isDirty]
        )
    );

    const latestPageRef = useRef<string | null>(null);

    // Fetch settings for selected page
    const fetchSettings = useCallback(async (pageId: string) => {
        latestPageRef.current = pageId;
        try {
            if (!settingsLoadedPaths[pageId]) {
                setLoading(true);
            }
            let data = await chatbotSettingsService.getSettings(pageId);

            if (!data) {
                data = await chatbotSettingsService.createDefaultSettings(pageId);
            }

            if (latestPageRef.current !== pageId) {
                 return; // Silently abort stale fetch
            }

            // Update cache silently
            settingsCache[pageId] = data;
            settingsLoadedPaths[pageId] = true;

            setSettings(data);
            setOriginalSettings(data);
        } catch (err: any) {
            if (latestPageRef.current === pageId) {
                console.error('Error fetching settings:', err);
                toastError("Failed to load bot settings.");
            }
        } finally {
            if (latestPageRef.current === pageId) {
                setLoading(false);
            }
        }
    }, [toastError]);

    useEffect(() => {
        if (selectedPageId) {
            // Reset state if we don't have this page cached
            if (!settingsCache[selectedPageId]) {
                setSettings(null);
                setOriginalSettings(null);
            } else {
                setSettings(settingsCache[selectedPageId]);
                setOriginalSettings(settingsCache[selectedPageId]);
            }
            fetchSettings(selectedPageId);
        }
    }, [selectedPageId, fetchSettings]);

    // Only updates LOCAL state
    const updateSettings = useCallback((updates: Partial<ChatbotSettings>) => {
        setSettings(prev => prev ? { ...prev, ...updates } : null);
    }, []);

    // Persist to DB - memoized to prevent stale closures
    const saveChanges = useCallback(async () => {
        if (!selectedPageId || !settings) return;

        try {
            setIsSaving(true);

            // Exclude non-DB fields if any (though ChatbotSettings should match DB)
            const { created_at, updated_at, ...updates } = settings;

            const data = await chatbotSettingsService.updateSettings(selectedPageId, updates);

            setSettings(data);
            setOriginalSettings(data);
            success("Settings saved successfully!");
        } catch (err: any) {
            console.error('Error saving settings:', err);
            toastError(err.message || "Failed to save changes.");
        } finally {
            setIsSaving(false);
        }
    }, [selectedPageId, settings, success, toastError]);

    // Reset changes - memoized
    const resetChanges = useCallback(() => {
        setSettings(originalSettings);
    }, [originalSettings]);

    // Sync with global unsaved changes context
    useEffect(() => {
        setUnsavedChanges({
            isDirty,
            isSaving,
            onSave: saveChanges,
            onReset: resetChanges,
        });
    }, [isDirty, isSaving, saveChanges, resetChanges, setUnsavedChanges]);

    // Clear context when unmounting
    useEffect(() => {
        return () => clearAll();
    }, [clearAll]);

    if (pagesLoading && pages.length === 0) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <CrystalLoader size={100} />
            </div>
        );
    }

    if (pages.length === 0) {
        return <NoPagesState />;
    }

    return (
        <div className="w-full pb-8 sm:pb-16 lg:pb-24 px-4 sm:px-6 lg:px-8" dir="ltr">
            {/* Main Content Area — each section now owns its own header */}
            <div className="mt-2">
                {loading ? (
                    <div className="flex flex-col items-center justify-center p-20 space-y-4">
                        <CrystalLoader size={100} />
                        <p className="text-sm text-neutral-500 font-medium">Synchronizing settings...</p>
                    </div>
                ) : (
                    <div className="min-h-[400px] w-full">
                        <Outlet context={{ settings, updateSettings, loading } satisfies AISettingsContextType} />
                    </div>
                )}
            </div>
        </div>
    );
};

export default AISettingsLayout;
