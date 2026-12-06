/**
 * Studio · SlotHoverCard
 * ─────────────────────────────────────────────────────────────────────────
 * Floating popover that appears on chip hover. Shows the full slot detail
 * (content type, time, status, caption, hashtags, asset count) plus three
 * actions: Open editor · Publish now · Delete.
 *
 * Delete behavior matches the calendar's UnsavedChangesBanner contract:
 *   - Local drafts → removed instantly, no banner.
 *   - Server slots → queued via `onRequestDelete` so the banner shows up
 *     and the user explicitly saves or resets.
 *
 * The popover uses fixed positioning so it never gets clipped by the day
 * cell's overflow. Razex Xelite — render-only, all state lives in parent.
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import {
    Calendar as CalIcon,
    Clock,
    Hash,
    Image as ImageIcon,
    Layers,
    Pencil,
    Send,
    Trash2,
    Type,
    Loader2,
    AlertTriangle,
    CheckCircle2,
    Circle,
    Hourglass,
} from 'lucide-react';
import type {
    StudioCalendarSlot,
    StudioContentType,
    StudioPublishMode,
    StudioSlotStatus,
} from '../../../../../../supabase/studio';
import type { DraftSlot } from '../hooks/useCalendarLogic';

interface SlotHoverCardProps {
    /** Anchor element (the chip). We position relative to its bounding box. */
    anchor: HTMLElement | null;
    slot: StudioCalendarSlot | DraftSlot;
    isDraft: boolean;
    onOpenEditor: () => void;
    onPublishNow: () => Promise<void> | void;
    onRequestDelete: () => void;
    onClose: () => void;
}

const TYPE_META: Record<StudioContentType, { icon: typeof Type; label: string; tone: string }> = {
    text: { icon: Type, label: 'Text', tone: 'text-emerald-200' },
    photo: { icon: ImageIcon, label: 'Photo', tone: 'text-orange-200' },
    carousel: { icon: Layers, label: 'Carousel', tone: 'text-violet-200' },
    story: { icon: Layers, label: 'Story', tone: 'text-cyan-200' },
};

const STATUS_META: Record<StudioSlotStatus, { label: string; icon: typeof Circle; tone: string }> = {
    draft: { label: 'Draft', icon: Circle, tone: 'text-white/55' },
    scheduled: { label: 'Scheduled', icon: Hourglass, tone: 'text-blue-300' },
    awaiting_user: { label: 'Awaiting your tap', icon: AlertTriangle, tone: 'text-orange-300' },
    publishing: { label: 'Publishing', icon: Loader2, tone: 'text-amber-300' },
    published: { label: 'Published', icon: CheckCircle2, tone: 'text-emerald-300' },
    failed: { label: 'Failed', icon: AlertTriangle, tone: 'text-red-300' },
    skipped: { label: 'Skipped', icon: Circle, tone: 'text-white/40' },
};

const PUBLISH_MODE_LABEL: Record<StudioPublishMode, string> = {
    auto: 'Auto-publish',
    manual: 'Manual approval',
    smart: 'Smart timing',
};

function formatTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

interface PopoverPos {
    left: number;
    top: number;
    placement: 'top' | 'bottom';
}

const POPOVER_WIDTH = 312;
const POPOVER_GAP = 8;

function computePosition(anchor: HTMLElement | null): PopoverPos | null {
    if (!anchor) return null;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Center horizontally over the chip; clamp to viewport.
    let left = rect.left + rect.width / 2 - POPOVER_WIDTH / 2;
    left = Math.max(12, Math.min(vw - POPOVER_WIDTH - 12, left));

    // Prefer below; fall back to above when not enough room.
    const spaceBelow = vh - rect.bottom;
    const placement: 'top' | 'bottom' = spaceBelow >= 240 || spaceBelow >= rect.top ? 'bottom' : 'top';
    const top = placement === 'bottom' ? rect.bottom + POPOVER_GAP : rect.top - POPOVER_GAP;

    return { left, top, placement };
}

export const SlotHoverCard = ({
    anchor,
    slot,
    isDraft,
    onOpenEditor,
    onPublishNow,
    onRequestDelete,
    onClose,
}: SlotHoverCardProps) => {
    const [pos, setPos] = useState<PopoverPos | null>(() => computePosition(anchor));
    const [isPublishing, setIsPublishing] = useState(false);
    const cardRef = useRef<HTMLDivElement | null>(null);

    // Recompute on scroll/resize so the popover stays glued to the chip.
    useEffect(() => {
        const update = () => setPos(computePosition(anchor));
        update();
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return () => {
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
        };
    }, [anchor]);

    if (!pos) return null;

    const ct = (slot.content_type as StudioContentType) ?? 'text';
    const meta = TYPE_META[ct] ?? TYPE_META.text;
    const TypeIcon = meta.icon;
    const status = (isDraft ? 'draft' : (slot as StudioCalendarSlot).status) as StudioSlotStatus;
    const statusMeta = STATUS_META[status] ?? STATUS_META.scheduled;
    const StatusIcon = statusMeta.icon;
    const publishMode = ((slot as StudioCalendarSlot).publish_mode as StudioPublishMode | null) ?? 'manual';

    const serverSlot = isDraft ? null : (slot as StudioCalendarSlot);
    const canPublishNow =
        !!serverSlot && ['scheduled', 'awaiting_user', 'failed'].includes(serverSlot.status);
    const captionPreview = (slot.caption || '').trim();
    const hashtags = slot.hashtags ?? [];
    const assetCount = (slot.asset_ids ?? []).length;

    const handlePublishNow = async () => {
        if (!canPublishNow || isPublishing) return;
        setIsPublishing(true);
        try {
            await onPublishNow();
        } finally {
            setIsPublishing(false);
        }
    };

    const positionStyle =
        pos.placement === 'bottom'
            ? { left: pos.left, top: pos.top }
            : { left: pos.left, bottom: window.innerHeight - pos.top };

    return createPortal(
        <AnimatePresence>
            <motion.div
                key="slot-hover-card"
                ref={cardRef}
                initial={{ opacity: 0, y: pos.placement === 'bottom' ? -4 : 4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.placement === 'bottom' ? -4 : 4, scale: 0.98 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                style={{ position: 'fixed', width: POPOVER_WIDTH, ...positionStyle, zIndex: 70 }}
                role="dialog"
                aria-label="Slot details"
                onClick={(e) => e.stopPropagation()}
                onMouseLeave={onClose}
            >
                <div className="rounded-xl border border-white/[0.08] bg-[#15161c]/98 backdrop-blur-xl shadow-[0_18px_48px_-12px_rgba(0,0,0,0.65)] overflow-hidden">
                    {/* Header */}
                    <div className="flex items-center justify-between px-3.5 pt-3 pb-2 border-b border-white/[0.05]">
                        <div className="flex items-center gap-2 min-w-0">
                            <TypeIcon className={['w-3.5 h-3.5 shrink-0', meta.tone].join(' ')} />
                            <span className="text-[12px] font-bold text-white tracking-tight">{meta.label}</span>
                            {isDraft && (
                                <span className="text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-px rounded bg-white/[0.06] text-white/55 border border-white/[0.10]">
                                    Draft
                                </span>
                            )}
                        </div>
                        <div className={['flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider', statusMeta.tone].join(' ')}>
                            <StatusIcon className={['w-3 h-3', status === 'publishing' ? 'animate-spin' : ''].join(' ')} />
                            {statusMeta.label}
                        </div>
                    </div>

                    {/* Body */}
                    <div className="px-3.5 py-3 flex flex-col gap-2.5">
                        <div className="flex items-center gap-3 text-[11px] text-white/55">
                            <span className="inline-flex items-center gap-1">
                                <CalIcon className="w-3 h-3" /> {formatDate(slot.scheduled_at)}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3 h-3" /> {formatTime(slot.scheduled_at)}
                            </span>
                        </div>

                        {captionPreview ? (
                            <p className="text-[12.5px] text-white/85 leading-relaxed line-clamp-4">
                                {captionPreview}
                            </p>
                        ) : (
                            <p className="text-[12px] text-white/35 italic">No caption yet</p>
                        )}

                        {hashtags.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1">
                                <Hash className="w-3 h-3 text-white/35" />
                                {hashtags.slice(0, 6).map((t) => (
                                    <span
                                        key={t}
                                        className="text-[10.5px] font-mono text-white/55 bg-white/[0.04] border border-white/[0.06] rounded px-1.5 py-px"
                                    >
                                        #{t}
                                    </span>
                                ))}
                                {hashtags.length > 6 && (
                                    <span className="text-[10.5px] text-white/35">+{hashtags.length - 6}</span>
                                )}
                            </div>
                        )}

                        <div className="flex items-center justify-between text-[10.5px] text-white/45">
                            <span className="inline-flex items-center gap-1">
                                <Layers className="w-3 h-3" /> {assetCount} asset{assetCount === 1 ? '' : 's'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                                {PUBLISH_MODE_LABEL[publishMode]}
                            </span>
                        </div>

                        {serverSlot?.failure_reason && (
                            <div className="rounded-md border border-red-400/[0.20] bg-red-500/[0.06] px-2 py-1.5">
                                <p className="text-[10.5px] text-red-200/85 leading-snug">
                                    {serverSlot.failure_reason}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-stretch border-t border-white/[0.05] divide-x divide-white/[0.04]">
                        <button
                            onClick={onOpenEditor}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-[11.5px] font-semibold text-white/75 hover:text-white hover:bg-white/[0.04] transition-colors"
                        >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                        </button>
                        {canPublishNow && (
                            <button
                                onClick={handlePublishNow}
                                disabled={isPublishing}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-[11.5px] font-semibold text-[#c5f04a] hover:bg-[#c5f04a]/[0.08] transition-colors disabled:opacity-60"
                            >
                                {isPublishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                {serverSlot?.status === 'failed' ? 'Retry' : 'Publish'}
                            </button>
                        )}
                        <button
                            onClick={onRequestDelete}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-[11.5px] font-semibold text-red-300/85 hover:text-red-200 hover:bg-red-500/[0.06] transition-colors"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                        </button>
                    </div>
                </div>
            </motion.div>
        </AnimatePresence>,
        document.body,
    );
};
