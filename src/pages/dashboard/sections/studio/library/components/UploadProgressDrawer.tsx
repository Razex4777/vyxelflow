/**
 * Studio · Upload Progress Drawer
 * ─────────────────────────────────────────────────────────────────────────
 * Floating bottom-right card that lists active + recently-finished uploads.
 * Auto-dismisses idle entries 3.5s after success.
 *
 * Razex Xelite — render only. Parent owns the job state.
 */

import { motion, AnimatePresence } from 'framer-motion';
import {
    CheckCircle2,
    AlertTriangle,
    Loader2,
    X,
    UploadCloud,
    ChevronDown,
} from 'lucide-react';
import { useState } from 'react';
import { formatBytes } from '../../../../../../supabase/studio';

export interface UploadJob {
    id: string;
    file: File;
    progress: number;
    status: 'queued' | 'uploading' | 'finalizing' | 'done' | 'error';
    error?: string;
}

interface UploadProgressDrawerProps {
    jobs: UploadJob[];
    onDismiss: (id: string) => void;
}

export const UploadProgressDrawer = ({ jobs, onDismiss }: UploadProgressDrawerProps) => {
    const [collapsed, setCollapsed] = useState(false);

    if (jobs.length === 0) return null;

    const activeCount = jobs.filter((j) => j.status === 'uploading' || j.status === 'finalizing').length;

    return (
        <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-4 right-4 z-[70] w-[min(380px,calc(100vw-2rem))] rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#15161c] to-[#0a0b0f] shadow-[0_18px_48px_rgba(0,0,0,0.5)] overflow-hidden"
        >
            {/* Header */}
            <button
                onClick={() => setCollapsed((c) => !c)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/[0.02] transition-colors text-left"
            >
                <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-orange-500/[0.12] border border-orange-300/[0.20] flex items-center justify-center">
                        {activeCount > 0 ? (
                            <Loader2 className="w-3.5 h-3.5 text-orange-200 animate-spin" />
                        ) : (
                            <UploadCloud className="w-3.5 h-3.5 text-orange-200" />
                        )}
                    </div>
                    <div>
                        <div className="text-[12.5px] font-semibold text-white leading-tight">
                            {activeCount > 0 ? `Uploading ${activeCount}` : 'Uploads'}
                        </div>
                        <div className="text-[10.5px] text-white/45 leading-tight">
                            {jobs.length} item{jobs.length === 1 ? '' : 's'}
                        </div>
                    </div>
                </div>
                <ChevronDown
                    className={`w-4 h-4 text-white/45 transition-transform ${collapsed ? '-rotate-180' : ''}`}
                />
            </button>

            {/* Body */}
            <AnimatePresence initial={false}>
                {!collapsed && (
                    <motion.ul
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="border-t border-white/[0.04] overflow-hidden"
                    >
                        <div className="max-h-[280px] overflow-y-auto scrollbar-custom divide-y divide-white/[0.04]">
                            <AnimatePresence>
                                {jobs.map((job) => (
                                    <motion.li
                                        key={job.id}
                                        initial={{ opacity: 0, x: 12 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }}
                                        className="flex items-start gap-3 px-4 py-3"
                                    >
                                        <div className="shrink-0 mt-0.5">
                                            {job.status === 'done' ? (
                                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                            ) : job.status === 'error' ? (
                                                <AlertTriangle className="w-4 h-4 text-red-400" />
                                            ) : (
                                                <Loader2 className="w-4 h-4 text-orange-300 animate-spin" />
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2 mb-1">
                                                <span className="text-[12.5px] font-medium text-white truncate">
                                                    {job.file.name}
                                                </span>
                                                <span className="text-[10.5px] text-white/45 shrink-0">
                                                    {formatBytes(job.file.size)}
                                                </span>
                                            </div>
                                            {job.status === 'uploading' || job.status === 'finalizing' ? (
                                                <>
                                                    <div className="h-1 rounded-full bg-white/[0.05] overflow-hidden">
                                                        <div
                                                            className="h-full bg-gradient-to-r from-orange-400 to-orange-300 transition-[width] duration-200"
                                                            style={{ width: `${job.progress}%` }}
                                                        />
                                                    </div>
                                                    <div className="text-[10.5px] text-white/45 mt-1">
                                                        {job.status === 'finalizing' ? 'Finalizing…' : `${job.progress}%`}
                                                    </div>
                                                </>
                                            ) : job.status === 'error' ? (
                                                <p className="text-[11px] text-red-300/80 leading-relaxed">{job.error}</p>
                                            ) : (
                                                <p className="text-[11px] text-emerald-300/80">Uploaded · analyzing in background</p>
                                            )}
                                        </div>
                                        {(job.status === 'error' || job.status === 'done') && (
                                            <button
                                                onClick={() => onDismiss(job.id)}
                                                className="shrink-0 p-1 rounded-lg hover:bg-white/[0.06] text-white/45 hover:text-white/80"
                                                aria-label="Dismiss"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </motion.li>
                                ))}
                            </AnimatePresence>
                        </div>
                    </motion.ul>
                )}
            </AnimatePresence>
        </motion.div>
    );
};
