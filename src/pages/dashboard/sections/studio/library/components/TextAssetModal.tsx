/**
 * Studio · Text Asset Modal
 * ─────────────────────────────────────────────────────────────────────────
 * Three small forms behind a tabbed modal:
 *   1. Caption / hook / tagline (text)
 *   2. Link card (link_url + optional title)
 *   3. Hashtag set (comma-separated → array)
 *
 * Persisted via studioService.createTextAsset.
 *
 * Razex Xelite.
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Type, Link2, Hash, Loader2 } from 'lucide-react';
import { studioService } from '../../../../../../supabase/studio';

type Tab = 'text' | 'link' | 'hashtag_set';
export type TextAssetTab = Tab;

const TABS: Array<{ value: Tab; label: string; icon: typeof Type }> = [
    { value: 'text', label: 'Text snippet', icon: Type },
    { value: 'link', label: 'Link card', icon: Link2 },
    { value: 'hashtag_set', label: 'Hashtag set', icon: Hash },
];

interface TextAssetModalProps {
    pageId: string;
    isOpen: boolean;
    onClose: () => void;
    onCreated: () => void;
    initialTab?: Tab;
}

export const TextAssetModal = ({ pageId, isOpen, onClose, onCreated, initialTab = 'text' }: TextAssetModalProps) => {
    const [tab, setTab] = useState<Tab>(initialTab);
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [linkUrl, setLinkUrl] = useState('');
    const [hashtagsRaw, setHashtagsRaw] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Sync tab whenever the parent reopens with a different starting tab.
    useEffect(() => {
        if (isOpen) setTab(initialTab);
    }, [isOpen, initialTab]);

    const reset = () => {
        setTitle('');
        setContent('');
        setLinkUrl('');
        setHashtagsRaw('');
        setError(null);
        setTab(initialTab);
    };

    const handleSave = async () => {
        setError(null);
        setIsSaving(true);
        try {
            const payload: Parameters<typeof studioService.createTextAsset>[0] = {
                pageId,
                kind: tab,
                title: title.trim() || undefined,
            };

            if (tab === 'text') {
                if (!content.trim()) throw new Error('Write something first');
                payload.content = content.trim();
            } else if (tab === 'link') {
                if (!linkUrl.trim()) throw new Error('Link URL required');
                payload.linkUrl = linkUrl.trim();
            } else {
                const tags = hashtagsRaw
                    .split(/[, \n]+/)
                    .map((t) => t.trim().replace(/^#/, ''))
                    .filter(Boolean);
                if (tags.length === 0) throw new Error('Add at least one hashtag');
                payload.hashtags = tags;
            }

            await studioService.createTextAsset(payload);
            reset();
            onCreated();
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Save failed');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                    className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 12 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#15161c] to-[#0a0b0f] shadow-[0_24px_60px_rgba(0,0,0,0.6)] overflow-hidden"
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
                            <h3 className="text-[15px] font-semibold text-white">Add text-shaped asset</h3>
                            <button
                                onClick={onClose}
                                className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/[0.06]"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="px-5 pt-4">
                            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                                {TABS.map((t) => {
                                    const Icon = t.icon;
                                    const isActive = tab === t.value;
                                    return (
                                        <button
                                            key={t.value}
                                            onClick={() => setTab(t.value)}
                                            className={[
                                                'flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[12px] font-semibold transition-colors',
                                                isActive
                                                    ? 'bg-white text-black'
                                                    : 'text-white/55 hover:text-white/85',
                                            ].join(' ')}
                                        >
                                            <Icon className="w-3.5 h-3.5" />
                                            {t.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="px-5 py-4 space-y-3">
                            <div>
                                <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-white/45 mb-1.5">
                                    Title <span className="font-normal lowercase tracking-normal text-white/30">(optional)</span>
                                </label>
                                <input
                                    type="text"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value.slice(0, 120))}
                                    placeholder="Quick label so you remember what this is"
                                    className="w-full px-3 py-2 rounded-xl border border-white/[0.06] bg-white/[0.02] focus:bg-white/[0.04] focus:border-white/[0.14] outline-none text-[13px] text-white placeholder:text-white/30 transition-colors"
                                />
                            </div>

                            {tab === 'text' && (
                                <div>
                                    <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-white/45 mb-1.5">
                                        Caption / hook / tagline
                                    </label>
                                    <textarea
                                        value={content}
                                        onChange={(e) => setContent(e.target.value.slice(0, 4000))}
                                        rows={5}
                                        placeholder="Write a caption, hook, opening line, or any reusable text..."
                                        className="w-full px-3 py-2 rounded-xl border border-white/[0.06] bg-white/[0.02] focus:bg-white/[0.04] focus:border-white/[0.14] outline-none text-[13px] text-white placeholder:text-white/30 resize-y transition-colors leading-relaxed"
                                    />
                                </div>
                            )}

                            {tab === 'link' && (
                                <div>
                                    <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-white/45 mb-1.5">
                                        Link URL
                                    </label>
                                    <input
                                        type="url"
                                        value={linkUrl}
                                        onChange={(e) => setLinkUrl(e.target.value.slice(0, 2000))}
                                        placeholder="https://example.com/your-product"
                                        className="w-full px-3 py-2 rounded-xl border border-white/[0.06] bg-white/[0.02] focus:bg-white/[0.04] focus:border-white/[0.14] outline-none text-[13px] text-white placeholder:text-white/30 transition-colors font-mono"
                                    />
                                </div>
                            )}

                            {tab === 'hashtag_set' && (
                                <div>
                                    <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-white/45 mb-1.5">
                                        Hashtags <span className="font-normal lowercase tracking-normal text-white/30">(comma or newline separated)</span>
                                    </label>
                                    <textarea
                                        value={hashtagsRaw}
                                        onChange={(e) => setHashtagsRaw(e.target.value.slice(0, 2000))}
                                        rows={4}
                                        placeholder="marketing, smallbusiness, AIstartup, ..."
                                        className="w-full px-3 py-2 rounded-xl border border-white/[0.06] bg-white/[0.02] focus:bg-white/[0.04] focus:border-white/[0.14] outline-none text-[13px] text-white placeholder:text-white/30 resize-y transition-colors"
                                    />
                                </div>
                            )}

                            {error && (
                                <div className="px-3 py-2 rounded-xl border border-red-400/[0.20] bg-red-500/[0.06] text-red-200 text-[12px]">
                                    {error}
                                </div>
                            )}
                        </div>

                        <div className="px-5 py-3 border-t border-white/[0.06] flex items-center justify-end gap-2">
                            <button
                                onClick={onClose}
                                disabled={isSaving}
                                className="px-3.5 py-2 rounded-xl text-[12.5px] font-semibold text-white/65 hover:text-white hover:bg-white/[0.04] transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={isSaving}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black text-[12.5px] font-semibold hover:bg-white/90 disabled:opacity-50 transition-colors"
                            >
                                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                Save asset
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
