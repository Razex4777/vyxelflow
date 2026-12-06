/**
 * Studio · Settings — reusable Card + Row primitives.
 * ─────────────────────────────────────────────────────────────────────────
 * Single source for the section card chrome so every settings group
 * (Publishing, Calendar, AI, Notifications, Library) looks identical.
 *
 * Razex Xelite — keep dumb. No business logic.
 */

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';

interface SettingsCardProps {
    icon: LucideIcon;
    title: string;
    description?: string;
    children: ReactNode;
    delay?: number;
}

export const SettingsCard = ({
    icon: Icon,
    title,
    description,
    children,
    delay = 0,
}: SettingsCardProps) => (
    <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1], delay }}
        className="rounded-2xl border border-white/[0.06] bg-[#0d0e13]/55 overflow-hidden"
    >
        <header className="flex items-start gap-3 px-5 sm:px-6 pt-5 pb-3 border-b border-white/[0.04]">
            <div className="w-9 h-9 rounded-xl border border-white/[0.06] bg-white/[0.02] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-[#c5f04a]" strokeWidth={1.8} />
            </div>
            <div className="min-w-0 flex-1">
                <h2 className="text-[14.5px] font-semibold tracking-tight text-white">{title}</h2>
                {description && (
                    <p className="text-[12px] text-white/45 mt-0.5 leading-snug">{description}</p>
                )}
            </div>
        </header>
        <div className="px-5 sm:px-6 py-5 flex flex-col gap-5">
            {children}
        </div>
    </motion.section>
);

interface RowProps {
    label: string;
    description?: string;
    children: ReactNode;
    /** Stack vertically instead of side-by-side. Useful for long lists. */
    stacked?: boolean;
    /** Render a "Coming soon" pill next to the label and dim the row. */
    comingSoon?: boolean;
}

export const SettingsRow = ({ label, description, children, stacked = false, comingSoon = false }: RowProps) => (
    <div
        className={[
            stacked ? 'flex flex-col gap-2' : 'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5',
            comingSoon ? 'opacity-60' : '',
        ].join(' ')}
    >
        <div className="min-w-0 sm:max-w-[58%]">
            <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[13px] font-semibold text-white/85 tracking-tight">{label}</span>
                {comingSoon && (
                    <span className="inline-flex items-center px-1.5 py-[1px] rounded-full text-[9.5px] font-bold uppercase tracking-wider text-[#c5f04a] bg-[#c5f04a]/[0.08] border border-[#c5f04a]/[0.22]">
                        Soon
                    </span>
                )}
            </div>
            {description && (
                <p className="text-[11.5px] text-white/45 mt-0.5 leading-snug">{description}</p>
            )}
        </div>
        <div className={stacked ? '' : 'shrink-0'}>{children}</div>
    </div>
);

/**
 * Branded toggle — same visual language as the SlotEditorModal switch so
 * the whole Studio surface feels consistent.
 */
interface PillToggleProps {
    checked: boolean;
    onChange: (next: boolean) => void;
    disabled?: boolean;
}

export const PillToggle = ({ checked, onChange, disabled = false }: PillToggleProps) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={[
            'relative w-11 h-[24px] rounded-full transition-all duration-300 ease-out border shrink-0',
            checked
                ? 'bg-[#c5f04a] border-[#c5f04a] shadow-[0_0_18px_-4px_rgba(197,240,74,0.55)]'
                : 'bg-white/[0.06] border-white/[0.10]',
            disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
        ].join(' ')}
    >
        <span
            className={[
                'absolute top-[2px] left-[2px] w-[18px] h-[18px] rounded-full transition-all duration-300 ease-out',
                'bg-white shadow-[0_2px_6px_rgba(0,0,0,0.35)]',
                checked ? 'translate-x-[19px]' : 'translate-x-0',
            ].join(' ')}
        />
    </button>
);

/**
 * Generic segmented control — used for `default_scheduling_mode` and
 * `ai_planner_mode`. The `aria-pressed` state matches what real switches
 * do so screen-readers narrate it correctly.
 */
interface SegmentOption<V extends string> {
    value: V;
    label: string;
    icon?: LucideIcon;
    sub?: string;
}

interface SegmentedProps<V extends string> {
    value: V;
    options: SegmentOption<V>[];
    onChange: (v: V) => void;
    columns?: number;
}

export function Segmented<V extends string>({
    value,
    options,
    onChange,
    columns,
}: SegmentedProps<V>) {
    const cols = columns ?? options.length;
    return (
        <div
            className="grid gap-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
            {options.map((opt) => {
                const Icon = opt.icon;
                const active = value === opt.value;
                return (
                    <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChange(opt.value)}
                        aria-pressed={active}
                        className={[
                            'relative px-3 py-2 rounded-lg transition-all duration-200 text-left',
                            active
                                ? 'bg-[#c5f04a] text-black shadow-[0_0_18px_-6px_rgba(197,240,74,0.55)]'
                                : 'bg-transparent text-white/55 hover:text-white hover:bg-white/[0.04]',
                        ].join(' ')}
                    >
                        <div className="flex items-center gap-1.5">
                            {Icon && <Icon className="w-3.5 h-3.5" strokeWidth={active ? 2.4 : 1.8} />}
                            <span className="text-[12px] font-bold capitalize">{opt.label}</span>
                        </div>
                        {opt.sub && (
                            <span className={[
                                'block text-[10.5px] font-medium leading-tight mt-0.5',
                                active ? 'text-black/65' : 'text-white/40',
                            ].join(' ')}>
                                {opt.sub}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
