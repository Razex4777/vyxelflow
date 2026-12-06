import { useRef } from 'react';
import { Card } from '@/global/components/ui';
import CrystalLoader from '@/global/components/ui/CrystalLoader';
import type { CachedPost } from '@/supabase/types/facebook_page.types';
import { Image, Film, Play, Link2, Type, BarChart3, ExternalLink, Check, ChevronLeft, ChevronRight, MessageSquare, Heart, Share2, Pin, AlertCircle } from 'lucide-react';
import { formatDistanceToNow, parseISO, isValid } from 'date-fns';
import { getCloudflareProxiedUrl } from '@/supabase/core/client';

const TYPE_ICON_MAP: Record<string, { icon: typeof Image; color: string; bg: string }> = {
    photo: { icon: Image, color: 'text-sky-400', bg: 'bg-sky-400/10 border-sky-400/20' },
    video: { icon: Film, color: 'text-teal-400', bg: 'bg-teal-400/10 border-teal-400/20' },
    reel: { icon: Play, color: 'text-fuchsia-400', bg: 'bg-fuchsia-400/10 border-fuchsia-400/20' },
    link: { icon: Link2, color: 'text-emerald-400', bg: 'bg-emerald-400/10 border-emerald-400/20' },
    status: { icon: Type, color: 'text-slate-400', bg: 'bg-slate-400/10 border-slate-400/20' },
    post: { icon: BarChart3, color: 'text-indigo-400', bg: 'bg-indigo-400/10 border-indigo-400/20' },
};

const formatSafeDistance = (dateStr: string | null | undefined): string => {
    if (!dateStr) return '';
    try {
        const parsed = typeof dateStr === 'string' && dateStr.includes('T') ? parseISO(dateStr) : new Date(dateStr);
        return isValid(parsed) ? formatDistanceToNow(parsed, { addSuffix: true }) : '';
    } catch { return ''; }
};

interface PostContentLeftProps {
    post: CachedPost;
    isEditing: boolean;
    editedMessage: string;
    isSaving: boolean;
    saveError: string | null;
    onEditedMessageChange: (val: string) => void;
    onStartEdit: () => void;
    onCancelEdit: () => void;
    onSaveEdit: () => void;
}

const PostContentLeft = ({
    post, isEditing, editedMessage, isSaving, saveError,
    onEditedMessageChange, onStartEdit: _onStartEdit, onCancelEdit, onSaveEdit
}: PostContentLeftProps) => {
    const typeCfg = TYPE_ICON_MAP[post.type] || TYPE_ICON_MAP.post;
    const TypeIcon = typeCfg.icon;

    const scrollRef = useRef<HTMLDivElement>(null);
    const scroll = (direction: 'left' | 'right') => {
        if (scrollRef.current) {
            const width = scrollRef.current.clientWidth;
            scrollRef.current.scrollBy({ left: direction === 'left' ? -width : width, behavior: 'smooth' });
        }
    };

    return (
        <Card className="p-0 bg-[#1a1b23] border border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.4)] overflow-hidden flex flex-col h-full rounded-[1.5rem] relative">

            {/* Ambient Background Glow (Teal/Blue Accent) */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[120%] h-64 bg-gradient-to-b from-[#0F766E]/10 via-[#0369A1]/5 to-transparent blur-3xl rounded-[100%] pointer-events-none" />

            {/* Header Section */}
            <div className="p-6 md:p-8 flex flex-col sm:flex-row sm:items-start justify-between gap-4 relative z-10 border-b border-white/[0.04]">
                <div className="flex gap-5 items-center">
                    <div className={`w-14 h-14 shrink-0 rounded-[1.25rem] border shadow-[inset_0_1px_1px_rgba(255,255,255,0.1)] flex items-center justify-center ${typeCfg.bg}`}>
                        <TypeIcon className={`w-6 h-6 drop-shadow-sm ${typeCfg.color}`} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-3 flex-wrap">
                            <h2 className="text-xl font-semibold font-inter tracking-tight text-white/95 capitalize leading-none">
                                {post.type} Post
                            </h2>
                            {post.is_pinned && (
                                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20 uppercase tracking-widest leading-none">
                                    <Pin className="w-3 h-3" /> Pinned
                                </span>
                            )}
                        </div>
                        <p className="text-sm text-slate-400 font-medium tracking-wide flex items-center gap-2">
                            {formatSafeDistance(post.created_at)}
                        </p>
                    </div>
                </div>

                {post.permalink && (
                    <a
                        href={post.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 px-4 py-2 bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] rounded-xl text-sm text-slate-200 font-medium transition-all shadow-sm hover:shadow-md active:scale-95 group shrink-0"
                    >
                        View Original <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-slate-200 transition-colors" />
                    </a>
                )}
            </div>

            {/* Media Gallery (If exists) - Refined Navigation & Sizing */}
            {post.media_urls && post.media_urls.length > 0 && (
                <div className="relative w-full bg-[#020304] border-b border-white/[0.04] flex items-center justify-center min-h-[350px] max-h-[500px] overflow-hidden group/gallery">

                    {/* Number of Attachments Badge */}
                    {post.media_urls.length > 1 && (
                        <div className="absolute top-4 left-6 z-30 px-3 py-1.5 bg-[#1a1b23] rounded-lg border border-white/10 text-[11px] font-medium tracking-wide text-white/80 shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
                            {post.media_urls.length} Attachments
                        </div>
                    )}

                    {/* Navigation Buttons (Only visible on hover when > 1 media items) */}
                    {post.media_urls.length > 1 && (
                        <>
                            <button
                                onClick={() => scroll('left')}
                                className="absolute left-4 top-1/2 -translate-y-1/2 z-30 p-2.5 rounded-full bg-[#1a1b23] hover:bg-[#202128] text-white/90 opacity-0 group-hover/gallery:opacity-100 transition-all border border-white/10 shadow-[0_4px_16px_rgba(0,0,0,0.5)] hover:scale-110 active:scale-95 translate-x-4 group-hover/gallery:translate-x-0"
                                aria-label="Previous Media"
                            >
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                            <button
                                onClick={() => scroll('right')}
                                className="absolute right-4 top-1/2 -translate-y-1/2 z-30 p-2.5 rounded-full bg-[#1a1b23] hover:bg-[#202128] text-white/90 opacity-0 group-hover/gallery:opacity-100 transition-all border border-white/10 shadow-[0_4px_16px_rgba(0,0,0,0.5)] hover:scale-110 active:scale-95 -translate-x-4 group-hover/gallery:translate-x-0"
                                aria-label="Next Media"
                            >
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </>
                    )}

                    {/* Media Scroller - Hidden scrollbar, driven by buttons */}
                    <div
                        ref={scrollRef}
                        className="flex overflow-x-hidden snap-x snap-mandatory scroll-smooth w-full h-full relative z-10"
                        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }} // Hide scrollbar for Firefox/IE
                    >
                        {/* Hide scrollbar for Webkit */}
                        <style>{`
                            .overflow-x-hidden::-webkit-scrollbar { display: none; }
                        `}</style>

                        {post.media_urls.map((media, idx) => (
                            <div key={idx} className="min-w-full flex-shrink-0 snap-center relative flex items-center justify-center p-4">
                                {post.type === 'video' || post.type === 'reel' ? (
                                    <video
                                        src={getCloudflareProxiedUrl(media.url) || ''}
                                        controls
                                        className="max-w-full max-h-[460px] object-contain rounded-xl shadow-lg ring-1 ring-white/5"
                                    />
                                ) : (
                                    <img
                                        src={getCloudflareProxiedUrl(media.url) || ''}
                                        alt={`Post attachment ${idx + 1}`}
                                        className="max-w-full max-h-[460px] object-contain rounded-xl shadow-lg ring-1 ring-white/5"
                                        onError={(e) => e.currentTarget.style.display = 'none'}
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Post Content & Actions */}
            <div className="p-6 md:p-8 flex-1 flex flex-col relative z-10 bg-transparent">
                {isEditing ? (
                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="relative group">
                            <textarea
                                value={editedMessage}
                                onChange={(e) => onEditedMessageChange(e.target.value)}
                                className="w-full bg-white/[0.03] border border-white/[0.08] rounded-2xl p-5 text-sm md:text-base text-slate-200 font-inter resize-none focus:border-teal-500/50 focus:bg-white/[0.05] focus:ring-4 focus:ring-teal-500/10 outline-none min-h-[180px] transition-all leading-relaxed shadow-[inset_0_2px_4px_rgba(0,0,0,0.2)]"
                                disabled={isSaving}
                                placeholder="Refine your creative post..."
                            />
                        </div>
                        {saveError && (
                            <div className="text-sm font-medium bg-red-500/10 text-red-400 border border-red-500/20 px-4 py-3 rounded-xl flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 text-red-500 shrink-0" /> {saveError}
                            </div>
                        )}
                        <div className="flex justify-end gap-3 pt-4 border-t border-white/[0.04]">
                            <button
                                onClick={onCancelEdit}
                                disabled={isSaving}
                                className="px-5 py-2.5 bg-transparent hover:bg-white/[0.05] border border-transparent hover:border-white/[0.08] text-slate-300 font-medium rounded-xl text-sm transition-all disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={onSaveEdit}
                                disabled={isSaving || !editedMessage.trim()}
                                className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white font-medium text-sm rounded-xl transition-all shadow-[0_2px_12px_rgba(13,148,136,0.3)] disabled:opacity-50 disabled:cursor-not-allowed transform active:scale-95"
                            >
                                {isSaving ? <CrystalLoader size={16} /> : <Check className="w-4 h-4" />}
                                Save Content
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-6 flex-1 flex flex-col">
                        <div className="prose prose-invert max-w-none text-sm md:text-base text-slate-300 leading-relaxed font-inter font-normal whitespace-pre-wrap selection:bg-teal-500/30 w-full min-h-[100px]">
                            {post.message || <span className="text-slate-500 italic font-medium">No text content provided.</span>}
                        </div>

                        {/* Hashtags */}
                        {post.hashtags && post.hashtags.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-2">
                                {post.hashtags.map((tag) => (
                                    <span key={tag} className="text-[13px] px-3 py-1.5 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20 font-medium hover:bg-teal-500/20 transition-all cursor-default select-all">
                                        #{tag}
                                    </span>
                                ))}
                            </div>
                        )}

                        <div className="flex-1" /> {/* Push stats to bottom */}

                        {/* Quick Stats — Compact Inline Chips */}
                        <div className="flex items-center gap-4 pt-4 mt-4 border-t border-white/[0.06]">
                            <div className="flex items-center gap-1.5 cursor-default">
                                <div className="p-1 rounded-md bg-rose-400/10">
                                    <Heart className="w-3 h-3 text-rose-400" />
                                </div>
                                <span className="font-semibold text-white/80 text-xs tabular-nums">{(Number(post.likes) || 0).toLocaleString()}</span>
                            </div>
                            <div className="flex items-center gap-1.5 cursor-default">
                                <div className="p-1 rounded-md bg-sky-400/10">
                                    <MessageSquare className="w-3 h-3 text-sky-400" />
                                </div>
                                <span className="font-semibold text-white/80 text-xs tabular-nums">{(Number(post.comments) || 0).toLocaleString()}</span>
                            </div>
                            <div className="flex items-center gap-1.5 cursor-default">
                                <div className="p-1 rounded-md bg-emerald-400/10">
                                    <Share2 className="w-3 h-3 text-emerald-400" />
                                </div>
                                <span className="font-semibold text-white/80 text-xs tabular-nums">{(Number(post.shares) || 0).toLocaleString()}</span>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </Card>
    );
};

export default PostContentLeft;
