/**
 * Studio · SlotEditorModal
 * ─────────────────────────────────────────────────────────────────────────
 * Single modal that handles both new draft slots and edits to existing
 * server slots. The parent passes `mode: 'create' | 'edit'` plus the
 * relevant payload. Razex Xelite — keep dumb. No network calls inside.
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trash2, Save, Plus, Send, Loader2, Zap, Hand, Sparkles } from 'lucide-react';
import {
    STUDIO_CONTENT_TYPES,
    studioService,
    type StudioCalendarSlot,
    type StudioContentType,
    type StudioPublishMode,
} from '../../../../../../supabase/studio';
import type { DraftSlot } from '../hooks/useCalendarLogic';

export type SlotEditorPayload =
    | { mode: 'create'; dateIso: string }
    | { mode: 'edit'; slot: StudioCalendarSlot | DraftSlot; isDraft: boolean };

interface SlotEditorModalProps {
    payload: SlotEditorPayload | null;
    onClose: () => void;
    onCreate: (data: Omit<DraftSlot, 'tmpId'>) => void;
    onUpdateDraft: (tmpId: string, patch: Partial<DraftSlot>) => void;
    onUpdateServer: (slotId: string, patch: Partial<StudioCalendarSlot>) => void;
    onDelete: (slot: StudioCalendarSlot | DraftSlot, isDraft: boolean) => void;
    /** Called after a successful publish so the parent can refresh the grid. */
    onPublished?: (slotId: string) => void;
    /**
     * Razex Xelite — the page-level `default_scheduling_mode` from
     * studio_settings, already mapped to a publish_mode. Seeds the
     * "Publish mode" segmented control on `create`. Defaults to manual
     * when not provided so first-render still works.
     */
    defaultPublishMode?: StudioPublishMode;
}

const DEFAULT_TIME = '18:00';

function buildIso(dateIso: string, hhmm: string): string {
    const [h, m] = hhmm.split(':').map((n) => Number(n));
    const d = new Date(dateIso + 'T00:00:00');
    d.setHours(Number.isFinite(h) ? h : 18, Number.isFinite(m) ? m : 0, 0, 0);
    return d.toISOString();
}

function isoToTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return DEFAULT_TIME;
    return [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
}

function isoToDate(iso: string): string {
    return iso.slice(0, 10);
}

export const SlotEditorModal = ({
    payload,
    onClose,
    onCreate,
    onUpdateDraft,
    onUpdateServer,
    onDelete,
    onPublished,
    defaultPublishMode = 'manual',
}: SlotEditorModalProps) => {
    const [contentType, setContentType] = useState<StudioContentType>('photo');
    const [dateIso, setDateIso] = useState<string>('');
    const [time, setTime] = useState<string>(DEFAULT_TIME);
    const [caption, setCaption] = useState<string>('');
    const [hashtagsRaw, setHashtagsRaw] = useState<string>('');
    const [publishMode, setPublishMode] = useState<StudioPublishMode>('manual');
    const [isPublishing, setIsPublishing] = useState<boolean>(false);
    const [publishError, setPublishError] = useState<string | null>(null);

    // Server slots that are not yet final (and not a local draft) can be
    // pushed live with a single tap. Drafts must be saved first.
    const editingServer = payload?.mode === 'edit' && !payload.isDraft;
    const serverSlot = editingServer ? (payload.slot as StudioCalendarSlot) : null;
    const canPublishNow =
        !!serverSlot &&
        ['scheduled', 'awaiting_user', 'failed'].includes(serverSlot.status);

    useEffect(() => {
        if (!payload) return;
        // Reset publish UI state every time we (re)open the modal.
        setIsPublishing(false);
        setPublishError(null);
        if (payload.mode === 'create') {
            setContentType('photo');
            setDateIso(payload.dateIso);
            setTime(DEFAULT_TIME);
            setCaption('');
            setHashtagsRaw('');
            // Razex Xelite — seed the publish mode from the page's
            // default_scheduling_mode setting so manual users don't have
            // to flip it off auto every single time.
            setPublishMode(defaultPublishMode);
        } else {
            const s = payload.slot;
            setContentType((s.content_type as StudioContentType) || 'photo');
            setDateIso(isoToDate(s.scheduled_at));
            setTime(isoToTime(s.scheduled_at));
            setCaption(s.caption ?? '');
            setHashtagsRaw((s.hashtags ?? []).join(' '));
            // Prefer the new column; fall back to the legacy auto_publish bool
            // so existing rows pick a sensible mode without a backfill.
            // (Drafts always carry publish_mode now — only server slots
            // need the bool fallback.)
            const serverFallback = (s as StudioCalendarSlot).auto_publish ?? false;
            const fallback: StudioPublishMode = serverFallback ? 'auto' : 'manual';
            setPublishMode((s.publish_mode as StudioPublishMode | null) ?? fallback);
        }
    }, [payload]);

    const handleSave = () => {
        if (!payload) return;
        const isoTimestamp = buildIso(dateIso, time);
        const hashtags = hashtagsRaw
            .split(/[\s,]+/)
            .map((t) => t.replace(/^#/, '').trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 30);

        if (payload.mode === 'create') {
            onCreate({
                scheduled_at: isoTimestamp,
                content_type: contentType,
                caption,
                hashtags,
                asset_ids: [],
                publish_mode: publishMode,
            });
        } else {
            const patch = {
                scheduled_at: isoTimestamp,
                content_type: contentType,
                caption,
                hashtags,
                publish_mode: publishMode,
                // Keep the legacy boolean in sync so any old code paths that
                // still read `auto_publish` keep working until we remove it.
                auto_publish: publishMode === 'auto' || publishMode === 'smart',
            };
            if (payload.isDraft) {
                onUpdateDraft((payload.slot as DraftSlot).tmpId, patch);
            } else {
                onUpdateServer((payload.slot as StudioCalendarSlot).id, patch as Partial<StudioCalendarSlot>);
            }
        }
        onClose();
    };

    const handleDelete = () => {
        if (!payload || payload.mode !== 'edit') return;
        onDelete(payload.slot, payload.isDraft);
        onClose();
    };

    const handlePublishNow = async () => {
        if (!serverSlot || !canPublishNow || isPublishing) return;
        setIsPublishing(true);
        setPublishError(null);
        try {
            const result = await studioService.publishNow(serverSlot.id);
            if (result.ok && (result.status === 'published' || result.status === 'awaiting_user')) {
                onPublished?.(serverSlot.id);
                onClose();
            } else {
                // Either ok=false (has `error`) or ok=true with an unexpected status.
                // Discriminated union forces us to narrow before reading `error`.
                const errMsg = result.ok ? undefined : result.error;
                setPublishError(errMsg || `Publish ${result.status}`);
            }
        } catch (err) {
            setPublishError(err instanceof Error ? err.message : 'Publish failed');
        } finally {
            setIsPublishing(false);
        }
    };

    return (
        <AnimatePresence>
            {payload && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={onClose}
                >
                    <motion.div
                        initial={{ y: 16, opacity: 0, scale: 0.97 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: 8, opacity: 0, scale: 0.98 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-2xl bg-[#15161c] border border-white/[0.08] shadow-[0_20px_60px_rgba(0,0,0,0.55)] overflow-hidden"
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.05]">
                            <div>
                                <h2 className="text-[15px] font-semibold tracking-tight text-white">
                                    {payload.mode === 'create' ? 'New slot' : 'Edit slot'}
                                </h2>
                                <p className="text-[11.5px] text-white/45 mt-0.5">
                                    {payload.mode === 'create' ? 'Stays as a draft until you save the calendar.' : 'Changes apply when you save the calendar.'}
                                </p>
                            </div>
                            <button onClick={onClose} className="p-1.5 rounded-md text-white/55 hover:text-white hover:bg-white/[0.05]">
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-5 space-y-4">
                            {/* Content type */}
                            <div>
                                <label className="block text-[10.5px] font-bold uppercase tracking-widest text-white/45 mb-1.5">
                                    Content type
                                </label>
                                <div className="flex flex-wrap gap-1.5">
                                    {STUDIO_CONTENT_TYPES.map((t) => (
                                        <button
                                            key={t}
                                            onClick={() => setContentType(t)}
                                            className={[
                                                'px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition-colors capitalize',
                                                contentType === t
                                                    ? 'bg-[#c5f04a] text-black border-[#c5f04a]'
                                                    : 'bg-white/[0.03] text-white/65 border-white/[0.08] hover:text-white',
                                            ].join(' ')}
                                        >
                                            {t}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Date + time */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[10.5px] font-bold uppercase tracking-widest text-white/45 mb-1.5">
                                        Date
                                    </label>
                                    <input
                                        type="date"
                                        value={dateIso}
                                        onChange={(e) => setDateIso(e.target.value)}
                                        className="w-full rounded-lg bg-black/30 border border-white/[0.06] px-3 py-2 text-[13px] text-white/85 focus:outline-none focus:border-[#c5f04a]/[0.40]"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10.5px] font-bold uppercase tracking-widest text-white/45 mb-1.5">
                                        Time
                                    </label>
                                    <input
                                        type="time"
                                        value={time}
                                        onChange={(e) => setTime(e.target.value)}
                                        className="w-full rounded-lg bg-black/30 border border-white/[0.06] px-3 py-2 text-[13px] text-white/85 focus:outline-none focus:border-[#c5f04a]/[0.40]"
                                    />
                                </div>
                            </div>

                            {/* Caption */}
                            <div>
                                <label className="block text-[10.5px] font-bold uppercase tracking-widest text-white/45 mb-1.5">
                                    Caption
                                </label>
                                <textarea
                                    value={caption}
                                    onChange={(e) => setCaption(e.target.value)}
                                    rows={3}
                                    placeholder="What's the post about?"
                                    className="w-full resize-none rounded-lg bg-black/30 border border-white/[0.06] px-3 py-2 text-[13px] text-white/85 placeholder:text-white/30 focus:outline-none focus:border-[#c5f04a]/[0.40]"
                                />
                            </div>

                            {/* Hashtags */}
                            <div>
                                <label className="block text-[10.5px] font-bold uppercase tracking-widest text-white/45 mb-1.5">
                                    Hashtags <span className="font-normal normal-case text-white/35">(space or comma separated, no #)</span>
                                </label>
                                <input
                                    type="text"
                                    value={hashtagsRaw}
                                    onChange={(e) => setHashtagsRaw(e.target.value)}
                                    placeholder="weekendpromo skincare offer"
                                    className="w-full rounded-lg bg-black/30 border border-white/[0.06] px-3 py-2 text-[13px] text-white/85 placeholder:text-white/30 focus:outline-none focus:border-[#c5f04a]/[0.40]"
                                />
                            </div>

                            {/* Publish mode — segmented 3-way control */}
                            <div>
                                <label className="block text-[10.5px] font-bold uppercase tracking-widest text-white/45 mb-1.5">
                                    Publish mode
                                </label>
                                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
                                    {([
                                        { mode: 'auto', icon: Zap, label: 'Auto', sub: 'Posts itself' },
                                        { mode: 'manual', icon: Hand, label: 'Manual', sub: 'You tap' },
                                        { mode: 'smart', icon: Sparkles, label: 'Smart', sub: 'AI picks' },
                                    ] as Array<{ mode: StudioPublishMode; icon: typeof Zap; label: string; sub: string }>).map((opt) => {
                                        const Icon = opt.icon;
                                        const active = publishMode === opt.mode;
                                        return (
                                            <button
                                                key={opt.mode}
                                                onClick={() => setPublishMode(opt.mode)}
                                                className={[
                                                    'relative flex flex-col items-start gap-0.5 px-3 py-2 rounded-lg transition-all duration-200 text-left',
                                                    active
                                                        ? 'bg-[#c5f04a] text-black shadow-[0_0_18px_-6px_rgba(197,240,74,0.55)]'
                                                        : 'bg-transparent text-white/55 hover:text-white hover:bg-white/[0.04]',
                                                ].join(' ')}
                                            >
                                                <div className="flex items-center gap-1.5">
                                                    <Icon className="w-3.5 h-3.5" strokeWidth={active ? 2.4 : 1.8} />
                                                    <span className="text-[12px] font-bold">{opt.label}</span>
                                                </div>
                                                <span className={[
                                                    'text-[10.5px] font-medium leading-tight',
                                                    active ? 'text-black/65' : 'text-white/40',
                                                ].join(' ')}>
                                                    {opt.sub}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="mt-1.5 text-[11px] text-white/45 leading-snug">
                                    {publishMode === 'auto' && 'We post on schedule, no taps required.'}
                                    {publishMode === 'manual' && "We notify you when it's time and wait for your tap to publish."}
                                    {publishMode === 'smart' && 'AI checks engagement signals before firing — postpones if the window looks weak.'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col gap-2 px-5 py-3.5 border-t border-white/[0.05] bg-black/25">
                            {publishError && (
                                <div className="text-[11.5px] text-red-300 bg-red-500/[0.07] border border-red-400/[0.18] rounded-md px-3 py-1.5">
                                    {publishError}
                                </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                                {payload.mode === 'edit' ? (
                                    <button
                                        onClick={handleDelete}
                                        disabled={isPublishing}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold text-red-300 hover:text-red-200 hover:bg-red-500/[0.08] transition-colors disabled:opacity-40"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        Delete
                                    </button>
                                ) : <span />}

                                <div className="flex items-center gap-2">
                                    {canPublishNow && (
                                        <button
                                            onClick={handlePublishNow}
                                            disabled={isPublishing}
                                            className={[
                                                'group relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-bold transition-colors',
                                                'bg-white/[0.04] text-white border border-white/[0.10] hover:bg-white/[0.08] hover:border-white/[0.18]',
                                                isPublishing ? 'cursor-wait' : '',
                                            ].join(' ')}
                                        >
                                            {isPublishing
                                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                : <Send className="w-3.5 h-3.5" />}
                                            {serverSlot?.status === 'failed' ? 'Retry publish' : 'Publish now'}
                                            <span className="kb-tooltip kb-tooltip-bottom">{serverSlot?.status === 'failed' ? 'Retry publish now' : 'Publish to Facebook now (overrides auto-publish setting)'}</span>
                                        </button>
                                    )}
                                    <button
                                        onClick={handleSave}
                                        disabled={isPublishing}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-bold bg-[#c5f04a] text-black hover:bg-[#d3ff5a] disabled:opacity-50"
                                    >
                                        {payload.mode === 'create' ? <Plus className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                                        {payload.mode === 'create' ? 'Add slot' : 'Save changes'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
