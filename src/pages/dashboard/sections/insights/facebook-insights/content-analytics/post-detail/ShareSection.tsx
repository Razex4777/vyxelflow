import { useState, useCallback, useEffect } from 'react';
import { Card } from '@/global/components/ui';
import CrystalLoader from '@/global/components/ui/CrystalLoader';
import {
    Share2, ChevronDown, Loader2, ExternalLink, User,
} from 'lucide-react';
import { formatDistanceToNow, parseISO, isValid } from 'date-fns';
import { fetchPostShares, type GraphSharedPost } from '@/services/facebook-post-api';

const formatSafeDistance = (dateStr: string | null | undefined): string => {
    if (!dateStr) return '';
    try {
        const parsed = typeof dateStr === 'string' && dateStr.includes('T') ? parseISO(dateStr) : new Date(dateStr);
        return isValid(parsed) ? formatDistanceToNow(parsed, { addSuffix: true }) : '';
    } catch { return ''; }
};

interface ShareSectionProps {
    postId: string;
    token: string;
    shareCount?: number;
}

const ShareSection = ({ postId, token, shareCount }: ShareSectionProps) => {
    const [shares, setShares] = useState<GraphSharedPost[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [nextCursor, setNextCursor] = useState<string | undefined>();
    const [loadingMore, setLoadingMore] = useState(false);

    const loadShares = useCallback(async (cursor?: string) => {
        const isInitial = !cursor;
        if (isInitial) setIsLoading(true);
        else setLoadingMore(true);

        const result = await fetchPostShares(postId, token, cursor);

        if (result.error) {
            setLoadError(result.error);
        } else {
            setShares(prev => isInitial ? result.shares : [...prev, ...result.shares]);
            setNextCursor(result.nextCursor);
            setLoadError(null);
        }

        if (isInitial) setIsLoading(false);
        else setLoadingMore(false);
    }, [postId, token]);

    useEffect(() => { loadShares(); }, [loadShares]);

    return (
        <Card className="p-5 bg-[#202128] border border-white/10 !overflow-visible">
            <div className="flex items-center gap-2 mb-4 border-b border-white/[0.04] pb-3">
                <Share2 className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-orbitron font-bold text-white tracking-wide">
                    Shares
                </h3>
                <span className="text-[10px] text-white/30 font-mono ml-1">
                    {shares.length} loaded{shareCount ? ` of ${shareCount}` : ''}
                </span>
            </div>

            {/* Info banner */}
            {!isLoading && !loadError && shares.length === 0 && shareCount && shareCount > 0 && (
                <div className="mb-4 p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
                    <p className="text-[11px] text-blue-200/60 font-inter leading-relaxed">
                        This post has {shareCount} shares, but none are publicly visible.
                        Shares with private privacy settings are not accessible via the Graph API.
                    </p>
                </div>
            )}

            {/* Loading state */}
            {isLoading && (
                <div className="flex items-center justify-center py-8">
                    <CrystalLoader size={60} />
                </div>
            )}

            {/* Error state */}
            {loadError && !isLoading && (
                <div className="text-center py-6">
                    <p className="text-sm text-red-400/70 font-inter mb-2">{loadError}</p>
                    <button
                        onClick={() => loadShares()}
                        className="text-xs text-blue-400 hover:text-blue-300 font-inter transition-colors"
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* Empty state */}
            {!isLoading && !loadError && shares.length === 0 && (!shareCount || shareCount === 0) && (
                <div className="text-center py-8">
                    <Share2 className="w-6 h-6 text-white/10 mx-auto mb-2" />
                    <p className="text-xs text-white/30 font-inter">No public shares on this post yet.</p>
                </div>
            )}

            {/* Shares list */}
            {!isLoading && shares.length > 0 && (
                <div className="space-y-3">
                    {shares.map((share) => (
                        <ShareRow key={share.id} share={share} />
                    ))}
                </div>
            )}

            {/* Load more */}
            {nextCursor && !isLoading && (
                <button
                    onClick={() => loadShares(nextCursor)}
                    disabled={loadingMore}
                    className="w-full mt-4 flex items-center justify-center gap-2 py-2 text-xs text-white/40 hover:text-white/60 font-inter transition-colors"
                >
                    {loadingMore ? <Loader2 className="w-3 h-3 animate-spin" /> : <ChevronDown className="w-3 h-3" />}
                    Load more shares
                </button>
            )}
        </Card>
    );
};

/* ── Single Share Row ── */

interface ShareRowProps {
    share: GraphSharedPost;
}

const ShareRow = ({ share }: ShareRowProps) => {
    const avatarUrl = share.from?.picture?.data?.url;

    return (
        <div className="group rounded-xl p-3 bg-white/[0.03] hover:bg-white/[0.05] transition-colors">
            <div className="flex gap-3">
                {/* Avatar */}
                <div className="w-8 h-8 rounded-full bg-white/10 flex-shrink-0 overflow-hidden">
                    {avatarUrl ? (
                        <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : share.from?.name ? (
                        <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-white/30">
                            {share.from.name[0]}
                        </div>
                    ) : (
                        <div className="w-full h-full flex items-center justify-center bg-white/5">
                            <User className="w-3.5 h-3.5 text-white/20" />
                        </div>
                    )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                        <span className={`text-xs font-medium font-inter truncate ${share.from?.name ? 'text-white/70' : 'text-white/35 italic'}`}>
                            {share.from?.name || 'Facebook User'}
                        </span>
                        <span className="text-[10px] text-white/25 font-mono">
                            {formatSafeDistance(share.created_time)}
                        </span>
                    </div>

                    {share.message && (
                        <p className="text-sm text-white/60 font-inter leading-relaxed whitespace-pre-wrap break-words mb-2">
                            {share.message}
                        </p>
                    )}

                    {/* Link to original share */}
                    {share.permalink_url && (
                        <a
                            href={share.permalink_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-400/60 hover:text-emerald-400 font-inter transition-colors"
                        >
                            <ExternalLink className="w-3 h-3" />
                            View share
                        </a>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ShareSection;
