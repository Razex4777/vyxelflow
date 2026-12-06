import { useMemo, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, ConfirmDialog } from '@/global/components/ui';
import { usePage } from '@/global/contexts/PageContext';
import type { CachedPost } from '@/supabase/types/facebook_page.types';
import { ArrowLeft, Trash2 } from 'lucide-react';
import CrystalLoader from '@/global/components/ui/CrystalLoader';
import { deletePost, editPost } from '@/services/facebook-post-api';
import PostContentLeft from './PostContentLeft';
import PostSidebarRight from './PostSidebarRight';
import ShareSection from './ShareSection';
import CommentSection from './CommentSection';

const PostDetail = () => {
    const { postId } = useParams<{ postId: string }>();
    const navigate = useNavigate();
    const { selectedPage } = usePage();

    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [editedMessage, setEditedMessage] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [localPostOverrides, setLocalPostOverrides] = useState<Partial<CachedPost>>({});

    const post = useMemo<CachedPost | null>(() => {
        if (!selectedPage?.feed_cache || !postId) return null;
        // Deduplicate: a post can appear in both engaging and latest
        const postMap = new Map<string, CachedPost>();
        for (const p of selectedPage.feed_cache.engaging || []) postMap.set(p.id, p);
        for (const p of selectedPage.feed_cache.latest || []) {
            if (!postMap.has(p.id)) postMap.set(p.id, p);
        }
        const found = postMap.get(postId) || null;
        if (!found) return null;
        // Merge any local overrides (e.g. edited message)
        return { ...found, ...localPostOverrides };
    }, [selectedPage?.feed_cache, postId, localPostOverrides]);

    const token = selectedPage?.access_token || '';

    const handleDeleteRequest = useCallback(() => {
        setDeleteConfirmOpen(true);
    }, []);

    const handleConfirmDelete = useCallback(async () => {
        if (!post || !token) return;
        setDeleteConfirmOpen(false);
        setIsDeleting(true);
        setDeleteError(null);

        const result = await deletePost(post.id, token);
        setIsDeleting(false);

        if (result.success) {
            navigate('/dashboard/insights/facebook/content-analytics', { replace: true });
        } else {
            setDeleteError(result.error || 'Failed to delete post');
        }
    }, [post, token, navigate]);

    const handleStartEdit = useCallback(() => {
        if (!post) return;
        setEditedMessage(post.message || '');
        setIsEditing(true);
        setSaveError(null);
    }, [post]);

    const handleCancelEdit = useCallback(() => {
        setIsEditing(false);
        setEditedMessage('');
        setSaveError(null);
    }, []);

    const handleSaveEdit = useCallback(async () => {
        if (!post || !token || !editedMessage.trim()) return;
        setIsSaving(true);
        setSaveError(null);
        const result = await editPost(post.id, editedMessage.trim(), token);
        setIsSaving(false);

        if (result.success) {
            // Update local state so the user sees the change immediately
            setLocalPostOverrides(prev => ({ ...prev, message: editedMessage.trim() }));
            setIsEditing(false);
        } else {
            setSaveError(result.error || 'Failed to save changes');
        }
    }, [post, token, editedMessage]);

    const goBack = () => navigate('/dashboard/insights/facebook/content-analytics');

    // ── No page selected ──
    if (!selectedPage) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] animate-in fade-in duration-500">
                <p className="text-white/40 font-inter">Select a Facebook page first.</p>
            </div>
        );
    }

    // ── Post not found ──
    if (!post) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] gap-4 animate-in fade-in duration-500">
                <p className="text-white/50 font-inter text-sm">Post not found in cache.</p>
                <button onClick={goBack} className="flex items-center gap-2 text-blue-400 hover:text-blue-300 text-sm font-inter transition-colors">
                    <ArrowLeft className="w-4 h-4" /> Back to Content Analytics
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-10 max-w-[1600px] mx-auto animate-in fade-in duration-500 xl:px-4">
            {/* Back navigation */}
            <button
                onClick={goBack}
                className="flex items-center gap-2 text-white/50 hover:text-white text-sm font-inter transition-colors group mb-2"
            >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
                Content Analytics
            </button>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                {/* Left side: Post visual, stats, text */}
                <div className="xl:col-span-7 space-y-6">
                    <PostContentLeft
                        post={post}
                        isEditing={isEditing}
                        editedMessage={editedMessage}
                        isSaving={isSaving}
                        saveError={saveError}
                        onEditedMessageChange={setEditedMessage}
                        onStartEdit={handleStartEdit}
                        onCancelEdit={handleCancelEdit}
                        onSaveEdit={handleSaveEdit}
                    />
                </div>

                {/* Right side: Score banner, actions, comments */}
                <div className="xl:col-span-5 space-y-6">
                    <PostSidebarRight
                        post={post}
                        isDeleting={isDeleting}
                        deleteError={deleteError}
                        onDelete={handleDeleteRequest}
                        onStartEdit={handleStartEdit}
                        isEditing={isEditing}
                    />

                    {/* Shares Section — who shared this post */}
                    {token ? (
                        <ShareSection postId={post.id} token={token} shareCount={post.shares} />
                    ) : null}

                    {/* Comments Section */}
                    {token ? (
                        <CommentSection postId={post.id} token={token} />
                    ) : (
                        <Card className="p-6 bg-[#202128] border border-white/10">
                            <p className="text-white/40 text-sm font-inter text-center">
                                Page access token unavailable. Cannot load comments.
                            </p>
                        </Card>
                    )}
                </div>
            </div>

            {/* Confirm Delete Dialog */}
            <ConfirmDialog
                open={deleteConfirmOpen}
                onClose={() => setDeleteConfirmOpen(false)}
                onConfirm={handleConfirmDelete}
                loading={isDeleting}
                title="Delete Post"
                message="Are you sure you want to permanently delete this post from Facebook? This cannot be undone."
                variant="danger"
                icon={<Trash2 className="w-6 h-6" />}
            />

            {/* Loading overlay for delete (fallback if dialog closes early) */}
            {isDeleting && !deleteConfirmOpen && (
                <div className="fixed inset-0 z-[9999] bg-black/80 flex items-center justify-center">
                    <div className="flex bg-neutral-900 border border-white/10 shadow-2xl rounded-2xl p-6 items-center gap-4 text-white font-inter">
                        <CrystalLoader size={24} />
                        <span className="font-semibold text-lg">Deleting post...</span>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PostDetail;
