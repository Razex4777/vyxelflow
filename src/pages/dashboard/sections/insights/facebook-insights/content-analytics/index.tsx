import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '@/global/components/ui';
import { usePage } from '@/global/contexts/PageContext';
import type { CachedPost } from '@/supabase/types/facebook_page.types';
import {
    Component, ExternalLink, ArrowUpDown, BarChart3,
    Eye, MousePointerClick, Users, Play, Heart,
    MessageSquare, Share2, Image, Film, Link2, Type, TrendingUp, RefreshCw
} from 'lucide-react';
import { formatDistanceToNow, parseISO, isValid } from 'date-fns';
import { supabase, getCloudflareProxiedUrl } from '@/supabase/core/client';

type SortKey = 'engagement_score' | 'reach' | 'impressions' | 'clicks' | 'likes' | 'created_at';

const formatSafeDistance = (dateStr: string | null | undefined): string => {
    if (!dateStr) return '';
    try {
        const parsed = typeof dateStr === 'string' && dateStr.includes('T') ? parseISO(dateStr) : new Date(dateStr);
        return isValid(parsed) ? formatDistanceToNow(parsed, { addSuffix: true }) : '';
    } catch {
        return '';
    }
};

const formatNumber = (n: number | undefined): string => {
    if (!n || n === 0) return '0';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString();
};

const TYPE_ICON_MAP: Record<string, { icon: typeof Image; color: string }> = {
    photo: { icon: Image, color: 'text-blue-400' },
    video: { icon: Film, color: 'text-rose-400' },
    reel: { icon: Play, color: 'text-pink-400' },
    link: { icon: Link2, color: 'text-amber-400' },
    status: { icon: Type, color: 'text-white/50' },
    post: { icon: BarChart3, color: 'text-indigo-400' },
};

const SYNC_WORKER_URL = import.meta.env.MODE === 'development'
    ? '/edge-sync-fb-pages'
    : (import.meta.env.VITE_EDGE_SYNC_FB_PAGES_URL || 'https://vyxel-edge-sync-fb-pages.confirmily-mcp.workers.dev');

const ContentAnalytics = () => {
    const { selectedPage, refreshPages } = usePage();
    const [sortKey, setSortKey] = useState<SortKey>('engagement_score');
    const [sortAsc, setSortAsc] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [syncError, setSyncError] = useState<string | null>(null);

    const handleSync = async () => {
        if (!selectedPage || syncing) return;
        setSyncing(true);
        setSyncError(null);

        // AbortController + timeout so a hanging worker URL doesn't leave
        // syncing stuck true forever (blocking retries).
        const controller = new AbortController();
        const TIMEOUT_MS = 30_000;
        const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session?.session?.access_token;
            if (!token) throw new Error('Not authenticated');

            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user?.id) throw new Error('No user ID');

            const res = await fetch(SYNC_WORKER_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({ user_id: userData.user.id }),
                signal: controller.signal,
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || `Sync failed (${res.status})`);
            }

            // Refresh pages to get the updated feed_cache
            await refreshPages?.();
        } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') {
                setSyncError(`Sync timed out after ${TIMEOUT_MS / 1000}s — the worker may be unreachable. Try again.`);
            } else {
                setSyncError(err instanceof Error ? err.message : 'Sync failed');
            }
        } finally {
            clearTimeout(timeoutId);
            setSyncing(false);
        }
    };

    const allPosts = useMemo<CachedPost[]>(() => {
        if (!selectedPage?.feed_cache) return [];
        const engaging = selectedPage.feed_cache.engaging || [];
        const latest = selectedPage.feed_cache.latest || [];
        const seen = new Set<string>();
        const deduped: CachedPost[] = [];
        for (const post of [...engaging, ...latest]) {
            if (!seen.has(post.id)) {
                seen.add(post.id);
                deduped.push(post);
            }
        }
        return deduped;
    }, [selectedPage?.feed_cache]);

    const sortedPosts = useMemo(() => {
        return [...allPosts].sort((a, b) => {
            let aVal: number, bVal: number;
            if (sortKey === 'created_at') {
                aVal = new Date(a.created_at).getTime();
                bVal = new Date(b.created_at).getTime();
            } else {
                aVal = (a as any)[sortKey] ?? 0;
                bVal = (b as any)[sortKey] ?? 0;
            }
            return sortAsc ? aVal - bVal : bVal - aVal;
        });
    }, [allPosts, sortKey, sortAsc]);

    const aggregates = useMemo(() => {
        if (allPosts.length === 0) return null;
        const totalReach = allPosts.reduce((s, p) => s + (p.reach || 0), 0);
        const totalImpressions = allPosts.reduce((s, p) => s + (p.impressions || 0), 0);
        const totalEngagement = allPosts.reduce((s, p) => s + p.likes + p.comments + p.shares, 0);
        const totalClicks = allPosts.reduce((s, p) => s + (p.clicks || 0), 0);
        const avgEngagementRate = totalReach > 0 ? (totalEngagement / totalReach) * 100 : 0;
        const topByReach = allPosts.reduce((best, p) => (p.reach || 0) > (best.reach || 0) ? p : best, allPosts[0]);
        return { totalReach, totalImpressions, totalClicks, avgEngagementRate, topByReach, totalEngagement };
    }, [allPosts]);

    const typeBreakdown = useMemo(() => {
        const counts: Record<string, number> = {};
        allPosts.forEach(p => {
            const t = p.type || 'post';
            counts[t] = (counts[t] || 0) + 1;
        });
        return Object.entries(counts).sort((a, b) => b[1] - a[1]);
    }, [allPosts]);

    const handleSort = (key: SortKey) => {
        if (sortKey === key) {
            setSortAsc(!sortAsc);
        } else {
            setSortKey(key);
            setSortAsc(false);
        }
    };

    if (!selectedPage) {
        return (
            <div className="flex flex-col items-center justify-center p-12 text-center h-[60vh] animate-in fade-in zoom-in-95 duration-500">
                <div className="w-16 h-16 bg-[#1a1b23] rounded-2xl flex items-center justify-center mb-6 border border-white/[0.04] shadow-[0_0_30px_rgba(197,240,74,0.05)]">
                    <Component className="w-8 h-8 text-neutral-600" />
                </div>
                <h2 className="text-xl font-bold text-white mb-3 tracking-wide">Select a Page</h2>
                <p className="text-neutral-500 font-medium max-w-sm leading-relaxed">
                    Choose a connected Facebook page to view its content analytics and per-post performance data.
                </p>
            </div>
        );
    }

    if (allPosts.length === 0) {
        return (
            <div className="space-y-6 pb-10 animate-in fade-in duration-500">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                        <h1 className="text-2xl font-bold text-white tracking-wide">Content Analytics</h1>
                        <p className="text-neutral-500 text-sm mt-1 font-medium">
                            Per-post performance data for <span className="text-white font-medium">{selectedPage.page_name || 'Selected Page'}</span>
                        </p>
                        {syncError && <p className="text-red-400 text-xs mt-1">{syncError}</p>}
                    </div>
                    <button
                        onClick={handleSync}
                        disabled={syncing}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/20 hover:bg-[#c5f04a]/15 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                        {syncing ? 'Syncing...' : 'Sync Now'}
                    </button>
                </div>
                <div className="flex flex-col items-center justify-center p-16 text-center">
                    <div className="w-14 h-14 bg-[#1a1b23] rounded-2xl flex items-center justify-center mb-5 border border-white/[0.04]">
                        <BarChart3 className="w-7 h-7 text-neutral-600" />
                    </div>
                    <h3 className="text-lg font-bold text-neutral-400 mb-2">No Content Data</h3>
                    <p className="text-neutral-600 text-sm max-w-md font-medium">
                        {syncing
                            ? 'Fetching feed posts, reactions, comments, and insights from Facebook...'
                            : 'Click "Sync Now" to fetch feed posts, reactions, comments, and insights from Facebook. Metrics like reach, impressions, and clicks will appear here.'
                        }
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-10 overflow-x-hidden animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                    <h1 className="text-2xl font-bold text-white tracking-wide">Content Analytics</h1>
                    <p className="text-neutral-500 text-sm mt-1 font-medium">
                        Per-post performance for <span className="text-white font-medium">{selectedPage.page_name || 'Selected Page'}</span> — {allPosts.length} posts cached
                        {selectedPage.feed_cache_synced_at && (
                            <span className="ml-2 text-neutral-600">· Updated {formatSafeDistance(selectedPage.feed_cache_synced_at)}</span>
                        )}
                    </p>
                    {syncError && <p className="text-red-400 text-xs mt-1">{syncError}</p>}
                </div>
                <button
                    onClick={handleSync}
                    disabled={syncing || !selectedPage}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/20 hover:bg-[#c5f04a]/15 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? 'Syncing...' : 'Sync Now'}
                </button>
            </div>

            {/* Aggregate Stats */}
            {aggregates && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <AggregateCard icon={Eye} label="Total Reach" value={formatNumber(aggregates.totalReach)} color="text-cyan-400" />
                    <AggregateCard icon={BarChart3} label="Total Impressions" value={formatNumber(aggregates.totalImpressions)} color="text-indigo-400" />
                    <AggregateCard icon={MousePointerClick} label="Total Clicks" value={formatNumber(aggregates.totalClicks)} color="text-amber-400" />
                    <AggregateCard icon={TrendingUp} label="Avg Engagement Rate" value={`${aggregates.avgEngagementRate.toFixed(2)}%`} color="text-emerald-400" />
                </div>
            )}

            {/* Type Breakdown */}
            {typeBreakdown.length > 0 && (
                <Card className="p-4 bg-[#1a1b23] border border-white/[0.04] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)]">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-3">Content Type Breakdown</h3>
                    <div className="flex flex-wrap gap-3">
                        {typeBreakdown.map(([type, count]) => {
                            const cfg = TYPE_ICON_MAP[type] || TYPE_ICON_MAP.post;
                            const Icon = cfg.icon;
                            return (
                                <div key={type} className="flex items-center gap-2 px-3 py-1.5 bg-[#c5f04a]/[0.06] border border-[#c5f04a]/10 rounded-xl">
                                    <Icon className={`w-3.5 h-3.5 ${cfg.color}`} />
                                    <span className="text-[12px] font-medium text-white capitalize">{type}</span>
                                    <span className="text-[11px] font-bold text-neutral-500">{count}</span>
                                </div>
                            );
                        })}
                    </div>
                </Card>
            )}

            {/* Sort Controls */}
            <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-widest text-neutral-500 mr-1">Sort by:</span>
                {SORT_OPTIONS.map(opt => (
                    <button
                        key={opt.key}
                        onClick={() => handleSort(opt.key)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${sortKey === opt.key
                            ? 'bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/20'
                            : 'bg-[#202128] text-neutral-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                            }`}
                    >
                        {opt.label}
                        {sortKey === opt.key && (
                            <ArrowUpDown className={`w-3 h-3 transition-transform ${sortAsc ? 'rotate-180' : ''}`} />
                        )}
                    </button>
                ))}
            </div>

            {/* Posts Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {sortedPosts.map((post) => (
                    <PostCard key={post.id} post={post} />
                ))}
            </div>
        </div>
    );
};

/* ── Sub-components ── */

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
    { key: 'engagement_score', label: 'Engagement' },
    { key: 'reach', label: 'Reach' },
    { key: 'impressions', label: 'Impressions' },
    { key: 'clicks', label: 'Clicks' },
    { key: 'likes', label: 'Likes' },
    { key: 'created_at', label: 'Date' },
];

const AggregateCard = ({ icon: Icon, label, value, color }: {
    icon: typeof Eye; label: string; value: string; color: string;
}) => (
    <Card className="p-4 bg-[#1a1b23] border border-white/[0.04] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)] hover:shadow-[0_4px_30px_-4px_rgba(197,240,74,0.15)] transition-all">
        <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl bg-[#c5f04a]/[0.06] border border-[#c5f04a]/10 flex items-center justify-center`}>
                <Icon className={`w-4 h-4 ${color}`} />
            </div>
            <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">{label}</p>
                <p className={`text-lg font-bold ${color}`}>{value}</p>
            </div>
        </div>
    </Card>
);

const PostCard = ({ post }: { post: CachedPost }) => {
    const navigate = useNavigate();
    const typeCfg = TYPE_ICON_MAP[post.type] || TYPE_ICON_MAP.post;
    const TypeIcon = typeCfg.icon;

    return (
        <Card
            className="p-4 bg-[#1a1b23] border border-white/[0.04] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)] hover:shadow-[0_4px_30px_-4px_rgba(197,240,74,0.15)] hover:border-[#c5f04a]/20 transition-all group cursor-pointer relative overflow-hidden"
            onClick={() => navigate(`/dashboard/insights/facebook/content-analytics/${post.id}`)}
        >
            <div className="flex gap-4">
                {/* Thumbnail / Type Badge */}
                {post.media_urls && post.media_urls.length > 0 && post.media_urls[0].url && (
                    <div className="w-16 h-16 rounded-xl bg-[#c5f04a]/[0.06] border border-[#c5f04a]/10 flex-shrink-0 flex items-center justify-center overflow-hidden relative">
                        <TypeIcon className={`w-6 h-6 ${typeCfg.color} opacity-30 absolute`} />
                        <img
                            src={getCloudflareProxiedUrl(post.media_urls[0].url) || ''}
                            alt=""
                            className="w-full h-full object-cover opacity-70 group-hover:scale-110 transition-transform duration-500 relative z-10 bg-[#0a0a0a]"
                            onError={(e) => e.currentTarget.style.display = 'none'}
                        />
                        {/* Type badge overlay */}
                        <span className="absolute bottom-0.5 right-0.5 text-[8px] font-bold uppercase px-1 py-0.5 rounded bg-black/60 text-white/60 z-20">
                            {post.type}
                        </span>
                    </div>
                )}

                {/* Content */}
                <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                        <h4 className="text-sm font-medium text-white line-clamp-2 leading-snug">
                            {post.message_summary || post.message || 'No description'}
                        </h4>
                        <ExternalLink className="w-3.5 h-3.5 text-neutral-600 group-hover:text-[#c5f04a] transition-colors flex-shrink-0 mt-0.5" />
                    </div>

                    <p className="text-[11px] text-neutral-500 font-medium mb-2">
                        {formatSafeDistance(post.created_at)}
                        {post.is_pinned && <span className="ml-2 text-amber-400/70">📌 Pinned</span>}
                    </p>

                    {/* Engagement Metrics Row */}
                    <div className="flex items-center gap-3 text-[11px] font-medium flex-wrap">
                        {post.likes > 0 && <MetricBadge icon={Heart} value={post.likes} color="text-emerald-400" />}
                        {post.comments > 0 && <MetricBadge icon={MessageSquare} value={post.comments} color="text-blue-400" />}
                        {post.shares > 0 && <MetricBadge icon={Share2} value={post.shares} color="text-indigo-400" />}
                    </div>
                </div>

                {/* Engagement Score */}
                {post.engagement_score > 0 && (
                    <div className="flex flex-col items-center pl-2 flex-shrink-0">
                        <span className="text-[9px] text-neutral-500 uppercase tracking-wider">Score</span>
                        <span className="text-lg font-bold text-[#c5f04a]">{post.engagement_score.toFixed(1)}</span>
                    </div>
                )}
            </div>

            {/* Insight Metrics Bar */}
            {((post.reach || 0) > 0 || (post.impressions || 0) > 0 || (post.clicks || 0) > 0 || (post.engaged_users || 0) > 0 || (post.video_views || 0) > 0) && (
                <div className="mt-3 pt-3 border-t border-white/[0.04] flex items-center gap-4 text-[11px] font-medium flex-wrap">
                    {(post.reach || 0) > 0 && <InsightBadge icon={Eye} label="Reach" value={post.reach!} color="text-cyan-400" />}
                    {(post.impressions || 0) > 0 && <InsightBadge icon={BarChart3} label="Impr" value={post.impressions!} color="text-indigo-400" />}
                    {(post.clicks || 0) > 0 && <InsightBadge icon={MousePointerClick} label="Clicks" value={post.clicks!} color="text-amber-400" />}
                    {(post.engaged_users || 0) > 0 && <InsightBadge icon={Users} label="Engaged" value={post.engaged_users!} color="text-emerald-400" />}
                    {(post.video_views || 0) > 0 && <InsightBadge icon={Play} label="Views" value={post.video_views!} color="text-rose-400" />}
                </div>
            )}
        </Card>
    );
};

const MetricBadge = ({ icon: Icon, value, color }: { icon: typeof Heart; value: number; color: string }) => (
    <div className={`flex items-center gap-1 ${color}`}>
        <Icon className="w-3 h-3" />
        <span>{formatNumber(value)}</span>
    </div>
);

const InsightBadge = ({ icon: Icon, label, value, color }: {
    icon: typeof Eye; label: string; value: number; color: string;
}) => (
    <div className={`flex items-center gap-1.5 ${color}`}>
        <Icon className="w-3 h-3" />
        <span className="text-neutral-600 text-[10px]">{label}</span>
        <span className="font-medium">{formatNumber(value)}</span>
    </div>
);

export default ContentAnalytics;
