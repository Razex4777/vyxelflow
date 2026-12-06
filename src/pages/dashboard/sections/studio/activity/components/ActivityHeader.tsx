/**
 * Studio · Activity Header
 * ─────────────────────────────────────────────────────────────────────────
 * Compact title strip with last-fetched timestamp + a refresh button. No
 * placeholder badges, no marketing copy — this is a working surface.
 *
 * Razex Xelite — render-only.
 */

import { motion } from 'framer-motion';
import { Activity, RefreshCw } from 'lucide-react';

interface ActivityHeaderProps {
    pageName: string;
    fetchedAt: string | null;
    isRefreshing: boolean;
    onRefresh: () => void;
}

function formatFetchedAt(iso: string | null): string {
    if (!iso) return 'never';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'never';
    const sec = Math.max(1, Math.round((Date.now() - d.getTime()) / 1000));
    if (sec < 60) return `${sec}s ago`;
    const min = Math.round(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.round(min / 60);
    return `${hr}h ago`;
}

export const ActivityHeader = ({ pageName, fetchedAt, isRefreshing, onRefresh }: ActivityHeaderProps) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-start gap-4 pt-6 pb-5"
        >
            <div className="w-12 h-12 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#1d1e26] to-[#0a0b0f] flex items-center justify-center shrink-0">
                <Activity className="w-5 h-5 text-[#c5f04a]" strokeWidth={1.6} />
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                    <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-white">
                        Activity
                    </h1>
                    <span className="text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06] text-white/55">
                        {pageName}
                    </span>
                </div>
                <p className="text-[12.5px] text-white/45 font-medium">
                    Live Facebook engagement on every recent post · last refresh {formatFetchedAt(fetchedAt)}
                </p>
            </div>
            <button
                onClick={onRefresh}
                disabled={isRefreshing}
                className={[
                    'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-semibold border transition-all',
                    isRefreshing
                        ? 'bg-white/[0.05] border-white/[0.06] text-white/40 cursor-wait'
                        : 'bg-white/[0.04] border-white/[0.08] text-white/85 hover:bg-white/[0.08] hover:border-white/[0.18]',
                ].join(' ')}
            >
                <RefreshCw className={['w-3.5 h-3.5', isRefreshing ? 'animate-spin text-[#c5f04a]' : ''].join(' ')} />
                {isRefreshing ? 'Refreshing' : 'Refresh'}
            </button>
        </motion.div>
    );
};
