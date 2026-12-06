/**
 * Studio · Settings — per-page configuration page.
 * ─────────────────────────────────────────────────────────────────────────
 * One row in `studio_settings` per Facebook page. Every section publishes
 * its draft state up to `useSettingsLogic`, which then hands dirty/save/
 * reset to the global `UnsavedChangesContext` so the dashboard-level
 * banner runs the same review/commit flow as Protocols + AI Settings.
 *
 *   Cmd/Ctrl + S → save · Esc → reset · Sidebar/route nav blocks until
 *   the user resolves the banner.
 *
 * Razex Xelite — orchestration only. All UI in `./components/*Section`.
 */

import { useEffect } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { usePage } from '../../../../../global/contexts/PageContext';
import { useUnsavedChanges } from '../../../../../global';
import { NoPagesState } from '../../ai-settings/components/NoPagesState';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import { useSettingsLogic } from './hooks/useSettingsLogic';
import { SettingsHeader } from './components/SettingsHeader';
import { PublishingSection } from './components/PublishingSection';
import { CalendarSection } from './components/CalendarSection';
import { AISection } from './components/AISection';
import { NotificationsSection } from './components/NotificationsSection';
import { LibrarySection } from './components/LibrarySection';

const StudioSettings = () => {
    const { selectedPageId, pages, isLoading: pagesLoading } = usePage();
    const { state, actions } = useSettingsLogic(selectedPageId);
    const { setUnsavedChanges, clearAll } = useUnsavedChanges();

    // ── Publish dirty state to the global context so the dashboard-level
    //    banner shows up + the sidebar's `safeNavigate` blocks routes.
    useEffect(() => {
        setUnsavedChanges({
            isDirty: state.isDirty,
            isSaving: state.isSaving,
            onSave: actions.save,
            onReset: actions.reset,
        });
    }, [state.isDirty, state.isSaving, actions.save, actions.reset, setUnsavedChanges]);

    useEffect(() => () => clearAll(), [clearAll]);

    // ── Page gates ──────────────────────────────────────────────
    if (pagesLoading && pages.length === 0) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <CrystalLoader size={100} />
            </div>
        );
    }
    if (pages.length === 0) {
        return (
            <div className="flex-1 flex flex-col h-full min-h-[calc(100vh-120px)] w-full max-w-5xl mx-auto pt-6 px-4 pb-8">
                <NoPagesState />
            </div>
        );
    }
    if (!selectedPageId) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <CrystalLoader size={80} />
            </div>
        );
    }

    return (
        <div className="w-full px-4 sm:px-6 lg:px-8 pb-32" dir="ltr">
            <div className="max-w-7xl mx-auto">
                <SettingsHeader isFreshlyMaterialized={state.isFreshlyMaterialized} />

                {state.error && (
                    <div className="mb-4 rounded-xl border border-red-400/[0.20] bg-red-500/[0.06] p-3 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-red-300 mt-0.5 shrink-0" />
                        <p className="text-[12.5px] text-red-100/85 break-words">{state.error}</p>
                    </div>
                )}

                {state.isLoading || !state.draft ? (
                    <div className="rounded-2xl border border-white/[0.06] bg-[#0d0e13]/55 py-16 flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-white/40 animate-spin" />
                    </div>
                ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        {/* Left column — primary controls users hit most. */}
                        <div className="flex flex-col gap-4">
                            <PublishingSection
                                draft={state.draft}
                                patch={actions.patch}
                                toggleContentType={actions.toggleContentType}
                            />
                            <CalendarSection
                                draft={state.draft}
                                patch={actions.patch}
                                toggleActiveDay={actions.toggleActiveDay}
                            />
                        </div>

                        {/* Right column — supporting toggles + AI tuning. */}
                        <div className="flex flex-col gap-4">
                            <AISection
                                draft={state.draft}
                                patch={actions.patch}
                            />
                            <NotificationsSection
                                draft={state.draft}
                                patch={actions.patch}
                            />
                            <LibrarySection
                                draft={state.draft}
                                patch={actions.patch}
                            />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default StudioSettings;
