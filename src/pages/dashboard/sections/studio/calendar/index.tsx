/**
 * Studio · Content Calendar — manual mode + AI Monthly Planner (Phase 4)
 * ─────────────────────────────────────────────────────────────────────────
 * Month grid · click any day to add a slot · click any slot to edit ·
 * batched save through the global `UnsavedChangesBanner` + sidebar nav
 * guard · per-slot delete.
 *
 * "Generate Plan" calls the AI monthly planner — the AI reads your brand
 * kit, niche, asset library, recent FB performance + insights cache, then
 * inserts a full month of `draft` slots. The user reviews and saves.
 *
 * Razex Xelite — orchestration only. Logic in `./hooks/useCalendarLogic`,
 * pieces in `./components/`. Dirty-state is published to the global
 * UnsavedChangesContext so the dashboard-level banner + safeNavigate
 * guard run for free.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { usePage } from '../../../../../global/contexts/PageContext';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { useUnsavedChanges } from '../../../../../global';
import { NoPagesState } from '../../ai-settings/components/NoPagesState';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import { studioService, type StudioCalendarSlot, type StudioPublishMode, type StudioSettings } from '../../../../../supabase/studio';
import { useCalendarLogic, type DraftSlot } from './hooks/useCalendarLogic';
import { CalendarHeader } from './components/CalendarHeader';
import { CalendarGrid } from './components/CalendarGrid';
import { SlotEditorModal, type SlotEditorPayload } from './components/SlotEditorModal';
import { UpNextTimeline } from './components/UpNextTimeline';

/**
 * Razex Xelite — settings store the scheduling mode in product language
 * (`manual | ai | hybrid`) but the publish path uses `manual | auto |
 * smart`. Single mapper so the conversion can't drift.
 */
function settingsModeToPublishMode(mode: StudioSettings['default_scheduling_mode'] | undefined): StudioPublishMode {
    if (mode === 'ai') return 'auto';
    if (mode === 'hybrid') return 'smart';
    return 'manual';
}

const StudioCalendar = () => {
    const { selectedPageId, pages, isLoading: pagesLoading } = usePage();
    const { state, isDraft, actions } = useCalendarLogic(selectedPageId);
    const { success, error: toastError, info } = useToast();
    const { setUnsavedChanges, clearAll } = useUnsavedChanges();

    const [editorPayload, setEditorPayload] = useState<SlotEditorPayload | null>(null);
    const [isPlanning, setIsPlanning] = useState(false);
    const [pageSettings, setPageSettings] = useState<StudioSettings | null>(null);

    // Razex Xelite — load page-level settings once per page so
    // SlotEditorModal can seed the publish mode + the AI planner can
    // honor the page's defaults if we later want to gate from here.
    useEffect(() => {
        if (!selectedPageId) {
            setPageSettings(null);
            return;
        }
        let cancelled = false;
        studioService
            .getSettings(selectedPageId)
            .then(({ settings }) => {
                if (!cancelled) setPageSettings(settings);
            })
            .catch((err) => console.warn('[StudioCalendar] settings load failed', err));
        return () => {
            cancelled = true;
        };
    }, [selectedPageId]);

    const defaultPublishMode = useMemo<StudioPublishMode>(
        () => settingsModeToPublishMode(pageSettings?.default_scheduling_mode),
        [pageSettings?.default_scheduling_mode],
    );

    // ── Publish dirty state to the global context so the dashboard-level
    //    banner shows up + the sidebar's `safeNavigate` blocks routes. The
    //    banner that used to render inside this component was a duplicate
    //    bypassing the guard — that's why navigation slipped through.
    useEffect(() => {
        setUnsavedChanges({
            isDirty: state.isDirty,
            isSaving: state.isSaving,
            onSave: actions.save,
            onReset: actions.reset,
        });
    }, [state.isDirty, state.isSaving, actions.save, actions.reset, setUnsavedChanges]);

    useEffect(() => () => clearAll(), [clearAll]);

    // ── AI Monthly Planner ──────────────────────────────────────
    const handleGenerateAiPlan = useCallback(async () => {
        if (!selectedPageId || isPlanning) return;
        const monthStart = `${state.monthStart.getUTCFullYear()}-${String(state.monthStart.getUTCMonth() + 1).padStart(2, '0')}-01`;
        setIsPlanning(true);
        info('AI is reading your brand, assets, and last 30 days of performance — give it a moment.');
        try {
            const result = await studioService.generateMonthlyPlan({
                pageId: selectedPageId,
                monthStart,
            });
            const planned = result.draftSlots ?? [];
            if (planned.length === 0) {
                const a = result.summary?.assetsConsidered ?? 0;
                const d = result.summary?.daysRemaining ?? 0;
                if (d <= 0) {
                    toastError('This month is over. Switch to next month to plan ahead.');
                } else if (a === 0) {
                    toastError(`Empty plan. Add at least 3 ready assets to your library, then try again.`);
                } else {
                    toastError(
                        `Empty plan returned (${a} asset${a === 1 ? '' : 's'}, ${d} day${d === 1 ? '' : 's'} left). ` +
                        'Try again — if it keeps happening, check Studio Settings.',
                    );
                }
                return;
            }
            // Stage as local drafts — global UnsavedChangesBanner picks them up.
            actions.addManyDrafts(
                planned.map((p) => ({
                    scheduled_at: p.scheduled_at,
                    content_type: p.content_type,
                    caption: p.caption,
                    hashtags: p.hashtags,
                    asset_ids: p.asset_ids,
                    // AI-generated drafts default to manual approval — the user
                    // reviews everything before flipping a slot to auto/smart.
                    publish_mode: 'manual',
                })),
            );
            const a = result.summary?.assetsConsidered ?? 0;
            success(
                `${planned.length} draft slots ready (used ${a} asset${a === 1 ? '' : 's'}) — review on the grid then save.`,
            );
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Planner failed';
            toastError(msg);
        } finally {
            setIsPlanning(false);
        }
    }, [selectedPageId, isPlanning, state.monthStart, actions, info, success, toastError]);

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
            <div className="max-w-[1500px] mx-auto">
                <CalendarHeader
                    monthLabel={state.monthLabel}
                    onGenerateAiPlan={handleGenerateAiPlan}
                    isPlanning={isPlanning}
                />

                {state.error && (
                    <div className="mb-4 rounded-xl border border-red-400/[0.20] bg-red-500/[0.06] p-3 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-red-300 mt-0.5 shrink-0" />
                        <p className="text-[12.5px] text-red-100/85 break-words">{state.error}</p>
                    </div>
                )}

                {state.isLoading ? (
                    <div className="rounded-2xl border border-white/[0.06] bg-[#0d0e13]/55 py-16 flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-white/40 animate-spin" />
                    </div>
                ) : (
                    <>
                        <CalendarGrid
                            monthStart={state.monthStart}
                            slotsByDate={state.slotsByDate}
                            onCreateForDate={(dateIso) => setEditorPayload({ mode: 'create', dateIso })}
                            onOpenSlot={(slot) =>
                                setEditorPayload({ mode: 'edit', slot, isDraft: isDraft(slot) })
                            }
                            onPublishNow={async (slot) => {
                                try {
                                    const result = await studioService.publishNow(slot.id);
                                    if (result.ok && (result.status === 'published' || result.status === 'awaiting_user')) {
                                        success(
                                            result.status === 'published'
                                                ? 'Posted to Facebook.'
                                                : 'Slot is awaiting your final tap.',
                                        );
                                        // The realtime subscription will deliver the
                                        // freshest row; no manual refresh needed.
                                    } else {
                                        toastError(result.error || `Publish ${result.status}`);
                                    }
                                } catch (err) {
                                    toastError(err instanceof Error ? err.message : 'Publish failed');
                                }
                            }}
                            onDeleteSlot={(slot, draft) => {
                                if (draft) {
                                    actions.removeDraft((slot as DraftSlot).tmpId);
                                    return;
                                }
                                // Server slots route through the dirty-state queue
                                // so the global UnsavedChangesBanner picks them up.
                                actions.removeServerSlot((slot as StudioCalendarSlot).id);
                                info('Queued for deletion — save the calendar to confirm.');
                            }}
                        />
                        <UpNextTimeline
                            serverSlots={state.serverSlots}
                            onOpenSlot={(slot) =>
                                setEditorPayload({ mode: 'edit', slot, isDraft: false })
                            }
                        />
                    </>
                )}
            </div>

            <SlotEditorModal
                payload={editorPayload}
                defaultPublishMode={defaultPublishMode}
                onClose={() => setEditorPayload(null)}
                onCreate={(data) => actions.addSlot(data)}
                onUpdateDraft={(tmpId, patch) => actions.updateDraft(tmpId, patch as Partial<DraftSlot>)}
                onUpdateServer={(slotId, patch) => actions.editServerSlot(slotId, patch as Partial<StudioCalendarSlot>)}
                onDelete={(slot, draft) => {
                    if (draft) actions.removeDraft((slot as DraftSlot).tmpId);
                    else actions.removeServerSlot((slot as StudioCalendarSlot).id);
                }}
                onPublished={(slotId) => {
                    success(`Published — calendar will reflect the change instantly.`);
                    // Realtime delivers the new status. No refresh needed.
                    void slotId;
                }}
            />
            {/* No local banner here — DashboardLayout already renders the
                global one wired to UnsavedChangesContext. */}
        </div>
    );
};

export default StudioCalendar;
