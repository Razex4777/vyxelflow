/**
 * Studio · PostActivityCard
 * ─────────────────────────────────────────────────────────────────────────
 * One row in the activity feed. Looks like a compressed FB post + a strip
 * of REAL metrics underneath. Renders:
 *   - page header (avatar + name + timestamp)
 *   - caption (truncated)
 *   - hero image when available (full_picture or first attachment)
 *   - reaction emoji breakdown
 *   - bottom strip: comments / shares / reach / impressions / clicks /
 *     engaged users + a "View on Facebook" link
 *
 * Razex Xelite — pure render.
 */

import { motion } from 'framer-motion';
import {
    ThumbsUp, MessageCircle, Share2, Eye, Zap, MousePointerClick, Users,
    ExternalLink, Globe,
} from 'lucide-react';
import type { StudioActivityPost } from '../../../../../../supabase/studio';

interface PostActivityCardProps {
    post: StudioActivityPost;
    pageName: string;
    pageAvatarUrl: string | null;
}

function compact(n: number | null | undefined): string {
    if (n == null) return '—';
    if (n < 1000) return String(n);
    if (n < 10_000) return (n / 1000).toFixed(1) + 'K';
    if (n < 1_000_000) return Math.round(n / 1000) + 'K';
    return (n / 1_000_000).toFixed(1) + 'M';
}

function relative(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const sec = Math.max(1, Math.round((Date.now() - d.getTime()) / 1000));
    if (sec < 60) return `${sec}s`;
    const min = Math.round(sec / 60);
    if (min < 60) return `${min}m`;
    const hr = Math.round(min / 60);
    if (hr < 24) return `${hr}h`;
    const day = Math.round(hr / 24);
    if (day < 7) return `${day}d`;
    return d.toLocaleDateString();
}

const REACTION_EMOJI: Array<{ key: keyof StudioActivityPost['counts']['reactions_by_type']; emoji: string }> = [
    { key: 'like', emoji: '👍' },
    { key: 'love', emoji: '❤️' },
    { key: 'care', emoji: '🤗' },
    { key: 'haha', emoji: '😂' },
    { key: 'wow', emoji: '😮' },
    { key: 'sad', emoji: '😢' },
    { key: 'angry', emoji: '😡' },
];

export const PostActivityCard = ({ post, pageName, pageAvatarUrl }: PostActivityCardProps) => {
    const heroImage = post.full_picture || post.attachments[0]?.media_image || null;
    const truncated = post.message && post.message.length > 280
        ? post.message.slice(0, 280).trim() + '…'
        : post.message;

    const reactionStrip = REACTION_EMOJI
        .map((r) => ({ ...r, count: post.counts.reactions_by_type[r.key] }))
        .filter((r) => r.count > 0)
        .sort((a, b) => b.count - a.count);

    const metrics = [
        { icon: ThumbsUp, label: 'Reactions', value: post.counts.total_reactions, tone: 'text-pink-300' },
        { icon: MessageCircle, label: 'Comments', value: post.counts.comments, tone: 'text-blue-300' },
        { icon: Share2, label: 'Shares', value: post.counts.shares, tone: 'text-violet-300' },
        { icon: Eye, label: 'Reach', value: post.insights.reach, tone: 'text-[#c5f04a]' },
        { icon: Zap, label: 'Impressions', value: post.insights.impressions, tone: 'text-orange-300' },
        { icon: MousePointerClick, label: 'Clicks', value: post.insights.clicks, tone: 'text-cyan-300' },
        { icon: Users, label: 'Engaged', value: post.insights.engaged_users, tone: 'text-amber-300' },
    ];

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-2xl border border-white/[0.06] bg-[#0d0e13]/65 backdrop-blur-sm overflow-hidden"
        >
            {/* ── Header ───────────────────────────────────────────────── */}
            <div className="flex items-center gap-2.5 px-4 pt-3.5 pb-2.5">
                <div className="w-9 h-9 rounded-full overflow-hidden bg-white/[0.04] border border-white/[0.06] shrink-0">
                    {pageAvatarUrl ? (
                        <img src={pageAvatarUrl} alt={pageName} className="w-full h-full object-cover" />
                    ) : (
                        <div className="w-full h-full bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center text-white text-xs font-bold">
                            {pageName.charAt(0).toUpperCase()}
                        </div>
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-white truncate">{pageName}</div>
                    <div className="flex items-center gap-1 text-[10.5px] text-white/40">
                        <span>{relative(post.created_time)}</span>
                        <span aria-hidden>·</span>
                        <Globe className="w-2.5 h-2.5" />
                        {post.status_type && (
                            <>
                                <span aria-hidden>·</span>
                                <span className="font-mono lowercase">{post.status_type.replace(/_/g, ' ')}</span>
                            </>
                        )}
                    </div>
                </div>
                {post.permalink_url && (
                    <a
                        href={post.permalink_url}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold text-white/55 hover:text-white border border-transparent hover:border-white/[0.08] hover:bg-white/[0.03] transition-colors"
                    >
                        <ExternalLink className="w-3 h-3" />
                        FB
                    </a>
                )}
            </div>

            {/* ── Caption ─────────────────────────────────────────────── */}
            {truncated && (
                <div className="px-4 pb-3">
                    <p className="text-[13px] text-white/85 leading-relaxed whitespace-pre-wrap break-words">
                        {truncated}
                    </p>
                </div>
            )}

            {/* ── Hero image (when present) ────────────────────────────── */}
            {heroImage && (
                <div className="bg-black/30 border-y border-white/[0.04]">
                    <img
                        src={heroImage}
                        alt="post media"
                        className="w-full max-h-[420px] object-cover"
                        loading="lazy"
                    />
                </div>
            )}

            {/* ── Reactions strip ──────────────────────────────────────── */}
            {reactionStrip.length > 0 && (
                <div className="px-4 py-2.5 border-b border-white/[0.04] flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    {reactionStrip.map((r) => (
                        <span key={r.key} className="inline-flex items-center gap-1 text-[12px] text-white/65">
                            <span className="text-[14px]">{r.emoji}</span>
                            <span className="tabular-nums">{compact(r.count)}</span>
                        </span>
                    ))}
                </div>
            )}

            {/* ── Metrics grid ─────────────────────────────────────────── */}
            <div className="grid grid-cols-3 sm:grid-cols-7 gap-px bg-white/[0.03]">
                {metrics.map((m) => {
                    const Icon = m.icon;
                    return (
                        <div
                            key={m.label}
                            className="group relative bg-[#0d0e13]/60 px-3 py-2.5 flex flex-col items-center text-center"
                        >
                            <Icon className={['w-3.5 h-3.5 mb-1', m.tone].join(' ')} strokeWidth={1.8} />
                            <div className="text-[13px] font-semibold tabular-nums text-white">
                                {compact(m.value)}
                            </div>
                            <div className="text-[9.5px] font-bold uppercase tracking-wider text-white/35 mt-0.5">
                                {m.label}
                            </div>
                            <span className="kb-tooltip kb-tooltip-top">{m.label}</span>
                        </div>
                    );
                })}
            </div>
        </motion.div>
    );
};
