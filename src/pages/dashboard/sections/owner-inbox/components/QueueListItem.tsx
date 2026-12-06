/**
 * QueueListItem — compact row for the Owner Inbox left panel.
 * Works for both KnowledgeGap and UrgenceTicket via a unified prop shape.
 *
 * Root is a div (not a button) so the per-row delete affordance can nest
 * without invalid button-in-button markup. Keyboard access is preserved via
 * role="button" + Enter/Space handling.
 *
 * Razex Xelite — solid bg, left-border accent, high density, no glassmorphism.
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, AlertTriangle, BrainCircuit, CheckCheck, Trash2, Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { initials, timeAgo } from '../utils/format';

export interface QueueItemData {
    id: string;
    customerName: string | null;
    customerAvatarUrl: string | null;
    title: string;
    timestamp: string;
    isActive: boolean;
    followUpCount?: number;
    isAutoLearn?: boolean;
    isBlacklisted?: boolean;
}

interface QueueListItemProps {
    item: QueueItemData;
    isSelected: boolean;
    accentColor: string;
    onClick: () => void;
    /** When provided, a hover/focus-revealed delete button appears on the row. */
    onDelete?: () => Promise<void> | void;
}

export function QueueListItem({ item, isSelected, accentColor, onClick, onDelete }: QueueListItemProps) {
    const [confirming, setConfirming] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const handleDelete = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirming) { setConfirming(true); return; }
        setDeleting(true);
        try { await onDelete?.(); } finally { setDeleting(false); setConfirming(false); }
    };

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onClick}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}
            className={cn(
                'group relative w-full flex items-start gap-2.5 px-3 py-2.5 text-left transition-all border-l-2 cursor-pointer outline-none',
                'focus-visible:bg-white/[0.05]',
                isSelected ? 'bg-white/[0.04]' : 'bg-transparent hover:bg-white/[0.02] border-transparent',
            )}
            style={isSelected ? { borderColor: accentColor } : { borderColor: 'transparent' }}
        >
            {/* Avatar */}
            <div className="shrink-0">
                {item.isAutoLearn ? (
                    <div className="w-8 h-8 rounded-full grid place-items-center bg-[#c5f04a]/10 ring-1 ring-[#c5f04a]/20">
                        <BrainCircuit className="w-4 h-4 text-[#c5f04a]" />
                    </div>
                ) : item.customerAvatarUrl ? (
                    <img src={item.customerAvatarUrl} alt="" className="w-8 h-8 rounded-full object-cover ring-1 ring-white/10" />
                ) : (
                    <div
                        className={cn(
                            'w-8 h-8 rounded-full grid place-items-center text-[11px] font-bold ring-1 ring-white/10',
                            item.isActive ? 'bg-white/[0.06] text-neutral-300' : 'bg-white/[0.03] text-neutral-500',
                        )}
                    >
                        {initials(item.customerName)}
                    </div>
                )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                    <span className={cn(
                        'text-[12px] font-semibold truncate',
                        item.isActive ? 'text-neutral-100' : 'text-neutral-400',
                    )}>
                        {item.customerName || 'Customer'}
                    </span>
                    {item.isActive && (item.followUpCount ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[8px] font-black uppercase px-1 py-0.5 rounded bg-[#f0564a]/10 text-[#f0564a] shrink-0">
                            <AlertTriangle className="w-2 h-2" />
                            {item.followUpCount}
                        </span>
                    )}
                    {item.isBlacklisted && (
                        <span className="text-[8px] font-bold text-red-400 shrink-0">MUTED</span>
                    )}
                    {!item.isActive && !item.isAutoLearn && (
                        <CheckCheck className="w-3 h-3 text-neutral-600 shrink-0" />
                    )}
                </div>
                <p className={cn(
                    'text-[11px] truncate mt-0.5',
                    item.isActive ? 'text-neutral-400' : 'text-neutral-600',
                )}>
                    {item.title}
                </p>
                <div className="flex items-center gap-1 mt-0.5">
                    <Clock className="w-2.5 h-2.5 text-neutral-600" />
                    <span className="text-[9px] text-neutral-600">{timeAgo(item.timestamp, true)}</span>
                </div>
            </div>

            {/* Per-row delete — revealed on hover/focus (always visible while confirming) */}
            {onDelete && (
                <div
                    className={cn(
                        'absolute right-2 top-2 flex items-center transition-opacity',
                        confirming ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100',
                    )}
                >
                    <AnimatePresence mode="wait" initial={false}>
                        {confirming ? (
                            <motion.div
                                key="confirm"
                                initial={{ opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.85 }}
                                transition={{ duration: 0.14 }}
                                className="flex items-center gap-1"
                            >
                                <button
                                    onClick={handleDelete}
                                    disabled={deleting}
                                    className="flex items-center gap-1 px-1.5 py-1 rounded-md bg-red-500 text-white text-[9px] font-bold hover:bg-red-600 disabled:opacity-60"
                                    aria-label="Confirm delete"
                                >
                                    {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                                    Delete
                                </button>
                                <button
                                    onClick={(e) => { e.stopPropagation(); setConfirming(false); }}
                                    disabled={deleting}
                                    className="px-1.5 py-1 rounded-md bg-white/[0.06] text-neutral-300 text-[9px] font-bold hover:bg-white/10 disabled:opacity-60"
                                    aria-label="Cancel delete"
                                >
                                    ✕
                                </button>
                            </motion.div>
                        ) : (
                            <motion.button
                                key="trigger"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                whileHover={{ scale: 1.12 }}
                                whileTap={{ scale: 0.9 }}
                                onClick={handleDelete}
                                className="p-1.5 rounded-md bg-[#1a1b23]/80 backdrop-blur text-neutral-500 hover:text-red-400 hover:bg-red-500/10 ring-1 ring-white/10"
                                aria-label="Delete this question"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </motion.button>
                        )}
                    </AnimatePresence>
                </div>
            )}
        </div>
    );
}
