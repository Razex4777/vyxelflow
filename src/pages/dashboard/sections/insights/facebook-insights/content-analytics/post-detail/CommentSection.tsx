import { useState, useCallback, useEffect } from 'react';
import { Card } from '@/global/components/ui';
import CrystalLoader from '@/global/components/ui/CrystalLoader';
import {
    MessageSquare, Send, Loader2, EyeOff, Eye, Trash2,
    ThumbsUp, ChevronDown, Reply, MoreHorizontal, AlertTriangle, ExternalLink,
    User
} from 'lucide-react';
import { formatDistanceToNow, parseISO, isValid } from 'date-fns';
import {
    fetchPostComments, replyToComment, hideComment,
    deleteComment, likeComment,
    type GraphComment
} from '@/services/facebook-post-api';

const formatSafeDistance = (dateStr: string | null | undefined): string => {
    if (!dateStr) return '';
    try {
        const parsed = typeof dateStr === 'string' && dateStr.includes('T') ? parseISO(dateStr) : new Date(dateStr);
        return isValid(parsed) ? formatDistanceToNow(parsed, { addSuffix: true }) : '';
    } catch { return ''; }
};

interface CommentSectionProps {
    postId: string;
    token: string;
}

const CommentSection = ({ postId, token }: CommentSectionProps) => {
    const [comments, setComments] = useState<GraphComment[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [nextCursor, setNextCursor] = useState<string | undefined>();
    const [loadingMore, setLoadingMore] = useState(false);
    const [missingIdentity, setMissingIdentity] = useState(false);

    const loadComments = useCallback(async (cursor?: string) => {
        const isInitial = !cursor;
        if (isInitial) setIsLoading(true);
        else setLoadingMore(true);

        const result = await fetchPostComments(postId, token, cursor);

        if (result.error) {
            setLoadError(result.error);
        } else {
            setComments(prev => isInitial ? result.comments : [...prev, ...result.comments]);
            setNextCursor(result.nextCursor);
            setLoadError(null);
            if (result.missingIdentity) setMissingIdentity(true);
        }

        if (isInitial) setIsLoading(false);
        else setLoadingMore(false);
    }, [postId, token]);

    useEffect(() => { loadComments(); }, [loadComments]);

    return (
        <Card className="p-5 bg-[#202128] border border-white/10 !overflow-visible">
            <div className="flex items-center gap-2 mb-4">
                <MessageSquare className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-orbitron font-bold text-white tracking-wide">
                    Comments
                </h3>
                <span className="text-[10px] text-white/30 font-mono ml-1">
                    {comments.length} loaded
                </span>
            </div>

            {/* Permission warning — App in Development Mode */}
            {missingIdentity && (
                <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-amber-300/90 font-inter mb-1">
                                App in Development Mode
                            </p>
                            <p className="text-[11px] text-amber-200/60 font-inter leading-relaxed">
                                Commenter identities are hidden because the Meta App hasn't completed App Review for{' '}
                                <span className="font-mono text-amber-300/80">pages_read_user_content</span>.
                                In Development Mode, only comments from app role users (admin/tester) will show names.
                            </p>
                            <a
                                href="https://developers.facebook.com/apps"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 mt-2 text-[11px] text-amber-400 hover:text-amber-300 font-inter font-medium transition-colors"
                            >
                                <ExternalLink className="w-3 h-3" />
                                Complete App Review
                            </a>
                        </div>
                    </div>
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
                        onClick={() => loadComments()}
                        className="text-xs text-blue-400 hover:text-blue-300 font-inter transition-colors"
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* Empty state */}
            {!isLoading && !loadError && comments.length === 0 && (
                <div className="text-center py-8">
                    <MessageSquare className="w-6 h-6 text-white/10 mx-auto mb-2" />
                    <p className="text-xs text-white/30 font-inter">No comments on this post yet.</p>
                </div>
            )}

            {/* Comment list */}
            {!isLoading && comments.length > 0 && (
                <div className="space-y-3">
                    {comments.map((comment) => (
                        <CommentRow
                            key={comment.id}
                            comment={comment}
                            token={token}
                            onDeleted={(id) => setComments(prev => prev.filter(c => c.id !== id))}
                            onUpdated={(id, updates) =>
                                setComments(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c))
                            }
                        />
                    ))}
                </div>
            )}

            {/* Load more */}
            {nextCursor && !isLoading && (
                <button
                    onClick={() => loadComments(nextCursor)}
                    disabled={loadingMore}
                    className="w-full mt-4 flex items-center justify-center gap-2 py-2 text-xs text-white/40 hover:text-white/60 font-inter transition-colors"
                >
                    {loadingMore ? <Loader2 className="w-3 h-3 animate-spin" /> : <ChevronDown className="w-3 h-3" />}
                    Load more comments
                </button>
            )}
        </Card>
    );
};

/* ── Single Comment Row ── */

interface CommentRowProps {
    comment: GraphComment;
    token: string;
    onDeleted: (id: string) => void;
    onUpdated: (id: string, updates: Partial<GraphComment>) => void;
}

const CommentRow = ({ comment, token, onDeleted, onUpdated }: CommentRowProps) => {
    const [showReply, setShowReply] = useState(false);
    const [replyText, setReplyText] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [showActions, setShowActions] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const handleReply = async () => {
        if (!replyText.trim() || isSending) return;
        setIsSending(true);
        setActionError(null);
        const result = await replyToComment(comment.id, replyText.trim(), token);
        setIsSending(false);
        if (result.success) {
            setReplyText('');
            setShowReply(false);
            onUpdated(comment.id, { comment_count: comment.comment_count + 1 });
        } else {
            setActionError(result.error || 'Failed to reply');
        }
    };

    const handleHide = async () => {
        setActionLoading('hide');
        setActionError(null);
        const result = await hideComment(comment.id, !comment.is_hidden, token);
        setActionLoading(null);
        if (result.success) {
            onUpdated(comment.id, { is_hidden: !comment.is_hidden });
        } else {
            setActionError(result.error || 'Failed to toggle visibility');
        }
        setShowActions(false);
    };

    const handleDelete = async () => {
        const confirmed = window.confirm('Delete this comment permanently?');
        if (!confirmed) return;
        setActionLoading('delete');
        setActionError(null);
        const result = await deleteComment(comment.id, token);
        setActionLoading(null);
        if (result.success) {
            onDeleted(comment.id);
        } else {
            setActionError(result.error || 'Failed to delete comment');
        }
        setShowActions(false);
    };

    const handleLike = async () => {
        // Optimistic update
        const previousCount = comment.like_count;
        onUpdated(comment.id, { like_count: previousCount + 1 });
        setActionLoading('like');
        setActionError(null);
        const result = await likeComment(comment.id, token);
        setActionLoading(null);
        if (!result.success) {
            // Rollback on failure
            onUpdated(comment.id, { like_count: previousCount });
            setActionError(result.error || 'Failed to like');
        }
    };

    const avatarUrl = comment.from?.picture?.data?.url;

    return (
        <div className={`group relative rounded-xl p-3 transition-colors ${showActions ? 'z-50' : 'z-0'} ${comment.is_hidden ? 'bg-white/[0.02] opacity-60' : 'bg-white/[0.03] hover:bg-white/[0.05]'}`}>
            <div className="flex gap-3">
                {/* Avatar */}
                <div className="w-8 h-8 rounded-full bg-white/10 flex-shrink-0 overflow-hidden">
                    {avatarUrl ? (
                        <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : comment.from?.name ? (
                        <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-white/30">
                            {comment.from.name[0]}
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
                        <span className={`text-xs font-medium font-inter truncate ${comment.from?.name ? 'text-white/70' : 'text-white/35 italic'}`}>
                            {comment.from?.name || 'Facebook User'}
                        </span>
                        <span className="text-[10px] text-white/25 font-mono">
                            {formatSafeDistance(comment.created_time)}
                        </span>
                        {comment.is_hidden && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-yellow-500/10 text-yellow-400/60 border border-yellow-500/20">
                                Hidden
                            </span>
                        )}
                    </div>

                    <p className="text-sm text-white/60 font-inter leading-relaxed whitespace-pre-wrap break-words">
                        {comment.message}
                    </p>

                    {/* Inline metrics + actions */}
                    <div className="flex items-center gap-3 mt-2 text-[11px]">
                        {comment.like_count > 0 && (
                            <span className="flex items-center gap-1 text-white/30">
                                <ThumbsUp className="w-3 h-3" /> {comment.like_count}
                            </span>
                        )}
                        {comment.comment_count > 0 && (
                            <span className="flex items-center gap-1 text-white/30">
                                <Reply className="w-3 h-3" /> {comment.comment_count}
                            </span>
                        )}

                        {/* Action buttons — visible on hover */}
                        <div className="flex items-center gap-1 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                                onClick={() => setShowReply(!showReply)}
                                className="p-1 rounded hover:bg-white/10 text-white/30 hover:text-blue-400 transition-colors"
                                title="Reply"
                            >
                                <Reply className="w-3 h-3" />
                            </button>
                            <button
                                onClick={handleLike}
                                disabled={actionLoading === 'like'}
                                className="p-1 rounded hover:bg-white/10 text-white/30 hover:text-emerald-400 transition-colors disabled:opacity-50"
                                title="Like as Page"
                            >
                                {actionLoading === 'like' ? <Loader2 className="w-3 h-3 animate-spin" /> : <ThumbsUp className="w-3 h-3" />}
                            </button>

                            {/* More actions dropdown */}
                            <div className="relative">
                                <button
                                    onClick={() => setShowActions(!showActions)}
                                    className="p-1 rounded hover:bg-white/10 text-white/30 hover:text-white/60 transition-colors"
                                    title="More actions"
                                >
                                    <MoreHorizontal className="w-3 h-3" />
                                </button>
                                {showActions && (
                                    <>
                                        <div className="fixed inset-0 z-10" onClick={() => setShowActions(false)} />
                                        <div className="absolute right-0 top-full mt-1 z-20 w-36 bg-[#1a1a1d] border border-white/10 rounded-lg shadow-xl overflow-hidden">
                                            {comment.can_hide && (
                                                <button
                                                    onClick={handleHide}
                                                    disabled={!!actionLoading}
                                                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white/60 hover:bg-white/5 transition-colors disabled:opacity-50"
                                                >
                                                    {actionLoading === 'hide' ? <Loader2 className="w-3 h-3 animate-spin" /> : comment.is_hidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                                                    {comment.is_hidden ? 'Unhide' : 'Hide'}
                                                </button>
                                            )}
                                            {comment.can_remove && (
                                                <button
                                                    onClick={handleDelete}
                                                    disabled={!!actionLoading}
                                                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-400/70 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                                                >
                                                    {actionLoading === 'delete' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                                                    Delete
                                                </button>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Inline action error */}
                        {actionError && (
                            <p className="text-[10px] text-red-400/80 font-inter mt-1 animate-in fade-in duration-200">
                                {actionError}
                            </p>
                        )}
                    </div>

                    {/* Reply input */}
                    {showReply && (
                        <div className="flex items-center gap-2 mt-2">
                            <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleReply()}
                                placeholder="Reply as page..."
                                className="flex-1 bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white font-inter placeholder:text-white/20 outline-none focus:border-blue-500/50"
                                disabled={isSending}
                                autoFocus
                            />
                            <button
                                onClick={handleReply}
                                disabled={isSending || !replyText.trim()}
                                className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                                {isSending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default CommentSection;
