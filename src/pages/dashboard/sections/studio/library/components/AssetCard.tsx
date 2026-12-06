/**
 * Studio · Asset Card
 * ─────────────────────────────────────────────────────────────────────────
 * One tile in the asset grid. Adapts its layout to the asset type:
 *   - image/video → media preview (thumbnail when available)
 *   - audio       → waveform-ish placeholder
 *   - document    → document icon + filename
 *   - text/link/hashtag_set → text-shaped card
 *
 * Razex Xelite — render only. Loading / error indicated via `status`.
 */

import { motion } from 'framer-motion';
import {
    Image as ImageIcon,
    Video,
    FileText,
    Music,
    Link2,
    Hash,
    Type,
    Trash2,
    Loader2,
    AlertTriangle,
    Undo2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { StudioAsset } from '../../../../../../supabase/studio';
import { formatBytes } from '../../../../../../supabase/studio';

const TYPE_ICONS: Record<StudioAsset['type'], LucideIcon> = {
    video: Video,
    image: ImageIcon,
    audio: Music,
    document: FileText,
    text: Type,
    link: Link2,
    hashtag_set: Hash,
};

const TYPE_COLORS: Record<StudioAsset['type'], string> = {
    video: 'text-violet-300 bg-violet-500/[0.10] border-violet-400/[0.20]',
    image: 'text-orange-300 bg-orange-500/[0.10] border-orange-400/[0.20]',
    audio: 'text-pink-300 bg-pink-500/[0.10] border-pink-400/[0.20]',
    document: 'text-blue-300 bg-blue-500/[0.10] border-blue-400/[0.20]',
    text: 'text-emerald-300 bg-emerald-500/[0.10] border-emerald-400/[0.20]',
    link: 'text-cyan-300 bg-cyan-500/[0.10] border-cyan-400/[0.20]',
    hashtag_set: 'text-amber-300 bg-amber-500/[0.10] border-amber-400/[0.20]',
};

interface AssetCardProps {
    asset: StudioAsset;
    /** When true, the card is queued for deletion via the global banner. */
    isPendingDelete?: boolean;
    onDelete: (id: string) => void;
    onUndoDelete?: (id: string) => void;
}

function summarizePrimaryText(asset: StudioAsset): string {
    if (asset.type === 'text' && asset.content) return asset.content;
    if (asset.type === 'link' && asset.link_url) return asset.link_url;
    if (asset.type === 'hashtag_set' && asset.hashtags?.length) return asset.hashtags.map((h) => `#${h}`).join(' ');
    return asset.description || asset.ai_summary || '';
}

export const AssetCard = ({ asset, isPendingDelete = false, onDelete, onUndoDelete }: AssetCardProps) => {
    const Icon = TYPE_ICONS[asset.type];
    const tone = TYPE_COLORS[asset.type];
    const summary = summarizePrimaryText(asset);
    const tags = [...(asset.topic ?? []), ...(asset.tone ?? [])].slice(0, 3);

    return (
        <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: isPendingDelete ? 0.45 : 1, y: 0 }}
            className={[
                'group relative rounded-2xl border bg-[#0d0e13]/60 backdrop-blur-sm overflow-hidden transition-colors',
                isPendingDelete
                    ? 'border-rose-400/[0.30] hover:border-rose-300/[0.45]'
                    : 'border-white/[0.06] hover:border-white/[0.12]',
            ].join(' ')}
        >
            {/* Status overlays */}
            {isPendingDelete && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-rose-500/[0.18] backdrop-blur-md text-[10.5px] font-bold text-rose-200 border border-rose-400/[0.30] uppercase tracking-wider">
                    <Trash2 className="w-3 h-3" />
                    Queued for delete
                </div>
            )}
            {!isPendingDelete && asset.status === 'analyzing' && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/60 backdrop-blur-md text-[10.5px] font-semibold text-white border border-white/[0.10]">
                    <Loader2 className="w-3 h-3 animate-spin text-orange-300" />
                    Analyzing
                </div>
            )}
            {!isPendingDelete && asset.status === 'failed' && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-red-500/[0.20] backdrop-blur-md text-[10.5px] font-semibold text-red-200 border border-red-400/[0.30]">
                    <AlertTriangle className="w-3 h-3" />
                    Failed
                </div>
            )}

            {isPendingDelete ? (
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        onUndoDelete?.(asset.id);
                    }}
                    className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-500/[0.18] backdrop-blur-md border border-rose-400/[0.30] text-rose-100 hover:bg-rose-500/[0.30] hover:border-rose-300/[0.50] text-[11px] font-bold transition-colors"
                    aria-label="Undo delete"
                >
                    <Undo2 className="w-3.5 h-3.5" />
                    Undo
                </button>
            ) : (
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete(asset.id);
                    }}
                    className="absolute top-3 right-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg bg-black/60 backdrop-blur-md border border-white/[0.10] text-white/65 hover:text-red-300 hover:border-red-400/[0.30]"
                    aria-label="Delete asset"
                >
                    <Trash2 className="w-3.5 h-3.5" />
                </button>
            )}

            {/* Preview surface */}
            <div className="aspect-[4/3] bg-gradient-to-br from-[#15161c] to-[#0a0b0f] border-b border-white/[0.04] flex items-center justify-center overflow-hidden">
                {asset.type === 'video' && asset.thumbnail_url ? (
                    // Razex Xelite — videos render as an inline <video>
                    // with poster=metadata so the first frame shows up
                    // without the user clicking play. muted+playsInline
                    // also lets browsers preview without sound.
                    <video
                        src={asset.thumbnail_url}
                        className="w-full h-full object-cover"
                        muted
                        playsInline
                        preload="metadata"
                        controls
                    />
                ) : asset.type === 'image' && asset.thumbnail_url ? (
                    <img
                        src={asset.thumbnail_url}
                        alt={asset.title || asset.description || 'Asset thumbnail'}
                        className="w-full h-full object-cover"
                        loading="lazy"
                    />
                ) : (
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${tone}`}>
                        <Icon className="w-6 h-6" strokeWidth={1.6} />
                    </div>
                )}
            </div>

            {/* Body */}
            <div className="p-4">
                <div className="flex items-center gap-2 mb-2">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${tone}`}>
                        {asset.type.replace('_', ' ')}
                    </span>
                    {asset.lifecycle && (
                        <span className="text-[10px] font-semibold text-white/45 uppercase tracking-wider">
                            · {asset.lifecycle}
                        </span>
                    )}
                </div>

                <h3 className="text-[13.5px] font-semibold text-white leading-snug line-clamp-2">
                    {asset.title || asset.description || asset.ai_summary || `${asset.type} asset`}
                </h3>

                {summary && summary !== asset.title && (
                    <p className="mt-1 text-[12px] text-white/55 line-clamp-2 leading-relaxed">
                        {summary}
                    </p>
                )}

                {tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                        {tags.map((t) => (
                            <span
                                key={t}
                                className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.06] text-white/65"
                            >
                                #{t}
                            </span>
                        ))}
                    </div>
                )}

                <div className="mt-3 pt-3 border-t border-white/[0.04] flex items-center justify-between text-[10.5px] text-white/40">
                    <span>{formatBytes(asset.file_size_bytes)}</span>
                    <span>used {asset.used_count ?? 0}×</span>
                </div>
            </div>
        </motion.div>
    );
};
