/**
 * Studio · Calendar — useCalendarLogic
 * ─────────────────────────────────────────────────────────────────────────
 * State + side-effect machine for the Content Calendar grid.
 *   - Tracks the currently-displayed month (prev / next / today)
 *   - Holds server slots + "draft" slots the user is composing locally
 *   - Surfaces an UnsavedChangesBanner-driven dirty state so changes get
 *     saved as a batch (per the plan doc)
 *   - Provides imperative helpers for the page to use:
 *       refresh(), addSlot(), editSlot(), removeSlot(), save(), reset()
 *
 * Razex Xelite — pure hook, no JSX. Keep <400 lines.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../../../../supabase/core';
import {
    studioService,
    type StudioCalendarSlot,
    type StudioContentType,
    type StudioPublishMode,
    type StudioSlotStatus,
} from '../../../../../../supabase/studio';

export interface DraftSlot {
    /** stable temp id like `draft-1` (replaced when persisted) */
    tmpId: string;
    /** ISO timestamp like 2026-05-22T18:00:00.000Z */
    scheduled_at: string;
    content_type: StudioContentType;
    caption: string;
    hashtags: string[];
    asset_ids: string[];
    /** Per-slot publish gate. Replaces the legacy `auto_publish` boolean. */
    publish_mode: StudioPublishMode;
}

export interface CalendarLogicState {
    monthStart: Date;
    monthLabel: string;
    serverSlots: StudioCalendarSlot[];
    draftSlots: DraftSlot[];
    /** map<date YYYY-MM-DD, slots[]> for grid rendering */
    slotsByDate: Map<string, Array<StudioCalendarSlot | DraftSlot>>;
    isLoading: boolean;
    isSaving: boolean;
    isDirty: boolean;
    error: string | null;
}

/**
 * Anchor the month start to UTC midnight on the 1st. We always treat the
 * calendar's "month" as a UTC concept so local timezone shifts can never
 * silently push the planner one month back (Algeria is UTC+1 — local
 * midnight on May 1 is April 30 23:00 UTC, which would make
 * `getUTCMonth()` return April. That's the bug we're killing here).
 */
function startOfMonth(d: Date): Date {
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0));
}

function isoDate(d: Date | string): string {
    if (typeof d === 'string') return d.slice(0, 10);
    return d.toISOString().slice(0, 10);
}

function fmtMonth(d: Date): string {
    return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

let DRAFT_SEQ = 0;
const newTmpId = () => `draft-${++DRAFT_SEQ}`;

function isDraft(s: StudioCalendarSlot | DraftSlot): s is DraftSlot {
    return (s as DraftSlot).tmpId !== undefined;
}

export function useCalendarLogic(pageId: string | null) {
    const [monthStart, setMonthStart] = useState<Date>(() => startOfMonth(new Date()));
    const [serverSlots, setServerSlots] = useState<StudioCalendarSlot[]>([]);
    const [draftSlots, setDraftSlots] = useState<DraftSlot[]>([]);
    const [removedServerIds, setRemovedServerIds] = useState<Set<string>>(new Set());
    const [editedServer, setEditedServer] = useState<Map<string, Partial<StudioCalendarSlot>>>(new Map());

    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // ── Fetch slots whenever the page or month changes ──────────
    const refresh = useCallback(async () => {
        if (!pageId) return;
        setIsLoading(true);
        setError(null);
        try {
            const monthIso = `${monthStart.getUTCFullYear()}-${String(monthStart.getUTCMonth() + 1).padStart(2, '0')}-01`;
            const slots = await studioService.listSlots(pageId, monthIso);
            setServerSlots(slots);
            // Reset local diffs to match the fresh server snapshot
            setDraftSlots([]);
            setRemovedServerIds(new Set());
            setEditedServer(new Map());
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load slots');
        } finally {
            setIsLoading(false);
        }
    }, [pageId, monthStart]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    // ── Live updates ─────────────────────────────────────────────
    //
    // Razex Xelite — when the publisher worker flips a slot from
    // 'publishing' → 'published' / 'failed' / 'awaiting_user', we want
    // the chip to update instantly without the user having to refresh
    // or revisit the page. Subscribe to postgres_changes scoped to this
    // page only. Inserts/deletes from another tab also stream in.
    //
    // We deliberately ignore changes for slots that are part of an
    // in-flight save — the optimistic merge in `save()` already handles
    // those, and processing both would cause a flash.
    const inFlightSlotIdsRef = useRef<Set<string>>(new Set());
    useEffect(() => {
        inFlightSlotIdsRef.current = new Set(editedServer.keys());
        for (const id of removedServerIds) inFlightSlotIdsRef.current.add(id);
    }, [editedServer, removedServerIds]);

    useEffect(() => {
        if (!pageId) return;
        const channel = supabase
            .channel(`studio_calendar_slots:${pageId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'studio_calendar_slots', filter: `page_id=eq.${pageId}` },
                (payload) => {
                    const eventType = payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE';
                    if (eventType === 'DELETE') {
                        const oldId = (payload.old as { id?: string } | undefined)?.id;
                        if (!oldId) return;
                        if (inFlightSlotIdsRef.current.has(oldId)) return;
                        setServerSlots((prev) => prev.filter((s) => s.id !== oldId));
                        return;
                    }
                    const row = payload.new as StudioCalendarSlot | undefined;
                    if (!row) return;
                    if (inFlightSlotIdsRef.current.has(row.id)) return;
                    setServerSlots((prev) => {
                        const idx = prev.findIndex((s) => s.id === row.id);
                        if (idx === -1) {
                            // Only accept inserts that fall in the current month grid.
                            const slotMonth = row.scheduled_at.slice(0, 7);
                            const cursorMonth = `${monthStart.getUTCFullYear()}-${String(monthStart.getUTCMonth() + 1).padStart(2, '0')}`;
                            if (slotMonth !== cursorMonth) return prev;
                            const next = [...prev, row];
                            next.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
                            return next;
                        }
                        const next = [...prev];
                        next[idx] = row;
                        return next;
                    });
                },
            )
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [pageId, monthStart]);

    // ── Mutations ────────────────────────────────────────────────
    const addSlot = useCallback((init: Omit<DraftSlot, 'tmpId'>) => {
        setDraftSlots((prev) => [...prev, { ...init, tmpId: newTmpId() }]);
    }, []);

    /** Append many drafts at once — used by the AI Monthly Planner. */
    const addManyDrafts = useCallback((items: Array<Omit<DraftSlot, 'tmpId'>>) => {
        if (items.length === 0) return;
        setDraftSlots((prev) => [
            ...prev,
            ...items.map((d) => ({ ...d, tmpId: newTmpId() })),
        ]);
    }, []);

    const updateDraft = useCallback((tmpId: string, patch: Partial<DraftSlot>) => {
        setDraftSlots((prev) => prev.map((d) => (d.tmpId === tmpId ? { ...d, ...patch } : d)));
    }, []);

    const removeDraft = useCallback((tmpId: string) => {
        setDraftSlots((prev) => prev.filter((d) => d.tmpId !== tmpId));
    }, []);

    const editServerSlot = useCallback((slotId: string, patch: Partial<StudioCalendarSlot>) => {
        setEditedServer((prev) => {
            const next = new Map(prev);
            next.set(slotId, { ...(next.get(slotId) || {}), ...patch });
            return next;
        });
    }, []);

    const removeServerSlot = useCallback((slotId: string) => {
        setRemovedServerIds((prev) => {
            const next = new Set(prev);
            next.add(slotId);
            return next;
        });
        // Also wipe any local edit overlay for this slot
        setEditedServer((prev) => {
            if (!prev.has(slotId)) return prev;
            const next = new Map(prev);
            next.delete(slotId);
            return next;
        });
    }, []);

    // Apply local edits over server slots and exclude removed ones
    const decoratedServerSlots = useMemo(() => {
        return serverSlots
            .filter((s) => !removedServerIds.has(s.id))
            .map((s) => {
                const overlay = editedServer.get(s.id);
                return overlay ? ({ ...s, ...overlay } as StudioCalendarSlot) : s;
            });
    }, [serverSlots, removedServerIds, editedServer]);

    // Combined view: drafts + decorated server slots, grouped by date
    const slotsByDate = useMemo(() => {
        const map = new Map<string, Array<StudioCalendarSlot | DraftSlot>>();
        const push = (date: string, slot: StudioCalendarSlot | DraftSlot) => {
            const arr = map.get(date) ?? [];
            arr.push(slot);
            map.set(date, arr);
        };
        for (const s of decoratedServerSlots) push(isoDate(s.scheduled_at), s);
        for (const d of draftSlots) push(isoDate(d.scheduled_at), d);

        // sort each day chronologically
        for (const arr of map.values()) {
            arr.sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
        }
        return map;
    }, [decoratedServerSlots, draftSlots]);

    const isDirty = draftSlots.length > 0 || removedServerIds.size > 0 || editedServer.size > 0;

    // ── Persist all pending changes in a batched flow ───────────
    //
    // Razex Xelite — we used to `await refresh()` after every save which
    // caused the whole grid to flash empty for ~300ms while listSlots()
    // round-tripped. Now we optimistically merge the API responses into
    // local state instead, and let the realtime subscription fix any
    // drift in the background.
    const save = useCallback(async () => {
        if (!pageId || !isDirty || isSaving) return;
        setIsSaving(true);
        setError(null);
        try {
            // Snapshot the diff up-front so concurrent edits don't slip in.
            const drafts = draftSlots;
            const edits = Array.from(editedServer.entries());
            const removals = Array.from(removedServerIds);

            // 1. Inserts (drafts → server slots)
            let insertedRows: StudioCalendarSlot[] = [];
            if (drafts.length > 0) {
                const result = await studioService.bulkSaveSlots({
                    pageId,
                    slots: drafts.map((d) => ({
                        pageId,
                        scheduled_at: d.scheduled_at,
                        content_type: d.content_type,
                        status: 'scheduled' as StudioSlotStatus,
                        caption: d.caption || null,
                        hashtags: d.hashtags,
                        asset_ids: d.asset_ids,
                        publish_mode: d.publish_mode,
                        // Keep the legacy boolean in sync for any consumers
                        // that still read it directly. Will be removed once
                        // the column is dropped.
                        auto_publish: d.publish_mode === 'auto' || d.publish_mode === 'smart',
                        source: 'manual',
                    })),
                });
                insertedRows = result.slots ?? [];
            }
            // 2. Updates (sequential — small list)
            const updatedRows: StudioCalendarSlot[] = [];
            for (const [slotId, patch] of edits) {
                const updated = await studioService.updateSlot({ slotId, ...patch });
                updatedRows.push(updated);
            }
            // 3. Deletes
            for (const slotId of removals) {
                await studioService.deleteSlot(slotId);
            }

            // 4. Optimistic merge — patch state in-place so the grid never
            //    flashes empty. We only swap rows that were actually part of
            //    this save; anything realtime delivered while we were saving
            //    keeps its place.
            setServerSlots((prev) => {
                const removedSet = new Set(removals);
                const updateMap = new Map(updatedRows.map((r) => [r.id, r]));
                let next = prev
                    .filter((s) => !removedSet.has(s.id))
                    .map((s) => updateMap.get(s.id) ?? s);
                if (insertedRows.length > 0) {
                    const existing = new Set(next.map((s) => s.id));
                    next = [...next, ...insertedRows.filter((r) => !existing.has(r.id))];
                    next.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
                }
                return next;
            });
            // Clear local diffs since they're now committed.
            setDraftSlots([]);
            setEditedServer(new Map());
            setRemovedServerIds(new Set());
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Save failed');
        } finally {
            setIsSaving(false);
        }
    }, [pageId, isDirty, isSaving, draftSlots, editedServer, removedServerIds]);

    const reset = useCallback(() => {
        setDraftSlots([]);
        setRemovedServerIds(new Set());
        setEditedServer(new Map());
    }, []);

    // ── Month nav ───────────────────────────────────────────────
    // (Currently unused by the calendar UI — kept here so the planner /
    // future month switcher can opt into navigation without rewriting state.)
    // All math is UTC-anchored to match `startOfMonth`.
    const goPrevMonth = useCallback(() => {
        setMonthStart((prev) => {
            const next = new Date(prev);
            next.setUTCMonth(next.getUTCMonth() - 1);
            return next;
        });
    }, []);
    const goNextMonth = useCallback(() => {
        setMonthStart((prev) => {
            const next = new Date(prev);
            next.setUTCMonth(next.getUTCMonth() + 1);
            return next;
        });
    }, []);
    const goToday = useCallback(() => setMonthStart(startOfMonth(new Date())), []);

    const state: CalendarLogicState = {
        monthStart,
        monthLabel: fmtMonth(monthStart),
        serverSlots: decoratedServerSlots,
        draftSlots,
        slotsByDate,
        isLoading,
        isSaving,
        isDirty,
        error,
    };

    return {
        state,
        isDraft,
        actions: {
            refresh, save, reset,
            addSlot, addManyDrafts, updateDraft, removeDraft,
            editServerSlot, removeServerSlot,
            goPrevMonth, goNextMonth, goToday,
        },
    };
}
