/**
 * Comment Bridge — Post Scope Section
 * ─────────────────────────────────────────────────────────────────────────
 * Lets the operator pick which posts the Bridge fires on:
 *   - All Posts (default)
 *   - Whitelist — only posts they tick
 *   - Blacklist — all posts EXCEPT the ones they tick
 *
 * Each row in whitelist mode can ALSO be expanded to override the
 * keywords / public_reply / private_intro for that single post.
 *
 * Razex Xelite — kept self-contained at <500 lines (it's a power feature,
 * complex but linear).
 */

import { useEffect, useMemo, useState } from 'react';
import {
    LayoutGrid, Globe, Filter, ShieldOff,
    ExternalLink, RefreshCw, Search, ChevronDown, Check, Settings2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/utils/cn';
import type {
    CommentBridgeConfig,
    CommentBridgeScopeMode,
    CommentBridgePostOverride,
} from '@/supabase/types/protocols.types';
import { usePage } from '@/global/contexts/PageContext';
import { getRecentPagePosts, type PickablePost } from '../api/posts';
import { PostOverrideEditor } from './PostOverrideEditor';
import { BulkApplyBar } from './BulkApplyBar';

interface Props {
    config: CommentBridgeConfig;
    onUpdate: (updates: Partial<CommentBridgeConfig>) => void;
}

const MODES: Array<{
    value: CommentBridgeScopeMode;
    label: string;
    description: string;
    Icon: typeof Globe;
    accent: string;
}> = [
        {
            value: 'all_posts',
            label: 'All Posts',
            description: 'Bridge fires on every page post (default)',
            Icon: Globe,
            accent: 'emerald',
        },
        {
            value: 'whitelist',
            label: 'Only Selected',
            description: 'Fire only on posts you pick below',
            Icon: Filter,
            accent: 'blue',
        },
        {
            value: 'blacklist',
            label: 'All Except…',
            description: 'Fire on every post except the ones you skip',
            Icon: ShieldOff,
            accent: 'rose',
        },
    ];

const ACCENT_RING: Record<string, string> = {
    emerald: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 ring-emerald-500/30',
    blue: 'border-blue-500/40 bg-blue-500/10 text-blue-200 ring-blue-500/30',
    rose: 'border-rose-500/40 bg-rose-500/10 text-rose-200 ring-rose-500/30',
};

const ACCENT_ICON: Record<string, string> = {
    emerald: 'text-emerald-300',
    blue: 'text-blue-300',
    rose: 'text-rose-300',
};

function formatDate(iso: string): string {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    } catch {
        return '';
    }
}

export const PostScopeSection = ({ config, onUpdate }: Props) => {
    const { selectedPage } = usePage();
    const [posts, setPosts] = useState<PickablePost[]>([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [expandedShortId, setExpandedShortId] = useState<string | null>(null);

    const enabled = config.enabled;
    const mode = config.scope_mode;
    const accent = MODES.find((m) => m.value === mode)?.accent || 'emerald';

    // ── Lazy-load posts when the operator switches to whitelist/blacklist mode ──
    useEffect(() => {
        if (!enabled) return;
        if (mode === 'all_posts') return;
        if (!selectedPage?.page_id || !selectedPage?.access_token) return;
        if (posts.length > 0) return; // already loaded
        loadPosts();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, selectedPage?.page_id, enabled]);

    async function loadPosts() {
        if (!selectedPage?.page_id || !selectedPage?.access_token) return;
        setLoading(true);
        setError(null);
        try {
            const list = await getRecentPagePosts(
                selectedPage.page_id,
                selectedPage.access_token,
                25,
            );
            setPosts(list);
            if (list.length === 0) setError('No posts returned. Make sure the page has recent posts.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load posts');
        } finally {
            setLoading(false);
        }
    }

    const filteredPosts = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return posts;
        return posts.filter((p) => p.message.toLowerCase().includes(q));
    }, [posts, search]);

    // ── Whitelist / Blacklist set toggles ──
    const isPostInList = (shortId: string): boolean => {
        if (mode === 'whitelist') return config.selected_post_ids.includes(shortId);
        if (mode === 'blacklist') return config.excluded_post_ids.includes(shortId);
        return false;
    };

    function togglePost(shortId: string) {
        if (mode === 'whitelist') {
            const next = config.selected_post_ids.includes(shortId)
                ? config.selected_post_ids.filter((id) => id !== shortId)
                : [...config.selected_post_ids, shortId];
            onUpdate({ selected_post_ids: next });
        } else if (mode === 'blacklist') {
            const next = config.excluded_post_ids.includes(shortId)
                ? config.excluded_post_ids.filter((id) => id !== shortId)
                : [...config.excluded_post_ids, shortId];
            onUpdate({ excluded_post_ids: next });
        }
    }

    // ── Per-post override editor ──
    function getOverride(shortId: string): CommentBridgePostOverride {
        return config.post_overrides[shortId] || {};
    }
    function setOverride(shortId: string, patch: Partial<CommentBridgePostOverride>) {
        const current = getOverride(shortId);
        const merged = { ...current, ...patch };
        // Drop only when ALL fields are explicitly cleared (undefined). An empty
        // string / empty array is a valid "intentional override" (e.g. operator
        // wants this post to NOT have a public reply at all). The OverrideField
        // toggle is what calls patch with `undefined` to fully reset a field.
        const isEmpty =
            merged.keywords === undefined &&
            merged.public_reply === undefined &&
            merged.private_intro === undefined &&
            merged.ai_filtering === undefined &&
            merged.reply_destination === undefined &&
            merged.ai_reply === undefined &&
            merged.analyze_post_media === undefined;
        const nextOverrides = { ...config.post_overrides };
        if (isEmpty) delete nextOverrides[shortId];
        else nextOverrides[shortId] = merged;
        onUpdate({ post_overrides: nextOverrides });
    }

    // ── Counts for header chip ──
    const selectedCount =
        mode === 'whitelist'
            ? config.selected_post_ids.length
            : mode === 'blacklist'
                ? config.excluded_post_ids.length
                : 0;

    return (
        <div
            className={cn(
                'p-6 sm:p-8 rounded-3xl border transition-all duration-300',
                enabled
                    ? 'bg-white/[0.03] border-white/10'
                    : 'bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]',
            )}
        >
            <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-2xl border bg-blue-500/10 text-blue-500 border-blue-500/20">
                        <LayoutGrid className="w-6 h-6" />
                    </div>
                    <div>
                        <h4 className="text-md font-black text-white uppercase tracking-tight">
                            Post Scope
                        </h4>
                        <p className="text-xs text-neutral-500 font-medium mt-0.5">
                            Choose which of your page's posts the Bridge fires on. Each post can also override the keywords and reply templates.
                        </p>
                    </div>
                </div>
                {selectedCount > 0 && (
                    <span className={cn(
                        'flex-shrink-0 inline-flex items-center px-3 py-1 rounded-lg border text-[10px] font-black uppercase tracking-widest',
                        ACCENT_RING[accent],
                    )}>
                        {selectedCount} {mode === 'whitelist' ? 'allowed' : 'excluded'}
                    </span>
                )}
            </div>

            {/* Mode picker */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-6">
                {MODES.map((m) => {
                    const selected = mode === m.value;
                    const Icon = m.Icon;
                    return (
                        <button
                            key={m.value}
                            type="button"
                            onClick={() => onUpdate({ scope_mode: m.value })}
                            disabled={!enabled}
                            className={cn(
                                'flex items-start gap-3 p-3 rounded-xl border text-left transition-all',
                                selected
                                    ? `${ACCENT_RING[m.accent]} ring-1`
                                    : 'border-neutral-800 bg-black/30 hover:border-neutral-700',
                                !enabled && 'opacity-50 cursor-not-allowed',
                            )}
                        >
                            <Icon className={cn('w-4 h-4 mt-0.5 flex-shrink-0', selected ? ACCENT_ICON[m.accent] : 'text-neutral-500')} />
                            <div className="min-w-0">
                                <div className={cn('text-xs font-bold', selected ? 'text-white' : 'text-neutral-300')}>
                                    {m.label}
                                </div>
                                <div className="text-[10px] text-neutral-500 leading-snug mt-0.5">
                                    {m.description}
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Post list (only when whitelist or blacklist) */}
            {mode !== 'all_posts' && (
                <div className="space-y-3">
                    <div className="flex items-center gap-2">
                        <div className="flex-1 relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Filter posts by caption…"
                                className="w-full pl-10 pr-3 py-2 rounded-lg bg-black/40 border border-neutral-800 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-blue-500/40"
                                disabled={!enabled}
                            />
                        </div>
                        <button
                            type="button"
                            onClick={loadPosts}
                            disabled={!enabled || loading}
                            className={cn(
                                'flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider transition-all',
                                'border-neutral-800 bg-black/30 text-neutral-300 hover:border-neutral-700',
                                (!enabled || loading) && 'opacity-50 cursor-not-allowed',
                            )}
                        >
                            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
                            Refresh
                        </button>
                    </div>

                    {error && (
                        <div className="p-3 rounded-lg border border-amber-500/20 bg-amber-500/5 text-[11px] text-amber-300">
                            {error}
                        </div>
                    )}

                    {loading && posts.length === 0 && (
                        <div className="p-6 text-center text-neutral-500 text-xs">Loading posts…</div>
                    )}

                    {!loading && filteredPosts.length === 0 && posts.length > 0 && (
                        <div className="p-6 text-center text-neutral-600 text-xs">
                            No posts match "{search}"
                        </div>
                    )}

                    {/* Bulk apply — set the same destination/AI/media across every selected post */}
                    <BulkApplyBar config={config} onUpdate={onUpdate} />

                    <div className="space-y-2">
                        {filteredPosts.map((post) => {
                            const inList = isPostInList(post.shortId);
                            const expanded = expandedShortId === post.shortId;
                            const override = getOverride(post.shortId);
                            const hasOverride = Object.keys(override).length > 0;

                            return (
                                <div
                                    key={post.shortId}
                                    className={cn(
                                        'rounded-xl border transition-all',
                                        inList
                                            ? `${ACCENT_RING[accent]}`
                                            : 'border-neutral-800 bg-black/30',
                                    )}
                                >
                                    <div className="p-3 flex items-start gap-3">
                                        {post.thumbnail ? (
                                            <img
                                                src={post.thumbnail}
                                                alt=""
                                                className="w-14 h-14 rounded-lg object-cover flex-shrink-0 border border-white/[0.04]"
                                                loading="lazy"
                                            />
                                        ) : (
                                            <div className="w-14 h-14 rounded-lg bg-neutral-900 border border-white/[0.04] flex items-center justify-center flex-shrink-0">
                                                <LayoutGrid className="w-5 h-5 text-neutral-700" />
                                            </div>
                                        )}

                                        <div className="flex-1 min-w-0">
                                            <p className={cn(
                                                'text-xs font-medium leading-snug line-clamp-2',
                                                inList ? 'text-white' : 'text-neutral-300',
                                            )}>
                                                {post.message}
                                            </p>
                                            <div className="flex items-center gap-3 mt-1 text-[10px] text-neutral-500">
                                                <span>{formatDate(post.createdAt)}</span>
                                                <span>{post.likes} 👍</span>
                                                <span>{post.comments} 💬</span>
                                                <a
                                                    href={post.permalink}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-neutral-500 hover:text-neutral-300 transition-colors"
                                                >
                                                    View
                                                    <ExternalLink className="w-3 h-3" />
                                                </a>
                                                {hasOverride && (
                                                    <span className="px-1.5 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-300 text-[9px] font-black uppercase">
                                                        Override
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            {/* Override toggle button (whitelist only — only meaningful for in-scope posts) */}
                                            {mode === 'whitelist' && inList && (
                                                <button
                                                    type="button"
                                                    onClick={() => setExpandedShortId(expanded ? null : post.shortId)}
                                                    className={cn(
                                                        'group p-1.5 rounded-lg border transition-all relative',
                                                        expanded
                                                            ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                                                            : 'border-neutral-800 bg-black/30 text-neutral-500 hover:text-neutral-300',
                                                    )}
                                                >
                                                    <Settings2 className="w-3.5 h-3.5" />
                                                    <span className="kb-tooltip kb-tooltip-bottom">Per-post override</span>
                                                </button>
                                            )}

                                            {/* Tick — adds/removes from the active list */}
                                            <button
                                                type="button"
                                                onClick={() => togglePost(post.shortId)}
                                                disabled={!enabled}
                                                className={cn(
                                                    'group w-9 h-9 rounded-lg border flex items-center justify-center transition-all relative',
                                                    inList
                                                        ? `${ACCENT_RING[accent]} ring-1`
                                                        : 'border-neutral-800 bg-black/30 text-neutral-500 hover:text-neutral-300',
                                                    !enabled && 'opacity-50 cursor-not-allowed',
                                                )}
                                            >
                                                {inList ? <Check className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                                <span className="kb-tooltip kb-tooltip-bottom">{inList ? 'Remove from list' : 'Add to list'}</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Per-post override editor (whitelist mode only) */}
                                    <AnimatePresence>
                                        {mode === 'whitelist' && inList && expanded && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: 'auto', opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                transition={{ duration: 0.2 }}
                                                className="overflow-hidden border-t border-white/[0.04]"
                                            >
                                                <PostOverrideEditor
                                                    shortId={post.shortId}
                                                    override={override}
                                                    config={config}
                                                    setOverride={setOverride}
                                                />
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            <p className="text-[10px] text-neutral-500 italic mt-4 px-1">
                Tip: Whitelist a single product launch post + override its <span className="text-blue-300">keywords</span> + <span className="text-blue-300">private intro</span> for a tightly-scoped campaign. Switch back to <span className="text-emerald-300">All Posts</span> when the campaign ends.
            </p>
        </div>
    );
};
