/**
 * TokenLimitBanner — Prominent warning when monthly token limit is exceeded
 *
 * Renders an amber/yellow card above the input area with:
 * - Warning icon and clear message
 * - Usage bar showing how much was consumed
 * - "Upgrade Plan" button linking to settings/billing
 * - Dismiss button to hide temporarily
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, ArrowUpRight, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface TokenLimitBannerProps {
    /** Tokens consumed this period */
    used?: number;
    /** Token limit for the plan */
    limit?: number;
    /** ISO date string when the limit resets */
    resetsAt?: string;
    /** Callback to dismiss the error state */
    onDismiss?: () => void;
}

/**
 * Formats a large number to a human-readable string (e.g. 7,014,714 → "7.01M")
 */
function formatTokenCount(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
    return n.toLocaleString();
}

/**
 * Format reset date to a friendly string
 */
function formatResetDate(iso: string): string {
    try {
        const date = new Date(iso);
        return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    } catch {
        return iso;
    }
}

export const TokenLimitBanner = ({ used, limit, resetsAt, onDismiss }: TokenLimitBannerProps) => {
    const navigate = useNavigate();
    const [dismissed, setDismissed] = useState(false);

    if (dismissed) return null;

    const usagePercent = used && limit ? Math.min((used / limit) * 100, 100) : 100;

    const handleUpgrade = () => {
        navigate('/dashboard/settings?tab=billing');
    };

    const handleDismiss = () => {
        setDismissed(true);
        onDismiss?.();
    };

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                className="mx-3 mb-2 p-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] relative"
            >
                {/* Close button */}
                <button
                    type="button"
                    onClick={handleDismiss}
                    className="absolute top-2 right-2 p-1 rounded-lg hover:bg-white/[0.06] text-zinc-500 hover:text-zinc-300 transition-colors"
                    aria-label="Dismiss"
                >
                    <X className="w-3.5 h-3.5" />
                </button>

                {/* Header */}
                <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 p-1.5 rounded-lg bg-amber-500/15">
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                    </div>
                    <div className="flex-1 min-w-0 pr-6">
                        <p className="text-[13px] font-semibold text-amber-200">
                            Monthly Token Limit Reached
                        </p>
                        <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                            You've used all your AI tokens for this billing period.
                            {resetsAt && (
                                <> Your limit resets on <span className="text-zinc-300 font-medium">{formatResetDate(resetsAt)}</span>.</>
                            )}
                        </p>
                    </div>
                </div>

                {/* Usage bar */}
                {used != null && limit != null && (
                    <div className="mt-2.5 px-0.5">
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] text-zinc-500 font-medium">
                                {formatTokenCount(used)} / {formatTokenCount(limit)} tokens
                            </span>
                            <span className="text-[10px] text-amber-400/80 font-semibold">
                                {usagePercent.toFixed(0)}%
                            </span>
                        </div>
                        <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-amber-500 to-red-500 rounded-full transition-all duration-500"
                                style={{ width: `${usagePercent}%` }}
                            />
                        </div>
                    </div>
                )}

                {/* CTA */}
                <button
                    type="button"
                    onClick={handleUpgrade}
                    className="
            mt-3 w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-[12px] font-semibold
            bg-amber-500/20 border border-amber-500/30 text-amber-300
            hover:bg-amber-500/30 hover:border-amber-500/40 hover:text-amber-200
            active:scale-[0.98] transition-all duration-150
          "
                >
                    Upgrade Plan
                    <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
            </motion.div>
        </AnimatePresence>
    );
};
