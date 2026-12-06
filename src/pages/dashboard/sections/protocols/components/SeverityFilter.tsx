/**
 * SeverityFilter.tsx
 * Reusable severity filter pills for protocol Logs views.
 * Filters: All | Info | Low | Moderate | High
 */

import { cn } from '../../../../../utils/cn';

/* ── Types ────────────────────────────────────────── */

export type SeverityLevel = 'all' | 'info' | 'low' | 'moderate' | 'high';

interface SeverityOption {
    value: SeverityLevel;
    label: string;
    dot: string;       // Tailwind color for dot
    activeBg: string;  // Tailwind classes when selected
}

const SEVERITY_OPTIONS: SeverityOption[] = [
    { value: 'all',      label: 'All',      dot: 'bg-neutral-400', activeBg: 'bg-white/[0.08] text-white border-white/[0.15]' },
    { value: 'info',     label: 'Info',     dot: 'bg-emerald-400', activeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25' },
    { value: 'low',      label: 'Low',      dot: 'bg-blue-400',   activeBg: 'bg-blue-500/10 text-blue-400 border-blue-500/25' },
    { value: 'moderate', label: 'Moderate', dot: 'bg-amber-400',  activeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/25' },
    { value: 'high',     label: 'High',     dot: 'bg-red-400',    activeBg: 'bg-red-500/10 text-red-400 border-red-500/25' },
];

/* ── Component ───────────────────────────────────── */

interface SeverityFilterProps {
    value: SeverityLevel;
    onChange: (v: SeverityLevel) => void;
    /** Count per severity (optional — shows badge if provided) */
    counts?: Partial<Record<SeverityLevel, number>>;
}

export const SeverityFilter = ({ value, onChange, counts }: SeverityFilterProps) => (
    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
        {SEVERITY_OPTIONS.map(opt => {
            const isActive = value === opt.value;
            const count = counts?.[opt.value];
            return (
                <button
                    key={opt.value}
                    onClick={() => onChange(opt.value)}
                    className={cn(
                        'flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all duration-200 border whitespace-nowrap',
                        isActive
                            ? opt.activeBg
                            : 'bg-white/[0.02] text-neutral-500 border-white/[0.05] hover:bg-white/[0.05] hover:text-neutral-400'
                    )}
                >
                    <span className={cn(
                        'w-1.5 h-1.5 rounded-full flex-shrink-0',
                        isActive ? opt.dot : 'bg-neutral-700'
                    )} />
                    {opt.label}
                    {count !== undefined && count > 0 && (
                        <span className={cn(
                            'ml-0.5 min-w-[16px] px-1 py-0 rounded text-[9px] font-bold tabular-nums text-center',
                            isActive ? 'bg-white/[0.1]' : 'bg-white/[0.04] text-neutral-600'
                        )}>
                            {count}
                        </span>
                    )}
                </button>
            );
        })}
    </div>
);

/** Helper to count severities from a log array */
export function countSeverities(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    logs: any[],
    field: string = 'severity',
): Record<SeverityLevel, number> {
    const counts: Record<SeverityLevel, number> = { all: logs.length, info: 0, low: 0, moderate: 0, high: 0 };
    for (const log of logs) {
        const sev = log[field] as string;
        if (sev in counts) counts[sev as SeverityLevel]++;
    }
    return counts;
}
