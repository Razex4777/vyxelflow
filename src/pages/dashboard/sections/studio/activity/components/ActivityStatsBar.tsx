/**
 * Studio · Activity Stats bar
 * ─────────────────────────────────────────────────────────────────────────
 * Top-of-feed summary cards: total reach, total impressions, total
 * engagement, total comments. Computed from the post stream we just
 * pulled — no extra Graph call.
 *
 * Razex Xelite — render-only.
 */

import { motion } from 'framer-motion';
import { Eye, Zap, MessageCircle, Heart } from 'lucide-react';
import type { StudioActivityPost } from '../../../../../../supabase/studio';

interface ActivityStatsBarProps {
    posts: StudioActivityPost[];
}

function compact(n: number | null | undefined): string {
    if (n == null) return '—';
    if (n < 1000) return String(n);
    if (n < 10_000) return (n / 1000).toFixed(1) + 'K';
    if (n < 1_000_000) return Math.round(n / 1000) + 'K';
    return (n / 1_000_000).toFixed(1) + 'M';
}

export const ActivityStatsBar = ({ posts }: ActivityStatsBarProps) => {
    const totals = posts.reduce(
        (acc, p) => {
            acc.reach += p.insights.reach ?? 0;
            acc.impressions += p.insights.impressions ?? 0;
            acc.reactions += p.counts.total_reactions;
            acc.comments += p.counts.comments;
            acc.shares += p.counts.shares;
            return acc;
        },
        { reach: 0, impressions: 0, reactions: 0, comments: 0, shares: 0 },
    );

    const cards = [
        { label: 'Total reach', icon: Eye, value: compact(totals.reach), tone: 'text-[#c5f04a]' },
        { label: 'Impressions', icon: Zap, value: compact(totals.impressions), tone: 'text-orange-300' },
        { label: 'Reactions', icon: Heart, value: compact(totals.reactions), tone: 'text-pink-300' },
        { label: 'Comments', icon: MessageCircle, value: compact(totals.comments), tone: 'text-blue-300' },
    ];

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5"
        >
            {cards.map((c) => {
                const Icon = c.icon;
                return (
                    <div
                        key={c.label}
                        className="rounded-xl border border-white/[0.06] bg-[#0d0e13]/60 px-4 py-3.5 flex items-center gap-3"
                    >
                        <div className="w-9 h-9 rounded-lg bg-white/[0.03] border border-white/[0.05] flex items-center justify-center shrink-0">
                            <Icon className={['w-4 h-4', c.tone].join(' ')} strokeWidth={1.7} />
                        </div>
                        <div className="min-w-0">
                            <div className="text-[10.5px] font-bold uppercase tracking-widest text-white/40 mb-0.5">
                                {c.label}
                            </div>
                            <div className="text-[18px] font-semibold tracking-tight text-white tabular-nums">
                                {c.value}
                            </div>
                        </div>
                    </div>
                );
            })}
        </motion.div>
    );
};
