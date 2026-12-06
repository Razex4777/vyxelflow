import { Card } from '@/global/components/ui';
import type { CachedPost } from '@/supabase/types/facebook_page.types';
import {
    Eye, MousePointerClick, Users, Play, Heart,
    MessageSquare, Share2, BarChart3, Pencil, Trash2,
    TrendingUp, Sparkles, Activity, Clock, Zap,
    Target, Flame, Calendar, Hash, type LucideIcon
} from 'lucide-react';
import { formatDistanceToNow, parseISO, isValid, differenceInHours } from 'date-fns';

/* ── Helpers ── */
const formatNumber = (n: number | undefined | null): string => {
    if (!n || n === 0) return '0';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString();
};

/**
 * Normalize the raw engagement_score (likes + comments*3 + shares*5)
 * into a 0–10 scale for the visual ring.
 * Uses a logarithmic curve so low-engagement posts still show progress.
 */
const normalizeScore = (raw: number): number => {
    if (raw <= 0) return 0;
    // Log curve: score of 1 → ~1.4, score of 10 → ~4.3, 50 → ~7.0, 200 → ~9.2, 500+ → 10
    const normalized = (Math.log10(raw + 1) / Math.log10(501)) * 10;
    return Math.min(Math.round(normalized * 10) / 10, 10);
};

const getScoreColor = (score: number): string => {
    if (score >= 8) return 'from-emerald-400 to-teal-300';
    if (score >= 5) return 'from-teal-400 to-sky-300';
    if (score >= 3) return 'from-sky-400 to-blue-300';
    return 'from-slate-400 to-slate-300';
};

const getScoreLabel = (score: number): string => {
    if (score >= 8) return '🔥 Viral';
    if (score >= 6) return '⚡ Strong';
    if (score >= 4) return '📈 Growing';
    if (score >= 2) return '💡 Warming';
    return '🌱 New';
};

const getPostAgeLabel = (dateStr: string | null | undefined): string => {
    if (!dateStr) return 'Unknown';
    try {
        const parsed = typeof dateStr === 'string' && dateStr.includes('T') ? parseISO(dateStr) : new Date(dateStr);
        if (!isValid(parsed)) return 'Unknown';
        return formatDistanceToNow(parsed, { addSuffix: true });
    } catch { return 'Unknown'; }
};

const getPostAgeHours = (dateStr: string | null | undefined): number => {
    if (!dateStr) return 0;
    try {
        const parsed = typeof dateStr === 'string' && dateStr.includes('T') ? parseISO(dateStr) : new Date(dateStr);
        if (!isValid(parsed)) return 0;
        return differenceInHours(new Date(), parsed);
    } catch { return 0; }
};

/* ── Types ── */
interface PostSidebarRightProps {
    post: CachedPost;
    isDeleting: boolean;
    deleteError: string | null;
    onDelete: () => void;
    onStartEdit: () => void;
    isEditing: boolean;
}

/* ── Main Component ── */
const PostSidebarRight = ({
    post, isDeleting, deleteError, onDelete, onStartEdit, isEditing
}: PostSidebarRightProps) => {

    const rawScore = post.engagement_score || 0;
    const displayScore = normalizeScore(rawScore);
    const circumference = 100; // SVG path length percentage
    const strokePct = Math.min((displayScore / 10) * circumference, circumference);
    const scoreColorGradient = getScoreColor(displayScore);
    const scoreLabel = getScoreLabel(displayScore);

    // Derived analytics
    const totalInteractions = (post.likes ?? 0) + (post.comments ?? 0) + (post.shares ?? 0);
    const engagementRate = (post.reach && post.reach > 0)
        ? ((totalInteractions / post.reach) * 100).toFixed(1)
        : null;
    const reachRate = (post.impressions && post.impressions > 0 && post.reach)
        ? ((post.reach / post.impressions) * 100).toFixed(0)
        : null;
    const postAgeHours = getPostAgeHours(post.created_at);
    const interactionsPerHour = postAgeHours > 0
        ? (totalInteractions / postAgeHours).toFixed(1)
        : null;

    return (
        <div className="flex flex-col gap-5">

            {/* ─── Score Banner ─── */}
            <Card className="p-5 md:p-6 bg-[#1a1b23] border border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.4)] rounded-[1.25rem] relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-teal-500/10 to-transparent blur-2xl rounded-full translate-x-1/2 -translate-y-1/2 pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                        <h3 className="text-white/50 text-[11px] font-inter font-semibold tracking-[0.15em] uppercase mb-2 flex items-center gap-1.5">
                            <TrendingUp className="w-3.5 h-3.5 text-teal-400/70" />
                            Engagement Score
                        </h3>
                        <div className="flex items-baseline gap-1.5">
                            <span className={`text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r ${scoreColorGradient} tracking-tight leading-none`}>
                                {displayScore.toFixed(1)}
                            </span>
                            <span className="text-sm text-white/25 font-medium">/ 10</span>
                        </div>
                        <p className="text-[11px] text-white/40 mt-1.5 font-medium">{scoreLabel}</p>
                    </div>

                    {/* Animated SVG Ring */}
                    <div className="relative w-[60px] h-[60px] shrink-0">
                        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                            {/* Background track */}
                            <path
                                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                fill="none"
                                stroke="rgba(255,255,255,0.04)"
                                strokeWidth="3.5"
                            />
                            {/* Active arc */}
                            <path
                                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                fill="none"
                                stroke="url(#scoreGradient)"
                                strokeWidth="3.5"
                                strokeDasharray={`${strokePct}, ${circumference}`}
                                strokeLinecap="round"
                                className="transition-all duration-[1.5s] ease-out"
                            />
                            <defs>
                                <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" stopColor="rgba(45, 212, 191, 0.9)" />
                                    <stop offset="100%" stopColor="rgba(56, 189, 248, 0.9)" />
                                </linearGradient>
                            </defs>
                        </svg>
                        {/* Center label */}
                        <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-[11px] font-bold text-white/70">{Math.round(displayScore * 10)}%</span>
                        </div>
                    </div>
                </div>

                {/* Compact Social Stats Row (Likes / Comments / Shares) */}
                <div className="flex items-center gap-3 mt-4 pt-3.5 border-t border-white/[0.05] relative z-10">
                    <CompactStat icon={Heart} value={post.likes} color="text-rose-400" bg="bg-rose-400/10" />
                    <CompactStat icon={MessageSquare} value={post.comments} color="text-sky-400" bg="bg-sky-400/10" />
                    <CompactStat icon={Share2} value={post.shares} color="text-emerald-400" bg="bg-emerald-400/10" />
                    <div className="flex-1" />
                    <span className="text-[10px] text-white/25 font-medium tracking-wide">
                        {totalInteractions} total
                    </span>
                </div>
            </Card>

            {/* ─── Analytics Details ─── */}
            <Card className="p-5 md:p-6 bg-[#202128] border border-white/[0.04] rounded-[1.25rem] shadow-[0_8px_32px_rgba(0,0,0,0.2)] relative overflow-hidden">
                <div className="absolute bottom-0 left-0 w-40 h-40 bg-gradient-to-tr from-sky-500/5 to-transparent blur-3xl rounded-full -translate-x-1/2 translate-y-1/2 pointer-events-none" />

                <div className="flex items-center justify-between mb-4 relative z-10 border-b border-white/[0.04] pb-3">
                    <h4 className="text-white/90 flex items-center gap-2 font-semibold font-inter text-[13px] tracking-wide">
                        <Activity className="w-3.5 h-3.5 text-sky-400/80" />
                        Analytics
                    </h4>
                </div>

                <div className="space-y-2 relative z-10">
                    {/* Derived Insights */}
                    <AnalyticsRow icon={Zap} label="Raw Score" value={rawScore.toString()} hint="likes + comments×3 + shares×5" />
                    {engagementRate && (
                        <AnalyticsRow icon={Target} label="Engagement Rate" value={`${engagementRate}%`} accent="text-teal-400" />
                    )}
                    {interactionsPerHour && (
                        <AnalyticsRow icon={Flame} label="Interactions / hr" value={interactionsPerHour} accent="text-amber-400" />
                    )}
                    <AnalyticsRow icon={Clock} label="Post Age" value={getPostAgeLabel(post.created_at)} />
                    {postAgeHours > 0 && (
                        <AnalyticsRow icon={Calendar} label="Hours Live" value={`${postAgeHours}h`} />
                    )}
                    {post.hashtags && post.hashtags.length > 0 && (
                        <AnalyticsRow icon={Hash} label="Hashtags" value={post.hashtags.length.toString()} />
                    )}
                </div>
            </Card>

            {/* ─── Graph API Insights (Reach, Impressions, etc.) ─── */}
            {hasInsights(post) && (
                <Card className="p-5 md:p-6 bg-[#202128] border border-white/[0.04] rounded-[1.25rem] shadow-[0_8px_32px_rgba(0,0,0,0.2)] relative overflow-hidden">
                    <div className="flex items-center justify-between mb-4 relative z-10 border-b border-white/[0.04] pb-3">
                        <h4 className="text-white/90 flex items-center gap-2 font-semibold font-inter text-[13px] tracking-wide">
                            <BarChart3 className="w-3.5 h-3.5 text-fuchsia-400/80" />
                            Performance
                        </h4>
                    </div>

                    <div className="grid grid-cols-2 gap-3 relative z-10">
                        {(post.reach ?? 0) > 0 && <MetricTile icon={Eye} label="Reach" value={post.reach!} colorClass="text-indigo-400" bgClass="bg-indigo-400/10" />}
                        {(post.impressions ?? 0) > 0 && <MetricTile icon={BarChart3} label="Impressions" value={post.impressions!} colorClass="text-fuchsia-400" bgClass="bg-fuchsia-400/10" />}
                        {(post.clicks ?? 0) > 0 && <MetricTile icon={MousePointerClick} label="Clicks" value={post.clicks!} colorClass="text-amber-400" bgClass="bg-amber-400/10" />}
                        {(post.engaged_users ?? 0) > 0 && <MetricTile icon={Users} label="Engaged" value={post.engaged_users!} colorClass="text-teal-400" bgClass="bg-teal-400/10" />}
                        {(post.video_views ?? 0) > 0 && <MetricTile icon={Play} label="Views" value={post.video_views!} colorClass="text-cyan-400" bgClass="bg-cyan-400/10" />}
                        {reachRate && <MetricTile icon={Target} label="Reach Rate" value={parseInt(reachRate)} colorClass="text-violet-400" bgClass="bg-violet-400/10" suffix="%" />}
                    </div>
                </Card>
            )}

            {/* ─── Quick Actions ─── */}
            <Card className="p-5 md:p-6 bg-[#202128] border border-white/[0.04] rounded-[1.25rem] shadow-[0_8px_32px_rgba(0,0,0,0.2)] flex flex-col gap-3.5 relative overflow-hidden">
                <div className="absolute top-1/2 right-0 w-40 h-40 bg-gradient-to-bl from-white/5 to-transparent blur-3xl rounded-full translate-x-1/2 -translate-y-1/2 pointer-events-none" />

                <div className="border-b border-white/[0.04] pb-3 relative z-10">
                    <h4 className="text-white/90 flex items-center gap-2 font-semibold font-inter text-[13px] tracking-wide">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400/80" />
                        Manage Post
                    </h4>
                </div>

                <div className="relative z-10 space-y-2.5">
                    <button
                        onClick={onStartEdit}
                        disabled={isEditing || isDeleting}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white/[0.03] hover:bg-white/[0.08] text-slate-200 hover:text-white text-[13px] font-medium rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed border border-white/[0.08] hover:border-white/[0.15] active:scale-[0.98]"
                    >
                        <Pencil className="w-3.5 h-3.5 text-slate-400" /> Edit Content
                    </button>
                    <button
                        onClick={onDelete}
                        disabled={isEditing || isDeleting}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-500/5 hover:bg-red-500/15 text-red-500/90 hover:text-red-400 text-[13px] font-medium rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed border border-red-500/10 hover:border-red-500/30 active:scale-[0.98]"
                    >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Post
                    </button>
                    {deleteError && (
                        <div className="p-3 mt-1 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400 font-medium text-center">
                            {deleteError}
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );
};

/* ── Helper: Check if post has any Graph API insights ── */
const hasInsights = (post: CachedPost): boolean =>
    (post.reach ?? 0) > 0 ||
    (post.impressions ?? 0) > 0 ||
    (post.clicks ?? 0) > 0 ||
    (post.engaged_users ?? 0) > 0 ||
    (post.video_views ?? 0) > 0;

/* ── Compact Stat (Inline row chip) ── */
const CompactStat = ({ icon: Icon, value, color, bg }: {
    icon: LucideIcon; value: number; color: string; bg: string;
}) => (
    <div className="flex items-center gap-1.5">
        <div className={`p-1 rounded-md ${bg}`}>
            <Icon className={`w-3 h-3 ${color}`} />
        </div>
        <span className="text-xs font-semibold text-white/80 tabular-nums">{formatNumber(value)}</span>
    </div>
);

/* ── Analytics Row (Key-value pair) ── */
const AnalyticsRow = ({ icon: Icon, label, value, hint, accent }: {
    icon: LucideIcon; label: string; value: string; hint?: string; accent?: string;
}) => (
    <div className="flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-white/[0.02] transition-colors group">
        <div className="flex items-center gap-2.5 min-w-0">
            <Icon className="w-3.5 h-3.5 text-white/30 shrink-0 group-hover:text-white/50 transition-colors" />
            <span className="text-[12px] text-white/50 font-medium truncate">{label}</span>
        </div>
        <div className="flex flex-col items-end shrink-0">
            <span className={`text-[13px] font-semibold tabular-nums ${accent || 'text-white/80'}`}>{value}</span>
            {hint && <span className="text-[9px] text-white/25 font-medium">{hint}</span>}
        </div>
    </div>
);

/* ── Metric Tile (Compact Graph API stat) ── */
const MetricTile = ({ icon: Icon, label, value, colorClass, bgClass, suffix }: {
    icon: LucideIcon; label: string; value: number; colorClass: string; bgClass: string; suffix?: string;
}) => (
    <div className="flex flex-col items-start p-3 rounded-xl bg-white/[0.02] border border-white/[0.04] hover:bg-white/[0.05] hover:border-white/[0.08] transition-all cursor-default group">
        <div className={`p-1.5 rounded-lg ${bgClass} ${colorClass} mb-2 group-hover:scale-110 transition-transform duration-300`}>
            <Icon className="w-3.5 h-3.5" />
        </div>
        <span className="text-base font-semibold text-white/95 tracking-tight mb-0.5 tabular-nums">
            {formatNumber(value)}{suffix || ''}
        </span>
        <span className="text-[10px] text-slate-400 uppercase tracking-widest font-medium">
            {label}
        </span>
    </div>
);

export default PostSidebarRight;
