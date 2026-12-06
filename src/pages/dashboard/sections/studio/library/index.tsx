/**
 * Studio · Asset Library — central content vault.
 * ─────────────────────────────────────────────────────────────────────────
 * The user's pool of everything Studio can use to build posts:
 *   - videos / images / audio / documents (Supabase Storage)
 *   - text snippets, links, hashtag sets (inline rows)
 *
 * Add flow:
 *   1. Click "+ Add asset" → AddAssetMenu modal with 4 cards
 *   2. Pick "Upload media" → triggers hidden file input
 *      Pick "Text / Link / Hashtag set" → opens TextAssetModal at the right tab
 *   3. Or just drag files anywhere on the page → GlobalDropOverlay handles it
 *
 * Uploads surface in a floating bottom-right `UploadProgressDrawer`.
 *
 * Razex Xelite — orchestration only. Pieces live in `./components/`,
 * `./hooks/`.
 */

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { usePage } from '../../../../../global/contexts/PageContext';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { useUnsavedChanges } from '../../../../../global';
import { NoPagesState } from '../../ai-settings/components/NoPagesState';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import { LibraryHeader } from './components/LibraryHeader';
import { AddAssetMenu, type AddAssetChoice } from './components/AddAssetMenu';
import { GlobalDropOverlay } from './components/GlobalDropOverlay';
import { UploadProgressDrawer } from './components/UploadProgressDrawer';
import { AssetFilters, type AssetFilter } from './components/AssetFilters';
import { AssetGrid } from './components/AssetGrid';
import { TextAssetModal, type TextAssetTab } from './components/TextAssetModal';
import { useStudioAssets } from './hooks/useStudioAssets';
import { useUploadQueue } from './hooks/useUploadQueue';
import { studioService, type StudioAsset } from '../../../../../supabase/studio';

const ACCEPTED_FILES = 'image/*,video/*,audio/*,application/pdf,.pdf,.doc,.docx,.txt';

const StudioLibrary = () => {
    const { selectedPageId, pages, isLoading: pagesLoading } = usePage();
    const {
        assets,
        isLoading,
        isSaving,
        isDirty,
        pendingDeleteIds,
        pendingDeleteCount,
        error,
        refresh,
        queueDelete,
        undoDelete,
        save,
        reset,
    } = useStudioAssets(selectedPageId);
    const { error: toastError, success, info } = useToast();
    const { setUnsavedChanges, clearAll } = useUnsavedChanges();
    const [isScanning, setIsScanning] = useState(false);

    const handleScan = useCallback(async () => {
        if (!selectedPageId || isScanning) return;
        setIsScanning(true);
        info('Reading recent posts from your Facebook page…');
        try {
            const result = await studioService.scanFbPage({ pageId: selectedPageId, limit: 25 });
            const s = result.summary;
            if (s.imported === 0 && s.skippedDuplicates === 0) {
                toastError(result.message || 'No posts returned by Facebook.');
                return;
            }
            const parts: string[] = [];
            if (s.imagesImported) parts.push(`${s.imagesImported} image${s.imagesImported === 1 ? '' : 's'}`);
            if (s.videosImported) parts.push(`${s.videosImported} video${s.videosImported === 1 ? '' : 's'}`);
            if (s.textsImported) parts.push(`${s.textsImported} text post${s.textsImported === 1 ? '' : 's'}`);
            const head = parts.length ? `Imported ${parts.join(' + ')}` : 'No new posts';
            const skipped = s.skippedDuplicates ? ` · skipped ${s.skippedDuplicates} already in your library` : '';
            success(`${head}${skipped}.`);
            refresh();
        } catch (err) {
            toastError(err instanceof Error ? err.message : 'Scan failed');
        } finally {
            setIsScanning(false);
        }
    }, [selectedPageId, isScanning, info, success, toastError, refresh]);

    // ── Publish dirty state to the global UnsavedChangesBanner ─────
    useEffect(() => {
        setUnsavedChanges({
            isDirty,
            isSaving,
            onSave: async () => {
                await save();
                if (pendingDeleteCount > 0) {
                    success(`${pendingDeleteCount} asset${pendingDeleteCount === 1 ? '' : 's'} removed.`);
                }
            },
            onReset: reset,
        });
    }, [isDirty, isSaving, pendingDeleteCount, save, reset, setUnsavedChanges, success]);

    useEffect(() => () => clearAll(), [clearAll]);

    const [filter, setFilter] = useState<AssetFilter>('all');
    const [search, setSearch] = useState('');
    const [menuOpen, setMenuOpen] = useState(false);
    const [textModal, setTextModal] = useState<{ open: boolean; tab: TextAssetTab }>({
        open: false,
        tab: 'text',
    });
    const fileInputRef = useRef<HTMLInputElement>(null);

    // ── Upload queue (global drop + file picker share this) ───────
    const { jobs, enqueue, dismiss } = useUploadQueue({
        pageId: selectedPageId,
        onUploaded: () => refresh(),
        onError: (msg) => {
            // Razex Xelite — was console-only. Surfacing to the toast
            // surface so the user actually knows their upload didn't take.
            console.warn('[StudioLibrary] upload error', msg);
            toastError(`Upload failed — ${msg}`);
        },
    });

    const handleGlobalFiles = useCallback((files: File[]) => enqueue(files), [enqueue]);

    // ── Derived: filtered & searched list + per-filter counts ─────
    const counts = useMemo(() => {
        const c: Partial<Record<AssetFilter, number>> = { all: assets.length };
        for (const a of assets) {
            const t = a.type as AssetFilter;
            c[t] = (c[t] ?? 0) + 1;
        }
        return c;
    }, [assets]);

    const filtered = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return assets.filter((a) => {
            if (filter !== 'all' && a.type !== filter) return false;
            if (!needle) return true;
            const haystack = [
                a.title,
                a.description,
                a.ai_summary,
                a.content,
                a.link_url,
                ...(a.topic ?? []),
                ...(a.tone ?? []),
                ...(a.hashtags ?? []),
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(needle);
        });
    }, [assets, filter, search]);

    // ── Page gate ─────────────────────────────────────────────────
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

    // ── Add menu pick handler ─────────────────────────────────────
    const handlePickFromMenu = (choice: AddAssetChoice) => {
        setMenuOpen(false);
        if (choice === 'media') {
            // Delay so the modal exit animation feels natural before the
            // native file picker opens.
            setTimeout(() => fileInputRef.current?.click(), 150);
        } else {
            setTextModal({ open: true, tab: choice });
        }
    };

    return (
        <div className="w-full pb-32 px-4 sm:px-6 lg:px-8" dir="ltr">
            <div className="max-w-[1400px] mx-auto">
                <LibraryHeader
                    assetCount={assets.length}
                    onAddClick={() => setMenuOpen(true)}
                    onScanClick={handleScan}
                    isScanning={isScanning}
                    canScan={!!selectedPageId}
                />

                {error && (
                    <div className="mb-5 px-3 py-2.5 rounded-xl border border-red-400/[0.20] bg-red-500/[0.06] text-red-200 text-[12.5px]">
                        {error}
                    </div>
                )}

                <AssetFilters
                    active={filter}
                    onChange={setFilter}
                    search={search}
                    onSearchChange={setSearch}
                    counts={counts as Partial<Record<AssetFilter, number>>}
                />

                <AssetGrid
                    assets={filtered as StudioAsset[]}
                    pendingDeleteIds={pendingDeleteIds}
                    onDelete={queueDelete}
                    onUndoDelete={undoDelete}
                    isLoading={isLoading}
                />
            </div>

            {/* ── Hidden picker triggered by the "Upload media" choice ── */}
            <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_FILES}
                className="hidden"
                onChange={(e) => {
                    if (e.target.files?.length) {
                        enqueue(e.target.files);
                        // Reset so picking the same file twice still triggers `onChange`.
                        e.target.value = '';
                    }
                }}
            />

            {/* ── Modals + overlays ──────────────────────────────────── */}
            <AddAssetMenu
                isOpen={menuOpen}
                onClose={() => setMenuOpen(false)}
                onPick={handlePickFromMenu}
            />

            <TextAssetModal
                pageId={selectedPageId}
                isOpen={textModal.open}
                initialTab={textModal.tab}
                onClose={() => setTextModal({ open: false, tab: 'text' })}
                onCreated={refresh}
            />

            <GlobalDropOverlay onFiles={handleGlobalFiles} />

            <UploadProgressDrawer jobs={jobs} onDismiss={dismiss} />
        </div>
    );
};

export default StudioLibrary;
