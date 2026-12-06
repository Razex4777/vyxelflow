/**
 * Studio · Calendar header — current-month label + AI plan trigger.
 * ─────────────────────────────────────────────────────────────────────────
 * Razex Xelite — render-only. Month nav was removed; the calendar always
 * shows the current month.
 */

import { motion } from 'framer-motion';
import { Calendar as CalendarIcon, Loader2, Sparkles } from 'lucide-react';

interface CalendarHeaderProps {
    monthLabel: string;
    /** Wired in Phase 4. Pass `undefined` to disable the button. */
    onGenerateAiPlan?: () => void;
    /** True while the planner call is in flight. */
    isPlanning?: boolean;
}

export const CalendarHeader = ({
    monthLabel,
    onGenerateAiPlan,
    isPlanning = false,
}: CalendarHeaderProps) => {
    const buttonDisabled = !onGenerateAiPlan || isPlanning;

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col sm:flex-row sm:items-center gap-4 pt-6 pb-5"
        >
            <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="w-12 h-12 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#1d1e26] to-[#0a0b0f] flex items-center justify-center shrink-0">
                    <CalendarIcon className="w-5 h-5 text-[#c5f04a]" strokeWidth={1.6} />
                </div>
                <div className="min-w-0 flex-1">
                    <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-white">
                        Content Calendar
                    </h1>
                    <p className="text-[12.5px] text-white/45 font-medium">
                        Plan, generate, and publish your month — manual edits or one-click AI Monthly Plan
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2">
                <div className="text-[14px] font-semibold text-white tabular-nums px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.06]">
                    {monthLabel}
                </div>

                <button
                    onClick={onGenerateAiPlan}
                    disabled={buttonDisabled}
                    className={[
                        'group relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-semibold border transition-all',
                        !buttonDisabled
                            ? 'bg-[#c5f04a] text-black border-[#c5f04a] hover:bg-[#d3ff5a] shadow-[0_0_24px_-6px_rgba(197,240,74,0.55)]'
                            : isPlanning
                                ? 'bg-[#c5f04a]/[0.30] text-black/65 border-[#c5f04a]/[0.30] cursor-wait'
                                : 'bg-white/[0.03] text-white/40 border-white/[0.06] cursor-not-allowed',
                    ].join(' ')}
                >
                    {isPlanning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {isPlanning ? 'Planning…' : 'Generate Plan'}
                    <span className="kb-tooltip kb-tooltip-bottom">{isPlanning ? 'AI is reading your brand, assets, and recent performance…' : onGenerateAiPlan ? 'Generate a full month with AI' : 'AI Monthly Planner not yet wired'}</span>
                </button>
            </div>
        </motion.div>
    );
};
