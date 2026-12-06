/**
 * Studio · UpNextTimeline
 * ─────────────────────────────────────────────────────────────────────────
 * Bottom-of-calendar strip that shows three buckets in real time:
 *   - Doing    → slots currently in `publishing` status
 *   - Just done → most recent `published` / `failed` / `awaiting_user`
 *   - Coming up → next ≤5 `scheduled` slots starting from "now"
 *
 * Powered by the same `serverSlots` array `useCalendarLogic` already keeps
 * in sync via Supabase Realtime. No extra fetches — everything streams in
 * the moment the publisher updates a row.
 *
 * Razex Xelite — render-only. State lives in the parent.
 */

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Hourglass,
    Image as ImageIcon,
    Layers,
    Loader2,
    Pause,
    Type,
    Zap,
} from 'lucide-react';
import type {
    StudioCalendarSlot,
    StudioContentType,
    StudioSlotStatus,
} from '../../../../../../supabase/studio';

interface UpNextTimelineProps {
    serverSlots: StudioCalendarSlot[];
    onOpenSlot: (slot: StudioCalendarSlot) => void;
}

const TYPE_ICONS: Record<StudioContentType, typeof Type> = {
    text: Type,
    photo: ImageIcon,
    carousel: Layers,
    story: Layers,
};

const STATUS_TONE: Record<StudioSlotStatus, { label: string; tone: string; icon: typeof Clock }> = {
    draft: { label: 'Draft', tone: 'text-white/55', icon: Clock },
    scheduled: { label: 'Scheduled', tone: 'text-blue-300', icon: Hourglass },
    awaiting_user: { label: 'Needs your tap', tone: 'text-orange-300', icon: AlertTriangle },
    publishing: { label: 'Publishing', tone: 'text-amber-300', icon: Loader2 },
    published: { label: 'Published', tone: 'text-emerald-300', icon: CheckCircle2 },
    failed: { label: 'Failed', tone: 'text-red-300', icon: AlertTriangle },
    skipped: { label: 'Skipped', tone: 'text-white/40', icon: Pause },
};

function relativeTime(iso: string, now: number): string {
    const ts = new Date(iso).getTime();
    if (Number.isNaN(ts)) return '';
    const diffMs = ts - now;
    const absS = Math.round(Math.abs(diffMs) / 1000);
    if (absS < 60) return diffMs > 0 ? `in ${absS}s` : `${absS}s ago`;
    const absM = Math.round(absS / 60);
    if (absM < 60) return diffMs > 0 ? `in ${absM}m` : `${absM}m ago`;
    const absH = Math.round(absM / 60);
    if (absH < 24) return diffMs > 0 ? `in ${absH}h` : `${absH}h ago`;
    const absD = Math.round(absH / 24);
    return diffMs > 0 ? `in ${absD}d` : `${absD}d ago`;
}

interface BucketProps {
    title: string;
    icon: typeof Activity;
    accent: string;
    count: number;
    children: React.ReactNode;
}

const Bucket = ({ title, icon: Icon, accent, count, children }: BucketProps) => (
    <div className="flex-1 min-w-0 rounded-xl border border-white/[0.06] bg-[#0d0e13]/55 overflow-hidden flex flex-col">
        <div className="px-3.5 py-2.5 border-b border-white/[0.05] flex items-center gap-2">
            <Icon className={['w-3.5 h-3.5', accent].join(' ')} strokeWidth={2} />
            <span className="text-[11px] font-bold uppercase tracking-widest text-white/65">{title}</span>
            <span className="ml-auto text-[10.5px] font-bold tabular-nums text-white/45 bg-white/[0.04] border border-white/[0.06] rounded-full px-1.5 py-px">
                {count}
            </span>
        </div>
        <div className="flex-1 px-2.5 py-2 flex flex-col gap-1.5 min-h-[100px] max-h-[260px] overflow-y-auto">
            {children}
        </div>
    </div>
);

interface RowProps {
    slot: StudioCalendarSlot;
    timeLabel: string;
    onClick: () => void;
}

const Row = ({ slot, timeLabel, onClick }: RowProps) => {
    const ct = (slot.content_type as StudioContentType) ?? 'text';
    const TypeIcon = TYPE_ICONS[ct] ?? Type;
    const statusMeta = STATUS_TONE[slot.status as StudioSlotStatus] ?? STATUS_TONE.scheduled;
    const StatusIcon = statusMeta.icon;
    const captionPreview = (slot.caption || '').replace(/\s+/g, ' ').trim();

    return (
        <button
            onClick={onClick}
            className="group/row text-left flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-white/[0.04] border border-transparent hover:border-white/[0.08] transition-colors"
        >
            <TypeIcon className="w-3.5 h-3.5 text-white/55 shrink-0" strokeWidth={1.8} />
            <span className="text-[10.5px] font-mono tabular-nums text-white/45 shrink-0">
                {timeLabel}
            </span>
            <span className="flex-1 text-[12px] text-white/85 truncate">
                {captionPreview || statusMeta.label}
            </span>
            <span className={['inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider shrink-0', statusMeta.tone].join(' ')}>
                <StatusIcon className={['w-2.5 h-2.5', slot.status === 'publishing' ? 'animate-spin' : ''].join(' ')} />
            </span>
        </button>
    );
};

export const UpNextTimeline = ({ serverSlots, onOpenSlot }: UpNextTimelineProps) => {
    // Tick the relative-time labels every 30s so "in 2m" stays accurate.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(id);
    }, []);

    const buckets = useMemo(() => {
        const doing: StudioCalendarSlot[] = [];
        const justDone: StudioCalendarSlot[] = [];
        const comingUp: StudioCalendarSlot[] = [];

        for (const slot of serverSlots) {
            if (slot.status === 'publishing') {
                doing.push(slot);
                continue;
            }
            if (slot.status === 'published' || slot.status === 'failed' || slot.status === 'awaiting_user') {
                justDone.push(slot);
                continue;
            }
            if (slot.status === 'scheduled') {
                const ts = new Date(slot.scheduled_at).getTime();
                if (ts >= now - 60_000) comingUp.push(slot);
            }
        }

        // Sort done by most-recently-finished first.
        justDone.sort((a, b) => {
            const aTs = new Date(a.published_at ?? a.scheduled_at).getTime();
            const bTs = new Date(b.published_at ?? b.scheduled_at).getTime();
            return bTs - aTs;
        });
        // Sort coming up by closest-to-fire first.
        comingUp.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));

        return {
            doing,
            justDone: justDone.slice(0, 5),
            comingUp: comingUp.slice(0, 5),
        };
    }, [serverSlots, now]);

    const empty = (label: string) => (
        <div className="flex items-center justify-center h-full text-[11px] text-white/35 italic py-6">
            {label}
        </div>
    );

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
            className="mt-4 flex flex-col sm:flex-row gap-3"
        >
            <Bucket title="Now" icon={Activity} accent="text-amber-300" count={buckets.doing.length}>
                {buckets.doing.length === 0
                    ? empty('Nothing publishing right now')
                    : buckets.doing.map((slot) => (
                        <Row
                            key={slot.id}
                            slot={slot}
                            timeLabel="now"
                            onClick={() => onOpenSlot(slot)}
                        />
                    ))}
            </Bucket>

            <Bucket title="Just done" icon={CheckCircle2} accent="text-emerald-300" count={buckets.justDone.length}>
                {buckets.justDone.length === 0
                    ? empty('Nothing has fired this month yet')
                    : buckets.justDone.map((slot) => (
                        <Row
                            key={slot.id}
                            slot={slot}
                            timeLabel={relativeTime(slot.published_at ?? slot.scheduled_at, now)}
                            onClick={() => onOpenSlot(slot)}
                        />
                    ))}
            </Bucket>

            <Bucket title="Coming up" icon={Zap} accent="text-[#c5f04a]" count={buckets.comingUp.length}>
                {buckets.comingUp.length === 0
                    ? empty('Nothing scheduled yet')
                    : buckets.comingUp.map((slot) => (
                        <Row
                            key={slot.id}
                            slot={slot}
                            timeLabel={relativeTime(slot.scheduled_at, now)}
                            onClick={() => onOpenSlot(slot)}
                        />
                    ))}
            </Bucket>
        </motion.div>
    );
};
