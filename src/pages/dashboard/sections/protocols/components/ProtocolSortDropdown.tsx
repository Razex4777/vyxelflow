/**
 * ProtocolSortDropdown.tsx
 * Sort dropdown for the Protocols Hub — mirrors the Tools SortDropdown style.
 */

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check, ArrowUpDown } from 'lucide-react';
import { cn } from '../../../../../utils/cn';

/* ── Types ────────────────────────────────────────── */

export type ProtocolSortBy = 'default' | 'name' | 'active_first' | 'recently_updated';

export const PROTOCOL_SORT_OPTIONS: { value: ProtocolSortBy; label: string }[] = [
    { value: 'default', label: 'Default Order' },
    { value: 'name', label: 'Name (A→Z)' },
    { value: 'active_first', label: 'Active First' },
    { value: 'recently_updated', label: 'Recently Updated' },
];

/* ── Component ───────────────────────────────────── */

interface ProtocolSortDropdownProps {
    value: ProtocolSortBy;
    onChange: (v: ProtocolSortBy) => void;
}

export const ProtocolSortDropdown = ({ value, onChange }: ProtocolSortDropdownProps) => {
    const [open, setOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const selectedLabel = PROTOCOL_SORT_OPTIONS.find(o => o.value === value)?.label ?? 'Sort';

    useEffect(() => {
        if (!open) return;
        const handleClick = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleClick);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleClick);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [open]);

    return (
        <div ref={dropdownRef} className="relative">
            <button
                onClick={() => setOpen(prev => !prev)}
                className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider transition-all duration-200 border cursor-pointer',
                    open
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                        : 'bg-white/[0.03] text-neutral-400 border-white/[0.06] hover:bg-white/[0.06] hover:text-neutral-300'
                )}
            >
                <ArrowUpDown className="w-3 h-3" />
                <span className="hidden sm:inline">{selectedLabel}</span>
                <span className="sm:hidden">Sort</span>
                <ChevronDown className={cn(
                    'w-3 h-3 transition-transform duration-200',
                    open && 'rotate-180'
                )} />
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, y: -4, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.95 }}
                        transition={{ duration: 0.15, ease: 'easeOut' }}
                        className="absolute right-0 top-full mt-1.5 z-50 min-w-[180px] py-1.5 rounded-lg border bg-neutral-950/95 border-neutral-800/50 backdrop-blur-xl shadow-xl"
                    >
                        {PROTOCOL_SORT_OPTIONS.map(opt => {
                            const isSelected = value === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    onClick={() => {
                                        onChange(opt.value);
                                        setOpen(false);
                                    }}
                                    className={cn(
                                        'w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-medium tracking-wide transition-all duration-150',
                                        isSelected
                                            ? 'text-emerald-400 bg-emerald-500/10'
                                            : 'text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.05]'
                                    )}
                                >
                                    <div className={cn(
                                        'w-4 h-4 rounded-md flex items-center justify-center border transition-all',
                                        isSelected
                                            ? 'border-emerald-500/40 bg-emerald-500/15'
                                            : 'border-white/[0.08] bg-white/[0.02]'
                                    )}>
                                        {isSelected && <Check className="w-2.5 h-2.5 text-emerald-400" />}
                                    </div>
                                    {opt.label}
                                </button>
                            );
                        })}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};
