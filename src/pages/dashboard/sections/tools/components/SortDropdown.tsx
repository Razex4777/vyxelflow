/**
 * SortDropdown — Leverages the global Select component for consistent shadcn-style
 * dropdown with expand/collapse animations, rounded corners, and a premium feel.
 */

import { ArrowUpDown } from 'lucide-react';
import { Select, type SelectOption } from '../../../../../global/components/ui/Select';

export type SortBy = 'name' | 'most_tools' | 'recently_added' | 'active_first';

const SORT_OPTIONS: SelectOption[] = [
    { value: 'name', label: 'Name (A→Z)', icon: <span className="text-[10px]">🔤</span> },
    { value: 'most_tools', label: 'Most Tools', icon: <span className="text-[10px]">📦</span> },
    { value: 'recently_added', label: 'Recently Added', icon: <span className="text-[10px]">🕐</span> },
    { value: 'active_first', label: 'Active First', icon: <span className="text-[10px]">⚡</span> },
];

interface SortDropdownProps {
    value: SortBy;
    onChange: (v: SortBy) => void;
}

export const SortDropdown = ({ value, onChange }: SortDropdownProps) => {
    return (
        <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-neutral-500 text-[10px] font-bold uppercase tracking-wider shrink-0">
                <ArrowUpDown className="w-3 h-3" />
                <span className="hidden sm:inline">Sort</span>
            </div>
            <Select
                options={SORT_OPTIONS}
                value={value}
                onChange={(v) => onChange(v as SortBy)}
                placeholder="Sort by..."
                className="w-[170px]"
            />
        </div>
    );
};
