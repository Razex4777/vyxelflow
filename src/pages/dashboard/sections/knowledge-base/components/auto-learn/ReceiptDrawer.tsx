/**
 * ReceiptDrawer — "Why did Auto Learn believe this?"
 *
 * A right-side drawer showing the structured Learning Receipt(s) behind one
 * knowledge card: the learned fact, proposed answer, confidence + trust,
 * the exact evidence excerpt, source type/link, observation date, supporting
 * sources, and any conflicting evidence. Receipts outlive their source — a
 * deleted source is shown as "source unavailable", never erased.
 */
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
    X, Receipt, Loader2, ExternalLink, ShieldCheck, Bot, Globe, FileText,
    MessageSquare, Megaphone, Image as ImageIcon, Film, Plug, Info, AlertTriangle,
    Check, Clock, Link2Off,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type { KnowledgeBaseEntry } from '@/supabase/types';
import { learningReceiptsService, type LearningReceipt, type ReceiptTrust } from '@/supabase/auto_learn';
import { ModalPortal } from '../ModalPortal';
import { ACCENT } from '../shared';

const NAVBAR_H = 56;
const GAP = 12;
const LG_BREAKPOINT = 1024;

const SOURCE_ICONS: Record<string, typeof Globe> = {
    conversation: MessageSquare,
    owner_answer: ShieldCheck,
    urgence_resolution: ShieldCheck,
    page_post: Megaphone,
    comment_bridge: Bot,
    page_info: Info,
    media_image: ImageIcon,
    media_video: Film,
    website: Globe,
    file: FileText,
    connected: Plug,
};

const SOURCE_LABELS: Record<string, string> = {
    conversation: 'Customer conversation',
    owner_answer: 'Your Owner Inbox answer',
    urgence_resolution: 'Your Urgence resolution',
    page_post: 'Page post',
    comment_bridge: 'Comment Bridge reply',
    page_info: 'Page information',
    media_image: 'Post image',
    media_video: 'Post video',
    website: 'Website',
    file: 'Uploaded document',
    connected: 'Connected tool',
};

const TRUST_LABELS: Record<ReceiptTrust, { label: string; cls: string }> = {
    owner: { label: 'Owner-stated', cls: 'bg-[#c5f04a]/10 text-[#c5f04a]' },
    official: { label: 'Official content', cls: 'bg-sky-400/10 text-sky-300' },
    customer: { label: 'Customer-authored', cls: 'bg-amber-400/10 text-amber-300' },
    ai: { label: 'AI-generated', cls: 'bg-violet-400/10 text-violet-300' },
    external: { label: 'External source', cls: 'bg-neutral-400/10 text-neutral-300' },
};

function formatDate(iso: string | null): string {
    if (!iso) return '—';
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function ReceiptDrawer({
    entry,
    onClose,
    onApprove,
}: {
    entry: KnowledgeBaseEntry;
    onClose: () => void;
    /** Review-lane action forwarded from the card list. Resolves false if it failed. */
    onApprove?: (id: string) => Promise<boolean>;
}) {
    const [receipts, setReceipts] = useState<LearningReceipt[] | null>(null);
    const [approving, setApproving] = useState(false);
    const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.innerWidth >= LG_BREAKPOINT);

    useEffect(() => {
        const mql = window.matchMedia(`(min-width: ${LG_BREAKPOINT}px)`);
        const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
        setIsDesktop(mql.matches);
        mql.addEventListener('change', handler);
        return () => mql.removeEventListener('change', handler);
    }, []);

    useEffect(() => {
        let cancelled = false;
        // Back to the loading state first: without this, a switch to another card
        // keeps the previous card's receipts on screen while the new ones load,
        // so the evidence shown belongs to a fact the owner is no longer looking at.
        setReceipts(null);
        learningReceiptsService.forEntry(entry.id)
            .then(rows => { if (!cancelled) setReceipts(rows); })
            .catch(() => { if (!cancelled) setReceipts([]); });
        return () => { cancelled = true; };
    }, [entry.id]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const handleApprove = async () => {
        if (!onApprove || approving) return;
        setApproving(true);
        try {
            // Close only once the approve actually landed. Closing regardless would
            // hide the failure behind a dismissed drawer — the card stays unapproved
            // but the owner has lost the button they'd use to try again.
            if (await onApprove(entry.id)) onClose();
        } finally {
            setApproving(false);
        }
    };

    return (
        <ModalPortal>
            <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-[61] bg-black/50"
                onClick={onClose}
            />
            <motion.aside
                role="dialog"
                aria-modal="true"
                aria-label="Why did Auto Learn believe this?"
                initial={{ x: '105%' }} animate={{ x: 0 }} exit={{ x: '105%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 300 }}
                className={cn(
                    'fixed z-[62] flex flex-col bg-[#131419] shadow-2xl overflow-hidden',
                    isDesktop ? 'rounded-2xl border border-white/[0.05]' : 'inset-0 rounded-none',
                )}
                style={isDesktop ? { top: NAVBAR_H + GAP, bottom: GAP, right: GAP, width: 400, maxWidth: 'calc(100vw - 24px)' } : undefined}
            >
                {/* Header */}
                <div className="flex items-start justify-between p-5 border-b border-white/[0.06] shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-2xl bg-[#c5f04a]/10">
                            <Receipt className="w-5 h-5" style={{ color: ACCENT }} />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-neutral-100">Learning receipt</h2>
                            <p className="text-[11px] text-neutral-500 mt-0.5">Why Auto Learn believes this fact</p>
                        </div>
                    </div>
                    <button onClick={onClose} aria-label="Close receipt" className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {/* The learned fact + proposed answer */}
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">Learned fact</p>
                        <p className="text-[12.5px] font-semibold text-neutral-100 leading-relaxed">{entry.question}</p>
                        <div className="mt-2 rounded-xl bg-[#c5f04a]/[0.04] border border-[#c5f04a]/10 px-3 py-2.5">
                            <p className="text-[12px] text-neutral-300 leading-relaxed whitespace-pre-wrap">{entry.answer}</p>
                        </div>
                        <p className="text-[10px] text-neutral-600 mt-1.5 flex items-center gap-1">
                            <span className={cn('w-1.5 h-1.5 rounded-full', entry.is_active ? '' : 'bg-neutral-600')} style={entry.is_active ? { backgroundColor: ACCENT } : undefined} />
                            {entry.needs_review ? 'Waiting for your review — not used by the AI yet' : entry.is_active ? 'Live — the AI uses this answer now' : 'Paused'}
                        </p>
                    </div>

                    {receipts === null ? (
                        <div className="grid place-items-center py-10 text-neutral-500"><Loader2 className="w-5 h-5 animate-spin" /></div>
                    ) : receipts.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/[0.08] p-4 text-center">
                            <p className="text-[11.5px] text-neutral-500 leading-relaxed">
                                No structured receipt for this card — it was learned before Learning Receipts existed.
                                {entry.learn_note ? <> The original note: <span className="text-neutral-300">“{entry.learn_note}”</span></> : null}
                            </p>
                        </div>
                    ) : receipts.map(receipt => {
                        const Icon = SOURCE_ICONS[receipt.source_type] || Globe;
                        const trust = TRUST_LABELS[receipt.trust] || TRUST_LABELS.external;
                        const isConflict = receipt.kind === 'contradiction';
                        return (
                            <div key={receipt.id} className={cn(
                                'rounded-2xl border p-4 space-y-3',
                                isConflict ? 'border-amber-400/20 bg-amber-400/[0.04]' : 'border-white/[0.06] bg-white/[0.02]',
                            )}>
                                {/* Source line */}
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-200">
                                        <Icon className="w-3.5 h-3.5" style={{ color: ACCENT }} />
                                        {SOURCE_LABELS[receipt.source_type] || receipt.source_type}
                                    </span>
                                    {isConflict && (
                                        <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-400/10 text-amber-300">
                                            <AlertTriangle className="w-2.5 h-2.5" /> Contradiction
                                        </span>
                                    )}
                                    <span className={cn('text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded', trust.cls)}>{trust.label}</span>
                                    <span className={cn(
                                        'text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded',
                                        receipt.confidence === 'high' ? 'bg-[#c5f04a]/10 text-[#c5f04a]' : 'bg-neutral-500/10 text-neutral-400',
                                    )}>
                                        {receipt.confidence === 'high' ? 'High confidence' : 'Low confidence'}
                                    </span>
                                    {!receipt.source_available && (
                                        <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-neutral-500/10 text-neutral-400">
                                            <Link2Off className="w-2.5 h-2.5" /> Source unavailable
                                        </span>
                                    )}
                                </div>

                                {receipt.source_name && (
                                    <p className="text-[11px] text-neutral-400 -mt-1">{receipt.source_name}</p>
                                )}

                                {/* Evidence excerpt */}
                                <div>
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">Evidence</p>
                                    <blockquote className="text-[11.5px] text-neutral-300 leading-relaxed whitespace-pre-wrap rounded-xl bg-black/30 border border-white/[0.05] px-3 py-2.5 max-h-52 overflow-y-auto">
                                        {receipt.evidence_excerpt}
                                    </blockquote>
                                </div>

                                {/* Conflicts */}
                                {receipt.conflicts && receipt.conflicts.length > 0 && (
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80 mb-1">Conflicting evidence</p>
                                        {receipt.conflicts.map((c, i) => (
                                            <p key={i} className="text-[11px] text-amber-200/80 leading-relaxed">{c.reason}</p>
                                        ))}
                                    </div>
                                )}

                                {/* Corroborations */}
                                {receipt.corroborations && receipt.corroborations.length > 0 && (
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                                            Also supported by {receipt.corroborations.length} other source{receipt.corroborations.length === 1 ? '' : 's'}
                                        </p>
                                        <div className="space-y-1.5">
                                            {receipt.corroborations.map((c, i) => {
                                                const CIcon = SOURCE_ICONS[c.source_type] || Globe;
                                                return (
                                                    <div key={i} className="flex items-start gap-2 rounded-lg bg-white/[0.02] border border-white/[0.04] px-2.5 py-2">
                                                        <CIcon className="w-3 h-3 mt-0.5 shrink-0 text-neutral-500" />
                                                        <p className="text-[10.5px] text-neutral-400 leading-snug line-clamp-3">
                                                            <span className="text-neutral-300 font-medium">{SOURCE_LABELS[c.source_type] || c.source_type}:</span> {c.excerpt}
                                                        </p>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Meta */}
                                <div className="flex items-center gap-3 flex-wrap text-[10px] text-neutral-600 pt-1 border-t border-white/[0.04]">
                                    <span className="flex items-center gap-1"><Clock className="w-2.5 h-2.5" /> Observed {formatDate(receipt.observed_at)}</span>
                                    {receipt.source_created_at && <span>Source date {formatDate(receipt.source_created_at)}</span>}
                                    {receipt.run_id && <span>Run {receipt.run_id.slice(0, 8)}</span>}
                                    {receipt.model && <span>{receipt.model}</span>}
                                </div>

                                {/* Open source */}
                                {receipt.source_url && receipt.source_available && (
                                    <a
                                        href={receipt.source_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-300 hover:text-white px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] hover:bg-white/[0.08] transition-colors"
                                    >
                                        <ExternalLink className="w-3 h-3" /> Open original source
                                    </a>
                                )}
                            </div>
                        );
                    })}
                </div>

                {/* Footer action for review-lane cards */}
                {entry.needs_review && onApprove && (
                    <div className="p-4 border-t border-white/[0.06] shrink-0">
                        <button
                            onClick={handleApprove}
                            disabled={approving}
                            className="w-full inline-flex items-center justify-center gap-1.5 text-[12px] font-bold px-3 py-2.5 rounded-xl text-[#0a0b0d] transition-transform hover:scale-[1.01] disabled:opacity-50 cursor-pointer"
                            style={{ backgroundColor: ACCENT }}
                        >
                            <Check className="w-4 h-4" /> {approving ? 'Approving…' : 'Approve — go live'}
                        </button>
                    </div>
                )}
            </motion.aside>
        </ModalPortal>
    );
}
