/**
 * ProtocolFilterBar.tsx
 * Status pills, category chips, sort dropdown, and clear-all button
 * for the Protocols Hub — mirrors the Tools ToolsOverview filter bar.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { ProtocolSortDropdown, type ProtocolSortBy } from './ProtocolSortDropdown';

/* ── Types ────────────────────────────────────────── */

export type ProtocolStatusFilter = 'all' | 'active' | 'inactive';

export type ProtocolCategory = 'security' | 'engagement' | 'communication';

export const CATEGORY_CONFIG: Record<ProtocolCategory, { label: string; emoji: string }> = {
    security:      { label: 'Security',      emoji: '🛡️' },
    engagement:    { label: 'Engagement',    emoji: '⚡' },
    communication: { label: 'Communication', emoji: '💬' },
};

/** Maps protocol key → category */
export const PROTOCOL_CATEGORIES: Record<string, ProtocolCategory> = {
    'urgence':           'security',
    'anti-spam':         'security',
    'engagement':        'engagement',
    'anticipatory-soul': 'engagement',
    'comment-bridge':    'communication',
};

const STATUS_OPTIONS: { value: ProtocolStatusFilter; label: string; dot: string }[] = [
    { value: 'all',      label: 'All',      dot: 'bg-neutral-400' },
    { value: 'active',   label: 'Active',   dot: 'bg-emerald-400' },
    { value: 'inactive', label: 'Inactive', dot: 'bg-neutral-600' },
];

/* ── Component ───────────────────────────────────── */

interface ProtocolFilterBarProps {
    statusFilter: ProtocolStatusFilter;
    onStatusChange: (v: ProtocolStatusFilter) => void;
    statusCounts: Record<ProtocolStatusFilter, number>;
    selectedCategories: Set<ProtocolCategory>;
    onToggleCategory: (cat: ProtocolCategory) => void;
    availableCategories: ProtocolCategory[];
    sortBy: ProtocolSortBy;
    onSortChange: (v: ProtocolSortBy) => void;
    activeFilterCount: number;
    onClearAll: () => void;
}

export const ProtocolFilterBar = ({
    statusFilter,
    onStatusChange,
    statusCounts,
    selectedCategories,
    onToggleCategory,
    availableCategories,
    sortBy,
    onSortChange,
    activeFilterCount,
    onClearAll,
}: ProtocolFilterBarProps) => (
    <div className="space-y-3">
        {/* Row 1: Status pills + Sort dropdown */}
        <div className="flex items-center justify-between gap-3">
            {/* Status pills */}
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
                {STATUS_OPTIONS.map(opt => {
                    const isActive = statusFilter === opt.value;
                    const count = statusCounts[opt.value];
                    return (
                        <button
                            key={opt.value}
                            onClick={() => onStatusChange(opt.value)}
                            className={cn(
                                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider transition-all duration-200 border whitespace-nowrap',
                                isActive
                                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                                    : 'bg-white/[0.03] text-neutral-500 border-white/[0.06] hover:bg-white/[0.06] hover:text-neutral-300'
                            )}
                        >
                            <span className={cn(
                                'w-1.5 h-1.5 rounded-full flex-shrink-0',
                                isActive ? opt.dot : 'bg-neutral-700'
                            )} />
                            {opt.label}
                            <span className={cn(
                                'min-w-[16px] px-1 rounded text-[9px] font-semibold tabular-nums text-center',
                                isActive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.04] text-neutral-600'
                            )}>
                                {count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Sort dropdown + Clear All */}
            <div className="flex items-center gap-2 flex-shrink-0">
                <ProtocolSortDropdown value={sortBy} onChange={onSortChange} />

                <AnimatePresence>
                    {activeFilterCount > 0 && (
                        <motion.button
                            initial={{ opacity: 0, scale: 0.8, width: 0 }}
                            animate={{ opacity: 1, scale: 1, width: 'auto' }}
                            exit={{ opacity: 0, scale: 0.8, width: 0 }}
                            onClick={onClearAll}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold text-neutral-400 border border-white/[0.06] hover:bg-white/[0.04] transition-all whitespace-nowrap"
                        >
                            <X className="w-3 h-3" />
                            Clear
                        </motion.button>
                    )}
                </AnimatePresence>
            </div>
        </div>

        {/* Row 2: Category chips */}
        {availableCategories.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
                {availableCategories.map(cat => {
                    const cfg = CATEGORY_CONFIG[cat];
                    const isSelected = selectedCategories.has(cat);
                    return (
                        <button
                            key={cat}
                            onClick={() => onToggleCategory(cat)}
                            className={cn(
                                'flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all duration-200 border whitespace-nowrap',
                                isSelected
                                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                                    : 'bg-white/[0.02] text-neutral-500 border-white/[0.05] hover:bg-white/[0.05] hover:text-neutral-400'
                            )}
                        >
                            <span className="text-xs">{cfg.emoji}</span>
                            {cfg.label}
                        </button>
                    );
                })}
            </div>
        )}
    </div>
);
