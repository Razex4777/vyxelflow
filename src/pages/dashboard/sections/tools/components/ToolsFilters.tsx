/**
 * ToolsFilters — Search + Status + Sort filters for the legacy tools route.
 * Uses the global Select component for consistent shadcn-style dropdowns
 * with animated expand/collapse, rounded corners, and keyboard navigation.
 */

import { Search, Filter, SortDesc } from 'lucide-react';
import { Select, type SelectOption } from '../../../../../global/components/ui/Select';
import type { StatusFilter, SortBy } from '../types';

// ── Option definitions ─────────────────────────────────────────────────────

const STATUS_OPTIONS: SelectOption[] = [
    { value: 'all', label: 'All Status', icon: <Filter className="w-3 h-3" /> },
    { value: 'enabled', label: 'Enabled', icon: <div className="w-2 h-2 rounded-full bg-emerald-400" /> },
    { value: 'disabled', label: 'Disabled', icon: <div className="w-2 h-2 rounded-full bg-neutral-500" /> },
];

const SORT_OPTIONS: SelectOption[] = [
    { value: 'name', label: 'Sort: Name', icon: <SortDesc className="w-3 h-3" /> },
    { value: 'status', label: 'Sort: Status', icon: <SortDesc className="w-3 h-3" /> },
    { value: 'tools', label: 'Sort: Tool Count', icon: <SortDesc className="w-3 h-3" /> },
];

// ── Component ───────────────────────────────────────────────────────────────

interface ToolsFiltersProps {
    searchQuery: string;
    onSearchChange: (value: string) => void;
    statusFilter: StatusFilter;
    onStatusFilterChange: (value: StatusFilter) => void;
    sortBy: SortBy;
    onSortByChange: (value: SortBy) => void;
}

export function ToolsFilters({
    searchQuery,
    onSearchChange,
    statusFilter,
    onStatusFilterChange,
    sortBy,
    onSortByChange
}: ToolsFiltersProps) {
    return (
        <div className="flex flex-col sm:flex-row gap-4 mb-6 pt-4 border-t border-white/[0.06]">
            {/* Search Input */}
            <div className="flex-1 relative group">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Search className="h-4 w-4 text-neutral-500 group-focus-within:text-emerald-500/80 transition-colors" />
                </div>
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search tools..."
                    className="block w-full pl-10 pr-3 py-2.5 bg-neutral-950/40 border border-neutral-800/50 rounded-lg text-sm text-neutral-200 placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-700/40 focus:border-neutral-700/60 focus:bg-neutral-900/60 backdrop-blur-sm transition-all duration-200"
                />
            </div>

            {/* Filters Row */}
            <div className="flex flex-row gap-3">
                {/* Status Filter */}
                <Select
                    options={STATUS_OPTIONS}
                    value={statusFilter}
                    onChange={(v) => onStatusFilterChange(v as StatusFilter)}
                    placeholder="All Status"
                    className="w-[150px]"
                />

                {/* Sort By */}
                <Select
                    options={SORT_OPTIONS}
                    value={sortBy}
                    onChange={(v) => onSortByChange(v as SortBy)}
                    placeholder="Sort by..."
                    className="w-[170px]"
                />
            </div>
        </div>
    );
}
