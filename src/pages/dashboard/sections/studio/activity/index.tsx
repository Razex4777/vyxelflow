/**
 * Studio · Activity & Insights
 * ─────────────────────────────────────────────────────────────────────────
 * Replaces the old Preview/Test sandbox. This page shows the page owner
 * their **live Facebook activity** — every recent published post in a
 * scrollable feed, each card decorated with real Graph v25 metrics:
 *   - reactions broken down by type (like / love / care / haha / wow / sad / angry)
 *   - comments + shares
 *   - reach, impressions, clicks, engaged users (lifetime, batched)
 *   - link to the live FB post
 *
 * It also tails the `studio_publish_logs` ledger so AI-published items,
 * queued slots, and failed attempts surface here too — one timeline for
 * everything Studio touches.
 *
 * Razex Xelite — orchestration only. Pieces in `./components/`.
 */

import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Activity, RefreshCw, Loader2, AlertTriangle, History } from 'lucide-react';
import { usePage } from '../../../../../global/contexts/PageContext';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { NoPagesState } from '../../ai-settings/components/NoPagesState';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import {
    studioService,
    type StudioActivityPayload,
} from '../../../../../supabase/studio';
import { ActivityHeader } from './components/ActivityHeader';
import { ActivityStatsBar } from './components/ActivityStatsBar';
import { PostActivityCard } from './components/PostActivityCard';
import { PublishLogTimeline } from './components/PublishLogTimeline';

const StudioActivity = () => {
    const { selectedPageId, pages, isLoading: pagesLoading } = usePage();
    const { error: errorToast } = useToast();

    const [data, setData] = useState<StudioActivityPayload | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(async (silent = false) => {
        if (!selectedPageId) return;
        if (silent) setIsRefreshing(true);
        else setIsLoading(true);
        setError(null);
        try {
            const payload = await studioService.getActivity(selectedPageId, 20);
            setData(payload);
            if (payload.warning && !silent) {
                errorToast(`Heads up: ${payload.warning}`);
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to load activity';
            setError(msg);
            if (!silent) errorToast(msg);
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [selectedPageId, errorToast]);

    // First load + auto-refresh on page switch
    useEffect(() => {
        setData(null);
        setError(null);
        if (selectedPageId) refresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedPageId]);

    // ── Page gates ──────────────────────────────────────────────
    if (pagesLoading && pages.length === 0) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <CrystalLoader size={100} />
            </div>
        );
    }
    if (pages.length === 0) {
        return (
            <div className="flex-1 flex flex-col h-full min-h-[calc(100vh-120px)] w-full max-w-5xl mx-auto pt-6 px-4 pb-8">
                <NoPagesState />
            </div>
        );
    }
    if (!selectedPageId) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <CrystalLoader size={80} />
            </div>
        );
    }

    return (
        <div className="w-full px-4 sm:px-6 lg:px-8 pb-32" dir="ltr">
            <div className="max-w-[1400px] mx-auto">
                <ActivityHeader
                    pageName={data?.page.pageName || 'Your Page'}
                    fetchedAt={data?.fetchedAt || null}
                    isRefreshing={isRefreshing || isLoading}
                    onRefresh={() => refresh(true)}
                />

                <ActivityStatsBar posts={data?.posts ?? []} />

                {error && (
                    <div className="mt-5 rounded-xl border border-red-400/[0.20] bg-red-500/[0.06] p-4 flex items-start gap-3">
                        <AlertTriangle className="w-4 h-4 text-red-300 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                            <div className="text-[12.5px] font-semibold text-red-200 mb-0.5">Couldn't load activity</div>
                            <p className="text-[12.5px] text-red-100/80 break-words">{error}</p>
                        </div>
                    </div>
                )}

                {isLoading && !data && (
                    <div className="mt-10 flex flex-col items-center justify-center text-center gap-3">
                        <Loader2 className="w-6 h-6 text-white/35 animate-spin" />
                        <p className="text-[12.5px] text-white/45">
                            Pulling your latest posts and engagement from Facebook…
                        </p>
                    </div>
                )}

                {data && (
                    <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_minmax(320px,400px)] gap-5">
                        {/* ── Left: post stream ─────────────────────────── */}
                        <div className="space-y-4 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                                <Activity className="w-4 h-4 text-[#c5f04a]" strokeWidth={1.8} />
                                <h2 className="text-[14px] font-semibold tracking-tight text-white">
                                    Recent Posts
                                </h2>
                                <span className="text-[11px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.06] text-white/55">
                                    {data.posts.length}
                                </span>
                            </div>

                            {data.posts.length === 0 ? (
                                <motion.div
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="rounded-2xl border border-white/[0.06] bg-[#0d0e13]/60 p-8 text-center"
                                >
                                    <Activity className="w-8 h-8 mx-auto text-white/20 mb-3" strokeWidth={1.4} />
                                    <p className="text-[13.5px] text-white/55 font-medium mb-1">
                                        No published posts yet
                                    </p>
                                    <p className="text-[12px] text-white/35 leading-relaxed max-w-md mx-auto">
                                        Once Studio publishes a post — or you publish one manually on Facebook —
                                        it shows up here with live engagement.
                                    </p>
                                </motion.div>
                            ) : (
                                data.posts.map((p) => (
                                    <PostActivityCard
                                        key={p.id}
                                        post={p}
                                        pageName={data.page.pageName || 'Your Page'}
                                        pageAvatarUrl={data.page.pictureUrl}
                                    />
                                ))
                            )}
                        </div>

                        {/* ── Right: publish log timeline ───────────────── */}
                        <div className="min-w-0">
                            <div className="lg:sticky lg:top-4">
                                <div className="flex items-center gap-2 mb-3">
                                    <History className="w-4 h-4 text-white/55" strokeWidth={1.8} />
                                    <h2 className="text-[14px] font-semibold tracking-tight text-white">
                                        Studio publish log
                                    </h2>
                                </div>
                                <PublishLogTimeline logs={data.publishLogs} />
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Floating refresh badge while a silent refresh is in-flight */}
            {isRefreshing && data && (
                <div className="fixed bottom-6 right-6 inline-flex items-center gap-2 px-3 py-2 rounded-full bg-[#1a1b23]/95 border border-white/[0.08] shadow-2xl text-[11.5px] font-semibold text-white/85 backdrop-blur-xl">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#c5f04a]" />
                    Refreshing…
                </div>
            )}
        </div>
    );
};

export default StudioActivity;
