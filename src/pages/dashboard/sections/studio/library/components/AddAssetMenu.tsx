/**
 * Studio · Add Asset Menu
 * ─────────────────────────────────────────────────────────────────────────
 * One "+ Add asset" button → modal picker with 4 cards:
 *   - Upload media (video / image / audio / PDF)
 *   - Text snippet  (caption / hook / tagline)
 *   - Link card     (saved URL with optional title)
 *   - Hashtag set   (a reusable group of hashtags)
 *
 * Replaces the older "Add text + Upload file" pair so the user has a
 * single consistent entry point for every asset shape.
 *
 * Razex Xelite — render only. Logic lives in the parent.
 */

import { motion, AnimatePresence } from 'framer-motion';
import {
    Plus,
    UploadCloud,
    Type,
    Link2,
    Hash,
    X,
    type LucideIcon,
} from 'lucide-react';

export type AddAssetChoice = 'media' | 'text' | 'link' | 'hashtag_set';

const CHOICES: Array<{
    id: AddAssetChoice;
    icon: LucideIcon;
    title: string;
    description: string;
    accent: string;
    iconBg: string;
}> = [
        {
            id: 'media',
            icon: UploadCloud,
            title: 'Upload media',
            description: 'Videos, images, audio, PDFs · up to 100 MB each',
            accent: 'hover:border-orange-300/[0.30] hover:bg-orange-300/[0.04]',
            iconBg: 'bg-orange-500/[0.12] text-orange-200 border-orange-300/[0.20]',
        },
        {
            id: 'text',
            icon: Type,
            title: 'Text snippet',
            description: 'Captions, hooks, taglines — anything reusable',
            accent: 'hover:border-emerald-300/[0.30] hover:bg-emerald-300/[0.04]',
            iconBg: 'bg-emerald-500/[0.12] text-emerald-200 border-emerald-300/[0.20]',
        },
        {
            id: 'link',
            icon: Link2,
            title: 'Link card',
            description: 'Save a URL the AI can drop into posts',
            accent: 'hover:border-cyan-300/[0.30] hover:bg-cyan-300/[0.04]',
            iconBg: 'bg-cyan-500/[0.12] text-cyan-200 border-cyan-300/[0.20]',
        },
        {
            id: 'hashtag_set',
            icon: Hash,
            title: 'Hashtag set',
            description: 'A reusable group of hashtags by topic or campaign',
            accent: 'hover:border-amber-300/[0.30] hover:bg-amber-300/[0.04]',
            iconBg: 'bg-amber-500/[0.12] text-amber-200 border-amber-300/[0.20]',
        },
    ];

interface AddAssetMenuProps {
    isOpen: boolean;
    onClose: () => void;
    onPick: (choice: AddAssetChoice) => void;
}

export const AddAssetMenu = ({ isOpen, onClose, onPick }: AddAssetMenuProps) => {
    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    onClick={onClose}
                    className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 12 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-xl rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#15161c] to-[#0a0b0f] shadow-[0_24px_60px_rgba(0,0,0,0.6)] overflow-hidden"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center">
                                    <Plus className="w-4 h-4 text-white/85" strokeWidth={2.2} />
                                </div>
                                <div>
                                    <h3 className="text-[15px] font-semibold text-white leading-tight">
                                        Add to library
                                    </h3>
                                    <p className="text-[11.5px] text-white/45 leading-tight">
                                        Pick what you want to save
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={onClose}
                                className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/[0.06] transition-colors"
                                aria-label="Close"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Choices grid */}
                        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {CHOICES.map((choice, idx) => {
                                const Icon = choice.icon;
                                return (
                                    <motion.button
                                        key={choice.id}
                                        initial={{ opacity: 0, y: 6 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: 0.04 * idx, duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                                        onClick={() => onPick(choice.id)}
                                        className={[
                                            'group flex items-start gap-3 p-3.5 rounded-xl border border-white/[0.06] bg-white/[0.015] text-left transition-all',
                                            choice.accent,
                                        ].join(' ')}
                                    >
                                        <span className={`shrink-0 w-9 h-9 rounded-xl border flex items-center justify-center ${choice.iconBg}`}>
                                            <Icon className="w-4 h-4" strokeWidth={1.7} />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-[13.5px] font-semibold text-white tracking-tight">
                                                {choice.title}
                                            </span>
                                            <span className="block text-[11.5px] text-white/55 mt-0.5 leading-relaxed">
                                                {choice.description}
                                            </span>
                                        </span>
                                    </motion.button>
                                );
                            })}
                        </div>

                        {/* Footnote */}
                        <div className="px-5 py-3 border-t border-white/[0.04] text-[11px] text-white/35">
                            You can also drag and drop files anywhere on this page
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
