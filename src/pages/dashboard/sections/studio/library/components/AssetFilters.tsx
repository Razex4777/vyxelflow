/**
 * Studio · Asset Filters
 * ─────────────────────────────────────────────────────────────────────────
 * Pill row + search box. Keeps state up in the parent so the URL can later
 * become deep-linkable. Render-only.
 *
 * Razex Xelite.
 */

import { Search } from 'lucide-react';
import type { StudioAsset } from '../../../../../../supabase/studio';

export type AssetFilter = 'all' | StudioAsset['type'];

const FILTERS: Array<{ value: AssetFilter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'image', label: 'Images' },
    { value: 'video', label: 'Videos' },
    { value: 'audio', label: 'Audio' },
    { value: 'document', label: 'Documents' },
    { value: 'text', label: 'Text' },
    { value: 'link', label: 'Links' },
    { value: 'hashtag_set', label: 'Hashtag sets' },
];

interface AssetFiltersProps {
    active: AssetFilter;
    onChange: (filter: AssetFilter) => void;
    search: string;
    onSearchChange: (value: string) => void;
    counts: Partial<Record<AssetFilter, number>>;
}

export const AssetFilters = ({ active, onChange, search, onSearchChange, counts }: AssetFiltersProps) => {
    return (
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-5">
            {/* Search */}
            <div className="relative flex-1 lg:max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/35 pointer-events-none" />
                <input
                    type="search"
                    value={search}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search title, description, or tags…"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] focus:bg-white/[0.04] focus:border-white/[0.14] outline-none text-[13px] text-white placeholder:text-white/30 transition-colors"
                />
            </div>

            {/* Filter pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-custom -mx-1 px-1">
                {FILTERS.map((f) => {
                    const isActive = active === f.value;
                    const count = counts[f.value] ?? 0;
                    return (
                        <button
                            key={f.value}
                            onClick={() => onChange(f.value)}
                            className={[
                                'shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors border',
                                isActive
                                    ? 'bg-white text-black border-white shadow-sm'
                                    : 'bg-white/[0.02] text-white/65 border-white/[0.06] hover:bg-white/[0.05] hover:text-white/85',
                            ].join(' ')}
                        >
                            {f.label}
                            {count > 0 && (
                                <span
                                    className={[
                                        'inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full px-1 text-[10.5px] font-bold',
                                        isActive ? 'bg-black/15 text-black' : 'bg-white/[0.06] text-white/55',
                                    ].join(' ')}
                                >
                                    {count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
