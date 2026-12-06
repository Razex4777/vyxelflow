/**
 * Studio · CalendarGrid
 * ─────────────────────────────────────────────────────────────────────────
 * 7-column month grid. Each cell renders the day number + up to 4 visible
 * slot chips with a "+N more" overflow. Clicking a cell or chip opens
 * the slot editor modal in the parent. Hovering a chip brings up a
 * floating popover (`SlotHoverCard`) with full details + actions.
 *
 * Razex Xelite — render-only. State + actions live in useCalendarLogic.
 */

import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import type { StudioCalendarSlot } from '../../../../../../supabase/studio';
import type { DraftSlot } from '../hooks/useCalendarLogic';
import { SlotChip } from './SlotChip';
import { SlotHoverCard } from './SlotHoverCard';

interface CalendarGridProps {
    monthStart: Date;
    slotsByDate: Map<string, Array<StudioCalendarSlot | DraftSlot>>;
    onCreateForDate: (dateIso: string) => void;
    onOpenSlot: (slot: StudioCalendarSlot | DraftSlot) => void;
    onPublishNow: (slot: StudioCalendarSlot) => Promise<void> | void;
    onDeleteSlot: (slot: StudioCalendarSlot | DraftSlot, isDraft: boolean) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function buildGrid(monthStart: Date): Array<{ date: Date; iso: string; inMonth: boolean }> {
    // Mon-first grid. Leading cells before day 1 and trailing cells after the
    // last day stay as placeholders so weekday columns line up — but we no
    // longer render previous/next-month dates. Calendar is locked to the
    // current month per the product decision.
    //
    // Everything here is UTC so the math stays consistent with monthStart
    // (anchored to UTC midnight on the 1st by useCalendarLogic). Mixing
    // local + UTC silently shifts entire months in non-UTC timezones —
    // that's the Algeria UTC+1 bug we just killed.
    const monthIdx = monthStart.getUTCMonth();
    const start = new Date(monthStart);
    const dayOfWeek = ((start.getUTCDay() + 6) % 7); // Mon=0
    start.setUTCDate(start.getUTCDate() - dayOfWeek);

    const lastDay = new Date(monthStart);
    lastDay.setUTCMonth(lastDay.getUTCMonth() + 1);
    lastDay.setUTCDate(0); // last day of current month

    const cells: Array<{ date: Date; iso: string; inMonth: boolean }> = [];
    const cur = new Date(start);
    // Walk one whole week at a time until we've covered the entire month.
    while (cur <= lastDay || cells.length % 7 !== 0) {
        const date = new Date(cur);
        const iso = date.toISOString().slice(0, 10);
        cells.push({
            date,
            iso,
            inMonth: date.getUTCMonth() === monthIdx,
        });
        cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return cells;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

const isDraftSlot = (s: StudioCalendarSlot | DraftSlot): s is DraftSlot =>
    (s as DraftSlot).tmpId !== undefined;

const slotKey = (s: StudioCalendarSlot | DraftSlot): string =>
    (s as { id?: string; tmpId?: string }).id ?? (s as DraftSlot).tmpId;

interface HoverState {
    key: string;
    anchor: HTMLElement;
    slot: StudioCalendarSlot | DraftSlot;
}

export const CalendarGrid = ({
    monthStart,
    slotsByDate,
    onCreateForDate,
    onOpenSlot,
    onPublishNow,
    onDeleteSlot,
}: CalendarGridProps) => {
    const cells = useMemo(() => buildGrid(monthStart), [monthStart]);
    const today = todayIso();
    const [hover, setHover] = useState<HoverState | null>(null);

    // Debounce close so moving from chip → popover doesn't dismiss it.
    // Razex Xelite — 120ms is the "Discord-style" sweet spot. Faster feels
    // jittery, slower lets stray hovers stack up.
    const closeTimerRef = useRef<number | null>(null);
    const cancelClose = () => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    };
    const scheduleClose = () => {
        cancelClose();
        closeTimerRef.current = window.setTimeout(() => setHover(null), 120);
    };

    const openHover = (anchor: HTMLElement, slot: StudioCalendarSlot | DraftSlot) => {
        cancelClose();
        setHover({ key: slotKey(slot), anchor, slot });
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-2xl border border-white/[0.06] bg-[#0d0e13]/55 overflow-hidden"
        >
            {/* Weekday header */}
            <div className="grid grid-cols-7 border-b border-white/[0.04]">
                {WEEKDAYS.map((d) => (
                    <div
                        key={d}
                        className="px-2 py-2 text-center text-[10.5px] font-bold uppercase tracking-widest text-white/40"
                    >
                        {d}
                    </div>
                ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7 auto-rows-[minmax(120px,auto)]">
                {cells.map((c) => {
                    if (!c.inMonth) {
                        // Spacer cell — keeps weekday alignment, nothing else.
                        return (
                            <div
                                key={c.iso}
                                aria-hidden
                                className="border-r border-b border-white/[0.04] bg-black/20"
                            />
                        );
                    }

                    const slots = slotsByDate.get(c.iso) ?? [];
                    const visible = slots.slice(0, 4);
                    const hidden = slots.length - visible.length;
                    const isToday = c.iso === today;
                    const isPast = c.iso < today;
                    return (
                        <div
                            key={c.iso}
                            className={[
                                'relative group border-r border-b border-white/[0.04] p-1.5 flex flex-col',
                                isToday ? 'bg-[#c5f04a]/[0.04]' : '',
                                isPast ? 'bg-black/30' : '',
                            ].join(' ')}
                            aria-disabled={isPast || undefined}
                        >
                            {isPast && <span className="kb-tooltip kb-tooltip-top">Past date — locked</span>}
                            <div className="flex items-center justify-between mb-1">
                                <span
                                    className={[
                                        'text-[11px] font-semibold tabular-nums',
                                        isToday
                                            ? 'text-[#c5f04a]'
                                            : isPast
                                                ? 'text-white/25 line-through'
                                                : 'text-white/65',
                                    ].join(' ')}
                                >
                                    {c.date.getUTCDate()}
                                </span>
                                {!isPast && (
                                    <button
                                        onClick={() => onCreateForDate(c.iso)}
                                        className="group relative opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded text-white/45 hover:text-white hover:bg-white/[0.06]"
                                        aria-label="Add slot"
                                    >
                                        <Plus className="w-3 h-3" />
                                        <span className="kb-tooltip kb-tooltip-top">Add slot</span>
                                    </button>
                                )}
                            </div>

                            <div className={['flex flex-col gap-1 min-w-0', isPast ? 'opacity-55 pointer-events-none' : ''].join(' ')}>
                                {visible.map((s) => {
                                    const key = slotKey(s);
                                    return (
                                        <SlotChip
                                            key={key}
                                            slot={s}
                                            onClick={() => !isPast && onOpenSlot(s)}
                                            ref={(el) => {
                                                if (!el) return;
                                                // Each chip carries its own (slot, anchor) closure
                                                // so the popover always sees fresh data — including
                                                // realtime updates — without prop-drilling.
                                                el.onmouseenter = isPast ? null : () => openHover(el, s);
                                                el.onmouseleave = isPast ? null : scheduleClose;
                                                el.onfocus = isPast ? null : () => openHover(el, s);
                                                el.onblur = isPast ? null : scheduleClose;
                                            }}
                                        />
                                    );
                                })}
                                {hidden > 0 && !isPast && (
                                    <button
                                        onClick={() => onCreateForDate(c.iso)}
                                        className="text-[10.5px] text-white/45 hover:text-white text-left px-2 py-0.5"
                                    >
                                        +{hidden} more
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {hover && (
                <div onMouseEnter={cancelClose} onMouseLeave={scheduleClose}>
                    <SlotHoverCard
                        anchor={hover.anchor}
                        slot={hover.slot}
                        isDraft={isDraftSlot(hover.slot)}
                        onOpenEditor={() => {
                            const s = hover.slot;
                            setHover(null);
                            onOpenSlot(s);
                        }}
                        onPublishNow={async () => {
                            if (isDraftSlot(hover.slot)) return;
                            await onPublishNow(hover.slot as StudioCalendarSlot);
                            setHover(null);
                        }}
                        onRequestDelete={() => {
                            const s = hover.slot;
                            const draft = isDraftSlot(s);
                            setHover(null);
                            onDeleteSlot(s, draft);
                        }}
                        onClose={scheduleClose}
                    />
                </div>
            )}
        </motion.div>
    );
};
