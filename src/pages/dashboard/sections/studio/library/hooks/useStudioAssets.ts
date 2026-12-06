/**
 * Studio · useStudioAssets hook
 * ─────────────────────────────────────────────────────────────────────────
 * Loads a page's asset list, polls for `analyzing` rows so the UI lights
 * up when the analyzer finishes, and queues deletions locally so the
 * global UnsavedChangesBanner can commit them as a single atomic save.
 *
 * Razex Xelite — single responsibility: data fetch + dirty-state queue.
 * The queue lives entirely in the hook so the parent only passes
 * `state` + `actions` down without owning any of the bookkeeping.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { studioService, type StudioAsset } from '../../../../../../supabase/studio';

const ANALYZE_POLL_INTERVAL_MS = 5_000;

export function useStudioAssets(pageId: string | null) {
    const [assets, setAssets] = useState<StudioAsset[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isSaving, setIsSaving] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Razex Xelite — locally-tracked deletions. The asset stays in the
    // grid (dimmed) until the user hits Save on the global banner.
    // Reset wipes the queue so deletions roll back without a network call.
    const [pendingDeleteIds, setPendingDeleteIds] = useState<Set<string>>(new Set());

    const fetchAssets = useCallback(
        async (showLoading = true) => {
            if (!pageId) {
                setAssets([]);
                return;
            }
            if (showLoading) setIsLoading(true);
            setError(null);
            try {
                const list = await studioService.listAssets(pageId);
                setAssets(list);
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load assets');
            } finally {
                if (showLoading) setIsLoading(false);
            }
        },
        [pageId],
    );

    // ── Pending delete queue API ─────────────────────────────────
    const queueDelete = useCallback((assetId: string) => {
        setPendingDeleteIds((prev) => {
            const next = new Set(prev);
            next.add(assetId);
            return next;
        });
    }, []);

    const undoDelete = useCallback((assetId: string) => {
        setPendingDeleteIds((prev) => {
            if (!prev.has(assetId)) return prev;
            const next = new Set(prev);
            next.delete(assetId);
            return next;
        });
    }, []);

    const reset = useCallback(() => {
        setPendingDeleteIds(new Set());
    }, []);

    const save = useCallback(async () => {
        if (pendingDeleteIds.size === 0) return;
        setIsSaving(true);
        setError(null);
        const ids = Array.from(pendingDeleteIds);
        const previous = assets;
        // Optimistic UI: drop them from the grid while the requests fly.
        setAssets((curr) => curr.filter((a) => !pendingDeleteIds.has(a.id)));
        try {
            const results = await Promise.allSettled(ids.map((id) => studioService.deleteAsset(id)));
            const failed = results
                .map((r, i) => (r.status === 'rejected' ? ids[i] : null))
                .filter((id): id is string => !!id);
            if (failed.length === 0) {
                setPendingDeleteIds(new Set());
            } else {
                // Restore failed rows + keep them in the queue so the banner
                // stays dirty and the user can retry.
                const failedSet = new Set(failed);
                setAssets(previous.filter((a) => failedSet.has(a.id) || !pendingDeleteIds.has(a.id)));
                setPendingDeleteIds(failedSet);
                setError(`Failed to delete ${failed.length} asset${failed.length === 1 ? '' : 's'}.`);
            }
        } catch (err) {
            // Catch-all rollback for unexpected errors.
            setAssets(previous);
            setError(err instanceof Error ? err.message : 'Save failed');
        } finally {
            setIsSaving(false);
        }
    }, [pendingDeleteIds, assets]);

    // ── Initial load ──────────────────────────────────────────────
    useEffect(() => {
        fetchAssets(true);
    }, [fetchAssets]);

    // ── Reset queued deletes when the active page changes ────────
    useEffect(() => {
        setPendingDeleteIds(new Set());
    }, [pageId]);

    // ── Track whether any asset is `analyzing` so polling doesn't churn.
    const hasPendingRef = useRef(false);
    useEffect(() => {
        hasPendingRef.current = assets.some((a) => a.status === 'analyzing');
    }, [assets]);

    // ── Poll while any asset is `analyzing` ───────────────────────
    useEffect(() => {
        if (!pageId) {
            if (pollTimerRef.current) {
                clearInterval(pollTimerRef.current);
                pollTimerRef.current = null;
            }
            return;
        }

        pollTimerRef.current = setInterval(() => {
            if (hasPendingRef.current) {
                fetchAssets(false);
            }
        }, ANALYZE_POLL_INTERVAL_MS);

        return () => {
            if (pollTimerRef.current) {
                clearInterval(pollTimerRef.current);
                pollTimerRef.current = null;
            }
        };
    }, [pageId, fetchAssets]);

    const isDirty = pendingDeleteIds.size > 0;
    const pendingDeleteCount = pendingDeleteIds.size;

    // Memoize the array view of pending ids for components that only
    // care about whether a specific asset is pending.
    const pendingDeleteSet = useMemo(() => pendingDeleteIds, [pendingDeleteIds]);

    return {
        assets,
        isLoading,
        isSaving,
        isDirty,
        pendingDeleteCount,
        pendingDeleteIds: pendingDeleteSet,
        error,
        refresh: () => fetchAssets(false),
        queueDelete,
        undoDelete,
        save,
        reset,
    };
}
