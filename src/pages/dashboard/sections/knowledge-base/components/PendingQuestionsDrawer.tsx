/**
 * PendingQuestionsDrawer — answer Owner-Inbox questions without leaving the brain.
 *
 * A right-side drawer listing every PENDING knowledge-gap question (customer
 * escalations + Auto Learn clarifications) for the page. The owner can answer
 * inline (same answer-gap pipeline as the Owner Inbox — delivery + learn) or
 * delete an Auto Learn question that isn't worth answering. Kept live via a
 * realtime subscription on `knowledge_gaps`, so questions the dashboard agent
 * answers disappear here the moment they're resolved.
 */
import { useEffect, useState, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
    X, Send, Loader2, BrainCircuit, MessageCircle, Trash2, Clock,
    Sparkles, Inbox, ArrowUpRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/utils/cn';
import { useToast } from '@/global/contexts/ToastContext';
import { supabase } from '@/supabase/core/client';
import { ownerInboxService } from '@/supabase/owner_inbox';
import type { KnowledgeGap } from '@/supabase/types';
import { ModalPortal } from './ModalPortal';
import { ACCENT } from './shared';

/** Desktop breakpoint (matches Tailwind `lg`). */
const LG_BREAKPOINT = 1024;
/** Navbar + gap values from layout/constants.ts */
const NAVBAR_H = 56;
const GAP = 12;
/** Safety net in case the realtime socket silently drops (rare). */
const FALLBACK_POLL_MS = 120_000;

function timeAgo(iso: string): string {
    const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
}

export function PendingQuestionsDrawer({
    pageId,
    onClose,
}: {
    pageId: string;
    onClose: () => void;
}) {
    const navigate = useNavigate();
    const { success, error: toastError } = useToast();

    /* ── Responsive: desktop vs mobile ── */
    const [isDesktop, setIsDesktop] = useState(() => window.innerWidth >= LG_BREAKPOINT);
    useEffect(() => {
        const onResize = () => setIsDesktop(window.innerWidth >= LG_BREAKPOINT);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    /* ── Live pending-questions list ── */
    const [gaps, setGaps] = useState<KnowledgeGap[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const fetchGaps = useCallback(async () => {
        try {
            const data = await ownerInboxService.getGaps(pageId, 'pending');
            setGaps(data);
        } catch { /* toast on actions only — the list poll stays silent */ }
        finally { setIsLoading(false); }
    }, [pageId]);

    useEffect(() => {
        fetchGaps();
        let debounce: ReturnType<typeof setTimeout> | null = null;
        const debouncedRefetch = () => {
            if (debounce) clearTimeout(debounce);
            debounce = setTimeout(() => { debounce = null; fetchGaps(); }, 250);
        };
        // DELETE listener is unfiltered: delete payloads only carry the PK
        // (replica identity DEFAULT — Realtime skips RLS on deletes), so the
        // page_id filter can never match. Refetch runs under RLS.
        const channel = supabase
            .channel(`kb_pending_questions_${pageId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'knowledge_gaps', filter: `page_id=eq.${pageId}` },
                debouncedRefetch,
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'knowledge_gaps', filter: `page_id=eq.${pageId}` },
                debouncedRefetch,
            )
            .on(
                'postgres_changes',
                { event: 'DELETE', schema: 'public', table: 'knowledge_gaps' },
                debouncedRefetch,
            )
            .subscribe();
        const fallback = setInterval(fetchGaps, FALLBACK_POLL_MS);
        return () => {
            if (debounce) clearTimeout(debounce);
            clearInterval(fallback);
            supabase.removeChannel(channel);
        };
    }, [fetchGaps, pageId]);

    /* ── Per-question composer state ── */
    const [openId, setOpenId] = useState<string | null>(null);
    const [answer, setAnswer] = useState('');
    const [busyId, setBusyId] = useState<string | null>(null);
    const confirmDeleteRef = useRef<string | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

    const toggleOpen = (gapId: string) => {
        setOpenId(prev => (prev === gapId ? null : gapId));
        setAnswer('');
    };

    const submitAnswer = async (gap: KnowledgeGap) => {
        if (!answer.trim() || busyId) return;
        setBusyId(gap.id);
        const res = await ownerInboxService.answerGap(
            gap.id, answer.trim(), true,
            gap.suggested_category || null,
            gap.suggested_tags && gap.suggested_tags.length ? gap.suggested_tags : null,
        );
        setBusyId(null);
        if (res.success) {
            success(res.learned ? 'Answered & learned 🧠' : 'Answer delivered');
            setOpenId(null);
            setAnswer('');
            fetchGaps();
        } else {
            toastError(res.error || 'Failed to send the answer');
        }
    };

    const deleteQuestion = async (gap: KnowledgeGap) => {
        if (busyId) return;
        if (confirmDeleteRef.current !== gap.id) {
            confirmDeleteRef.current = gap.id;
            setConfirmDeleteId(gap.id);
            setTimeout(() => {
                if (confirmDeleteRef.current === gap.id) {
                    confirmDeleteRef.current = null;
                    setConfirmDeleteId(null);
                }
            }, 3000);
            return;
        }
        confirmDeleteRef.current = null;
        setConfirmDeleteId(null);
        setBusyId(gap.id);
        const res = await ownerInboxService.deleteGap(gap.id);
        setBusyId(null);
        if (res.success) {
            success('Question deleted');
            fetchGaps();
        } else {
            toastError(res.error || 'Failed to delete the question');
        }
    };

    return (
        <ModalPortal>
            <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-[59] bg-black/50"
                onClick={onClose}
            />
            <motion.aside
                initial={{ x: '105%' }} animate={{ x: 0 }} exit={{ x: '105%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 300 }}
                className={cn(
                    'fixed z-[60] flex flex-col bg-[#131419] shadow-2xl overflow-hidden',
                    isDesktop ? 'rounded-2xl border border-white/[0.05]' : 'inset-0 rounded-none',
                )}
                style={isDesktop ? {
                    top: NAVBAR_H + GAP,
                    bottom: GAP,
                    right: GAP,
                    width: 400,
                    maxWidth: 'calc(100vw - 24px)',
                } : undefined}
            >
                {/* ── Header ── */}
                <div className="relative overflow-hidden shrink-0 border-b border-white/[0.06]">
                    <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full opacity-20 blur-3xl pointer-events-none" style={{ backgroundColor: ACCENT }} />
                    <div className="relative flex items-start justify-between p-5">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-2xl bg-[#c5f04a]/10">
                                <Inbox className="w-5 h-5" style={{ color: ACCENT }} />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-neutral-100">Pending Questions</h2>
                                <p className="text-[11px] text-neutral-500 mt-0.5">
                                    {gaps.length
                                        ? `${gaps.length} question${gaps.length === 1 ? '' : 's'} waiting — answers feed the brain`
                                        : 'Everything the AI needed from you is handled'}
                                </p>
                            </div>
                        </div>
                        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors cursor-pointer">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* ── Body ── */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                    {isLoading ? (
                        <div className="flex items-center justify-center py-16 text-neutral-500">
                            <Loader2 className="w-5 h-5 animate-spin" />
                        </div>
                    ) : gaps.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 text-center px-6">
                            <Sparkles className="w-6 h-6 mb-3" style={{ color: ACCENT }} />
                            <p className="text-[13px] font-semibold text-neutral-200">All caught up</p>
                            <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                                When the AI (or Auto Learn) hits something it doesn't know, the question lands here — and in the Owner Inbox.
                            </p>
                        </div>
                    ) : (
                        gaps.map(gap => {
                            const isAutoLearn = gap.source === 'auto_learn';
                            const isOpen = openId === gap.id;
                            const busy = busyId === gap.id;
                            return (
                                <div key={gap.id} className="rounded-xl bg-[#1a1b23] border border-white/[0.05] overflow-hidden">
                                    {/* Row header */}
                                    <button
                                        onClick={() => toggleOpen(gap.id)}
                                        className="w-full flex items-start gap-2.5 p-3 text-left hover:bg-white/[0.02] transition-colors"
                                    >
                                        <div className={cn(
                                            'shrink-0 w-7 h-7 rounded-full grid place-items-center',
                                            isAutoLearn ? 'bg-[#c5f04a]/10' : 'bg-violet-400/10',
                                        )}>
                                            {isAutoLearn
                                                ? <BrainCircuit className="w-3.5 h-3.5" style={{ color: ACCENT }} />
                                                : <MessageCircle className="w-3.5 h-3.5 text-violet-300" />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className={cn(
                                                    'text-[8px] font-black uppercase tracking-wider px-1 py-0.5 rounded',
                                                    isAutoLearn ? 'bg-[#c5f04a]/10 text-[#c5f04a]' : 'bg-violet-400/10 text-violet-300',
                                                )}>
                                                    {isAutoLearn ? 'Auto Learn' : gap.customer_name || 'Customer'}
                                                </span>
                                                <span className="inline-flex items-center gap-0.5 text-[9px] text-neutral-600">
                                                    <Clock className="w-2.5 h-2.5" />
                                                    {timeAgo(gap.asked_at)}
                                                </span>
                                            </div>
                                            <p className="text-[12px] text-neutral-200 leading-relaxed mt-1">{gap.question}</p>
                                            {gap.ai_gap && (
                                                <p className="text-[10px] text-neutral-500 mt-0.5 line-clamp-2">{gap.ai_gap}</p>
                                            )}
                                        </div>
                                    </button>

                                    {/* Inline composer */}
                                    {isOpen && (
                                        <div className="px-3 pb-3 space-y-2 border-t border-white/[0.04] pt-2.5">
                                            {gap.suggested_answers && gap.suggested_answers.length > 0 && (
                                                <div className="flex items-center gap-1 flex-wrap">
                                                    <span className="text-[9px] text-neutral-600">Quick fill:</span>
                                                    {gap.suggested_answers.map((sa, si) => (
                                                        <button
                                                            key={si}
                                                            onClick={() => setAnswer(sa)}
                                                            className="text-[9px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.06] text-neutral-400 hover:bg-[#c5f04a]/10 hover:text-[#c5f04a] transition-colors"
                                                        >
                                                            {sa.length > 40 ? sa.slice(0, 40) + '...' : sa}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                            <textarea
                                                value={answer}
                                                onChange={e => setAnswer(e.target.value)}
                                                placeholder={isAutoLearn ? 'Type the answer to save to the brain...' : 'Type the answer the AI should send the customer...'}
                                                rows={3}
                                                disabled={busy}
                                                className="w-full resize-none rounded-lg bg-black/40 border border-white/[0.07] px-2.5 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                                            />
                                            <div className="flex items-center justify-between gap-2">
                                                {isAutoLearn ? (
                                                    <button
                                                        onClick={() => deleteQuestion(gap)}
                                                        disabled={busy}
                                                        className={cn(
                                                            'inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg transition-colors',
                                                            confirmDeleteId === gap.id
                                                                ? 'text-red-300 bg-red-500/20'
                                                                : 'text-neutral-500 hover:text-red-400 hover:bg-red-500/10',
                                                        )}
                                                    >
                                                        <Trash2 className="w-3 h-3" />
                                                        {confirmDeleteId === gap.id ? 'Confirm?' : 'Delete'}
                                                    </button>
                                                ) : <span />}
                                                <button
                                                    onClick={() => submitAnswer(gap)}
                                                    disabled={!answer.trim() || busy}
                                                    className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]"
                                                    style={{ backgroundColor: ACCENT }}
                                                >
                                                    {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                                    {busy ? 'Sending...' : isAutoLearn ? 'Save to brain' : 'Answer'}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                {/* ── Footer: jump to the full Owner Inbox ── */}
                <div className="shrink-0 border-t border-white/[0.06] p-3">
                    <button
                        onClick={() => { onClose(); navigate('/dashboard/owner-inbox?tab=questions'); }}
                        className="w-full inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold px-3 py-2 rounded-xl text-neutral-300 bg-white/[0.04] hover:bg-white/[0.07] hover:text-white transition-colors"
                    >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        Open the full Owner Inbox
                    </button>
                </div>
            </motion.aside>
        </ModalPortal>
    );
}
