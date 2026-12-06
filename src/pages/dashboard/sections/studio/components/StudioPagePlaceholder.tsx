/**
 * StudioPagePlaceholder — sleek "coming soon" frame for Studio sections.
 * ─────────────────────────────────────────────────────────────────────────
 * Used during Phase 0/1 to give each Studio section a real route + visible
 * scaffold while the feature itself is built out. Shows:
 *   - section icon + title
 *   - the upcoming feature highlights as bullets
 *   - a soft "build status" pill so the user knows where we are
 *
 * Razex Xelite — keep this file <250 lines. Pure render component.
 */

import { motion } from 'framer-motion';
import { Sparkles, type LucideIcon } from 'lucide-react';
import { cn } from '../../../../../utils/cn';

export interface StudioPagePlaceholderProps {
    icon: LucideIcon;
    title: string;
    subtitle: string;
    description: string;
    features: Array<{ label: string; detail?: string }>;
    statusLabel?: string;
    statusTone?: 'building' | 'planned' | 'beta';
    /** Optional secondary action (e.g. "Read the spec"). */
    cta?: { label: string; onClick: () => void };
}

const STATUS_STYLES: Record<NonNullable<StudioPagePlaceholderProps['statusTone']>, string> = {
    building: 'bg-[#c5f04a]/[0.08] border-[#c5f04a]/[0.20] text-[#c5f04a]',
    planned: 'bg-blue-500/[0.08] border-blue-400/[0.20] text-blue-300',
    beta: 'bg-orange-500/[0.08] border-orange-400/[0.20] text-orange-300',
};

export const StudioPagePlaceholder = ({
    icon: Icon,
    title,
    subtitle,
    description,
    features,
    statusLabel = 'Phase 0 · Foundation',
    statusTone = 'building',
    cta,
}: StudioPagePlaceholderProps) => {
    return (
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12" dir="ltr">
            {/* ── Header ───────────────────────────────────────────────── */}
            <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-start gap-4 mb-10"
            >
                <div className="relative shrink-0 w-12 h-12 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#1d1e26] to-[#0a0b0f] flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#c5f04a]" strokeWidth={1.6} />
                    <div className="absolute -inset-px rounded-2xl pointer-events-none bg-gradient-to-br from-white/[0.06] to-transparent" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-white">
                            {title}
                        </h1>
                        <span
                            className={cn(
                                'inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border',
                                STATUS_STYLES[statusTone],
                            )}
                        >
                            <Sparkles className="w-3 h-3" />
                            {statusLabel}
                        </span>
                    </div>
                    <p className="text-[13.5px] text-white/55 font-medium">{subtitle}</p>
                </div>
            </motion.div>

            {/* ── Description card ─────────────────────────────────────── */}
            <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="relative rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#15161c] to-[#0a0b0f] p-6 sm:p-8 mb-6 overflow-hidden"
            >
                {/* Decorative noise */}
                <div className="absolute inset-0 pointer-events-none opacity-[0.04] bg-[radial-gradient(circle_at_30%_20%,_white,_transparent_60%)]" />
                <p className="relative text-[14.5px] leading-relaxed text-white/75 max-w-2xl">
                    {description}
                </p>
                {cta && (
                    <button
                        onClick={cta.onClick}
                        className="relative mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] hover:border-white/[0.14] transition-colors text-[12.5px] font-semibold text-white"
                    >
                        {cta.label}
                    </button>
                )}
            </motion.div>

            {/* ── Feature list ─────────────────────────────────────────── */}
            <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-2xl border border-white/[0.06] bg-[#0d0e13]/60 backdrop-blur-sm overflow-hidden"
            >
                <div className="px-6 py-4 border-b border-white/[0.04] flex items-center justify-between">
                    <h2 className="text-[12.5px] font-bold uppercase tracking-widest text-white/45">
                        What's coming
                    </h2>
                    <span className="text-[11px] font-semibold text-white/35">
                        {features.length} feature{features.length === 1 ? '' : 's'}
                    </span>
                </div>
                <ul className="divide-y divide-white/[0.04]">
                    {features.map((feature, idx) => (
                        <li
                            key={feature.label}
                            className="px-6 py-4 flex items-start gap-4 group hover:bg-white/[0.015] transition-colors"
                        >
                            <span className="shrink-0 w-7 h-7 rounded-full bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-[11px] font-bold text-white/55 group-hover:text-[#c5f04a] group-hover:border-[#c5f04a]/[0.30] transition-colors">
                                {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="text-[13.5px] font-semibold text-white tracking-tight">
                                    {feature.label}
                                </div>
                                {feature.detail && (
                                    <div className="text-[12.5px] text-white/50 mt-0.5 leading-relaxed">
                                        {feature.detail}
                                    </div>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            </motion.div>

            {/* ── Footnote ─────────────────────────────────────────────── */}
            <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.25, duration: 0.6 }}
                className="mt-8 text-[12px] text-white/35 text-center"
            >
                Studio is shipping incrementally · check{' '}
                <code className="font-mono text-white/55">docs/studio-content-engine-plan.md</code>{' '}
                for the full roadmap
            </motion.p>
        </div>
    );
};

export default StudioPagePlaceholder;
