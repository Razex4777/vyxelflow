/**
 * Studio · SlotChip — single chip in a calendar day cell.
 * ─────────────────────────────────────────────────────────────────────────
 * Uses different tones per content type + a status indicator dot. Owns
 * its hover anchor so the parent grid can attach a floating popover.
 *
 * Razex Xelite — render-only.
 */

import { forwardRef } from 'react';
import { Image as ImageIcon, Type, Layers } from 'lucide-react';
import type { StudioCalendarSlot, StudioContentType } from '../../../../../../supabase/studio';
import type { DraftSlot } from '../hooks/useCalendarLogic';

interface SlotChipProps {
    slot: StudioCalendarSlot | DraftSlot;
    onClick: () => void;
    onMouseEnter?: () => void;
    onMouseLeave?: () => void;
}

const TYPE_META: Record<StudioContentType, { icon: typeof ImageIcon; tone: string; label: string }> = {
    text:     { icon: Type,      tone: 'bg-emerald-500/[0.10] border-emerald-400/[0.20] text-emerald-200', label: 'Text' },
    photo:    { icon: ImageIcon, tone: 'bg-orange-500/[0.10] border-orange-400/[0.20] text-orange-200', label: 'Photo' },
    carousel: { icon: Layers,    tone: 'bg-violet-500/[0.10] border-violet-400/[0.20] text-violet-200', label: 'Carousel' },
    story:    { icon: Layers,    tone: 'bg-cyan-500/[0.10] border-cyan-400/[0.20] text-cyan-200', label: 'Story' },
};

const STATUS_DOT: Record<string, string> = {
    draft:           'bg-white/35',
    scheduled:       'bg-blue-300',
    awaiting_user:   'bg-orange-300',
    publishing:      'bg-amber-300 animate-pulse',
    published:       'bg-emerald-300',
    failed:          'bg-red-300',
    skipped:         'bg-white/25',
};

function formatTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

const isDraft = (s: StudioCalendarSlot | DraftSlot): s is DraftSlot =>
    (s as DraftSlot).tmpId !== undefined;

export const SlotChip = forwardRef<HTMLButtonElement, SlotChipProps>(({ slot, onClick, onMouseEnter, onMouseLeave }, ref) => {
    const type = (slot.content_type as StudioContentType) ?? 'text';
    const meta = TYPE_META[type] ?? TYPE_META.text;
    const Icon = meta.icon;

    const status = isDraft(slot) ? 'draft' : (slot.status || 'scheduled');
    const dot = STATUS_DOT[status] ?? STATUS_DOT.scheduled;
    const draft = isDraft(slot);

    const captionPreview = (slot.caption || '').replace(/\s+/g, ' ').trim();

    return (
        <button
            ref={ref}
            onClick={onClick}
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
            onFocus={onMouseEnter}
            onBlur={onMouseLeave}
            className={[
                'group group/chip relative w-full text-left px-1.5 py-1 rounded-md border flex items-center gap-1.5 transition-colors',
                meta.tone,
                draft ? 'border-dashed' : '',
                'hover:bg-white/[0.04] hover:border-white/[0.18]',
            ].join(' ')}
        >
            <Icon className="w-3 h-3 shrink-0" strokeWidth={1.8} />
            <span className="text-[10px] font-mono tabular-nums shrink-0">
                {formatTime(slot.scheduled_at)}
            </span>
            <span className="flex-1 text-[10.5px] truncate">
                {captionPreview || meta.label}
            </span>
            <span className="kb-tooltip kb-tooltip-top">{`${meta.label} · ${formatTime(slot.scheduled_at)} · ${status}`}</span>
            <span className={['w-1.5 h-1.5 rounded-full shrink-0', dot].join(' ')} />
        </button>
    );
});

SlotChip.displayName = 'SlotChip';
