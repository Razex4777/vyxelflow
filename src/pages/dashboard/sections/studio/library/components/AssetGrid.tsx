/**
 * Studio · Asset Grid
 * ─────────────────────────────────────────────────────────────────────────
 * Displays a responsive grid of `AssetCard`s. Renders an empty state when
 * the user hasn't uploaded anything yet. Forwards the pending-delete set
 * down so each card can dim itself + flip the trash button to "Undo".
 *
 * Razex Xelite — render only.
 */

import { Sparkles } from 'lucide-react';
import { AssetCard } from './AssetCard';
import type { StudioAsset } from '../../../../../../supabase/studio';

interface AssetGridProps {
    assets: StudioAsset[];
    pendingDeleteIds: Set<string>;
    onDelete: (id: string) => void;
    onUndoDelete: (id: string) => void;
    isLoading?: boolean;
}

export const AssetGrid = ({
    assets,
    pendingDeleteIds,
    onDelete,
    onUndoDelete,
    isLoading,
}: AssetGridProps) => {
    if (isLoading && assets.length === 0) {
        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {[...Array(8)].map((_, i) => (
                    <div
                        key={i}
                        className="rounded-2xl border border-white/[0.04] bg-[#0d0e13]/60 overflow-hidden animate-pulse"
                    >
                        <div className="aspect-[4/3] bg-white/[0.02]" />
                        <div className="p-4 space-y-2">
                            <div className="h-3 w-1/3 rounded bg-white/[0.04]" />
                            <div className="h-3.5 w-3/4 rounded bg-white/[0.06]" />
                            <div className="h-3 w-1/2 rounded bg-white/[0.03]" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (assets.length === 0) {
        return (
            <div className="rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.01] py-12 px-6 text-center">
                <div className="inline-flex w-12 h-12 rounded-full bg-orange-300/[0.10] border border-orange-300/[0.20] items-center justify-center mb-3">
                    <Sparkles className="w-5 h-5 text-orange-200" />
                </div>
                <h3 className="text-[14.5px] font-semibold text-white mb-1">Your library is empty</h3>
                <p className="text-[12.5px] text-white/55 max-w-sm mx-auto">
                    Upload videos, images, or PDFs — or jot down captions and hashtag sets — and Studio will plan a month of posts from them.
                </p>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {assets.map((asset) => (
                <AssetCard
                    key={asset.id}
                    asset={asset}
                    isPendingDelete={pendingDeleteIds.has(asset.id)}
                    onDelete={onDelete}
                    onUndoDelete={onUndoDelete}
                />
            ))}
        </div>
    );
};
