/**
 * Studio · PublishLogTimeline
 * ─────────────────────────────────────────────────────────────────────────
 * Right-rail timeline that mirrors `studio_publish_logs`. Shows every
 * publish attempt the scheduler made — success / failure / skipped —
 * with the reason. Lets the user see what AI actually did.
 *
 * Razex Xelite — render-only.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, XCircle, MinusCircle, Clock } from 'lucide-react';
import type { StudioPublishLog } from '../../../../../../supabase/studio';

interface PublishLogTimelineProps {
    logs: StudioPublishLog[];
}

const OUTCOME_META = {
    success: { icon: CheckCircle2, tone: 'text-emerald-300', label: 'Published' },
    failure: { icon: XCircle, tone: 'text-red-300', label: 'Failed' },
    skipped: { icon: MinusCircle, tone: 'text-white/45', label: 'Skipped' },
} as const;

function relative(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const sec = Math.max(1, Math.round((Date.now() - d.getTime()) / 1000));
    if (sec < 60) return `${sec}s ago`;
    const min = Math.round(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.round(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const day = Math.round(hr / 24);
    if (day < 7) return `${day}d ago`;
    return d.toLocaleDateString();
}

export const PublishLogTimeline = ({ logs }: PublishLogTimelineProps) => {
    if (logs.length === 0) {
        return (
            <div className="rounded-2xl border border-white/[0.05] bg-[#0d0e13]/60 px-5 py-7 text-center">
                <Clock className="w-6 h-6 mx-auto text-white/20 mb-2.5" strokeWidth={1.5} />
                <p className="text-[12.5px] text-white/45 leading-relaxed">
                    No publish attempts yet. Once Studio fires its first auto-publish,
                    every attempt — success or failure — shows up here.
                </p>
            </div>
        );
    }

    return (
        <div className="rounded-2xl border border-white/[0.05] bg-[#0d0e13]/60 backdrop-blur-sm overflow-hidden">
            <div className="max-h-[520px] overflow-y-auto [scrollbar-width:thin] divide-y divide-white/[0.04]">
                <AnimatePresence initial={false}>
                    {logs.map((log) => {
                        const meta = OUTCOME_META[log.outcome] ?? OUTCOME_META.skipped;
                        const Icon = meta.icon;
                        return (
                            <motion.div
                                key={log.id}
                                layout
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0 }}
                                className="px-4 py-3 flex items-start gap-3 hover:bg-white/[0.015] transition-colors"
                            >
                                <Icon className={['w-4 h-4 mt-0.5 shrink-0', meta.tone].join(' ')} strokeWidth={1.8} />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className={['text-[12.5px] font-semibold', meta.tone].join(' ')}>
                                            {meta.label}
                                        </span>
                                        {log.fb_post_id && (
                                            <span className="text-[10.5px] font-mono text-white/35">
                                                fb {log.fb_post_id.slice(-8)}
                                            </span>
                                        )}
                                        <span className="ml-auto text-[10.5px] text-white/35">
                                            {relative(log.attempted_at)}
                                        </span>
                                    </div>
                                    {log.error_message && (
                                        <p className="mt-1 text-[12px] text-white/55 leading-snug line-clamp-2">
                                            {log.error_message}
                                        </p>
                                    )}
                                    {log.slot_id && !log.error_message && (
                                        <p className="mt-1 text-[11px] text-white/35">
                                            slot <span className="font-mono">{log.slot_id.slice(0, 8)}…</span>
                                        </p>
                                    )}
                                </div>
                            </motion.div>
                        );
                    })}
                </AnimatePresence>
            </div>
        </div>
    );
};
