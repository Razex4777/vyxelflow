import { Card } from '@/global/components/ui';
import { usePage } from '@/global/contexts/PageContext';
import { useNavigate } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { formatDistanceToNow, parseISO, isValid } from 'date-fns';
import { getCloudflareProxiedUrl } from '@/supabase/core/client';

const formatSafeDistance = (dateStr: string | null | undefined): string => {
    if (!dateStr) return '';
    try {
        const parsed = typeof dateStr === 'string' && dateStr.includes('T') ? parseISO(dateStr) : new Date(dateStr);
        return isValid(parsed) ? formatDistanceToNow(parsed, { addSuffix: true }) : '';
    } catch {
        return '';
    }
};

export const ContentPerformance = () => {
    const { selectedPage } = usePage();
    const navigate = useNavigate();
    const posts = selectedPage?.feed_cache?.engaging || selectedPage?.feed_cache?.latest || [];

    return (
        <Card className="p-5 sm:p-6 bg-[#1a1b23] border border-white/[0.04] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)] hover:shadow-[0_4px_30px_-4px_rgba(197,240,74,0.15)] transition-all duration-300 relative overflow-hidden h-[400px]">
            <div className="mb-5 sm:mb-6 flex items-center justify-between">
                <div>
                    <h3 className="text-base font-bold text-white tracking-tight">
                        Content Intelligence
                    </h3>
                    <p className="text-xs text-neutral-500 font-medium mt-1">Top performing cached posts and Reels</p>
                </div>
            </div>

            <div className="flex flex-col gap-3 sm:gap-4 overflow-y-auto pr-2 h-[280px]">
                {posts.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-neutral-600 text-sm font-medium tracking-widest uppercase">
                        No cached content available
                    </div>
                ) : (
                    posts.map((post: any, index: number) => {
                        const safeId = post.id ?? index;
                        return (
                            <div key={safeId} className="bg-white/[0.02] border border-white/[0.04] rounded-xl p-3 sm:p-4 flex items-start gap-3 sm:gap-4 hover:bg-[#c5f04a]/[0.04] hover:border-[#c5f04a]/10 transition-all group cursor-pointer" onClick={() => { if (post.id) navigate(`/dashboard/insights/facebook/content-analytics/${post.id}`); }}>
                                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#c5f04a]/[0.06] border border-[#c5f04a]/10 flex-shrink-0 flex items-center justify-center overflow-hidden relative">
                                    <span className="text-neutral-500 text-xs font-medium absolute z-0 opacity-50">{post.type || 'TXT'}</span>
                                    {post.media_urls?.[0]?.url && (
                                        <img 
                                            src={getCloudflareProxiedUrl(post.media_urls[0].url) || ''} 
                                            alt="" 
                                            className="w-full h-full object-cover opacity-80 mix-blend-overlay group-hover:scale-110 transition-transform duration-500 relative z-10" 
                                            onError={(e) => e.currentTarget.style.display = 'none'}
                                        />
                                    )}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <h4 className="text-sm font-medium text-white line-clamp-1 mb-1 pr-4 relative">
                                        {post.message_summary || post.message || 'No description available'}
                                        <ExternalLink className="absolute right-0 top-0.5 w-3 h-3 text-neutral-500 group-hover:text-[#c5f04a] transition-colors" />
                                    </h4>
                                    <p className="text-xs text-neutral-500 font-medium mb-2 line-clamp-1">
                                        {formatSafeDistance(post.created_at)} {post.visual_summary && `• ${post.visual_summary}`}
                                    </p>

                                    <div className="flex items-center gap-3 sm:gap-4 text-xs font-medium flex-wrap">
                                        {post.likes > 0 && <div className="text-emerald-400">👍 {post.likes}</div>}
                                        {post.comments > 0 && <div className="text-blue-400">💬 {post.comments}</div>}
                                        {post.shares > 0 && <div className="text-indigo-400">🔄 {post.shares}</div>}
                                        {post.reach > 0 && <div className="text-cyan-400">👁 {post.reach.toLocaleString()}</div>}
                                        {post.clicks > 0 && <div className="text-amber-400">🖱 {post.clicks.toLocaleString()}</div>}
                                        {post.video_views > 0 && <div className="text-rose-400">▶ {post.video_views.toLocaleString()}</div>}
                                    </div>
                                </div>

                                {post.engagement_score > 0 && (
                                    <div className="flex flex-col items-end pl-2">
                                        <div className="text-[10px] text-neutral-500 mb-1">Score</div>
                                        <div className="text-lg font-bold text-[#c5f04a]">{post.engagement_score.toFixed(1)}</div>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </Card>
    );
};
