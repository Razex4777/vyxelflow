/**
 * Studio · Settings — header strip.
 * ─────────────────────────────────────────────────────────────────────────
 * Razex Xelite — render-only.
 */

import { motion } from 'framer-motion';
import { Settings as SettingsIcon, Sparkles } from 'lucide-react';

interface SettingsHeaderProps {
    isFreshlyMaterialized: boolean;
}

export const SettingsHeader = ({ isFreshlyMaterialized }: SettingsHeaderProps) => (
    <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-start gap-3 pt-6 pb-5"
    >
        <div className="w-12 h-12 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#1d1e26] to-[#0a0b0f] flex items-center justify-center shrink-0">
            <SettingsIcon className="w-5 h-5 text-[#c5f04a]" strokeWidth={1.6} />
        </div>
        <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-white">
                    Studio Settings
                </h1>
                {isFreshlyMaterialized && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-[#c5f04a]/[0.20] bg-[#c5f04a]/[0.06] text-[#c5f04a]">
                        <Sparkles className="w-3 h-3" />
                        First-time setup
                    </span>
                )}
            </div>
            <p className="text-[12.5px] text-white/45 font-medium mt-0.5">
                Per-page configuration · save once, applies to every Calendar slot and AI plan
            </p>
        </div>
    </motion.div>
);
