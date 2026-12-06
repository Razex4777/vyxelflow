/**
 * GapCard — a single Owner-Inbox ticket.
 * Pending: shows who asked, where from, the gap, an SLA ring, and an answer box
 * (Send + Save-to-brain + Ask Agent). Resolved: shows the delivered answer,
 * how long it took, and whether it was learned.
 *
 * Razex Xelite — self-contained card; parent owns the list + actions.
 */

import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
    MessageCircle, Send, ExternalLink, Sparkles, Bot, Clock, CheckCheck, AlertTriangle, Tag, BrainCircuit, HelpCircle, ArrowUpRight,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import { Checkbox } from '@/global/components/ui';
import type { KnowledgeGap } from '@/supabase/types';
import { SlaRing } from './SlaRing';
import { explainWithAgent } from '@/pages/dashboard/dashboard_agent/context/kb-explain-bridge';
import { initials as sharedInitials, timeAgo, durationBetween } from '../utils/format';

const ACCENT = '#c5f04a';

/** Thin wrapper — Gap components use '👤' as the initials fallback. */
const initials = (name?: string | null) => sharedInitials(name, '👤');

interface GapCardProps {
    gap: KnowledgeGap;
    slaMinutes: number;
    onAnswer: (gapId: string, answer: string, saveToBrain: boolean, category?: string | null, tags?: string[] | null) => Promise<boolean>;
    onAskAgent: (gap: KnowledgeGap) => void;
    isHighlighted?: boolean;
    onHighlightClear?: () => void;
}

export function GapCard({ gap, slaMinutes, onAnswer, onAskAgent, isHighlighted, onHighlightClear }: GapCardProps) {
    const [answer, setAnswer] = useState('');
    const [saveToBrain, setSaveToBrain] = useState(true);
    // undefined = untouched (use AI suggestion), string = user-typed (including '' for cleared)
    const [categoryOverride, setCategoryOverride] = useState<string | undefined>(undefined);
    const [tagsOverride, setTagsOverride] = useState<string | undefined>(undefined);
    const [submitting, setSubmitting] = useState(false);
    const isPending = gap.status === 'pending';
    const isComment = gap.source === 'comment';
    const isAutoLearn = gap.source === 'auto_learn';
    const cardRef = useRef<HTMLDivElement>(null);

    // Scroll into view + pulse when highlighted (deep-linked from notification)
    useEffect(() => {
        if (isHighlighted && cardRef.current) {
            cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const timer = setTimeout(() => onHighlightClear?.(), 4000);
            return () => clearTimeout(timer);
        }
    }, [isHighlighted, onHighlightClear]);

    // Display: show override if touched, otherwise show AI suggestion
    const effectiveCategory = categoryOverride !== undefined ? categoryOverride : (gap.suggested_category || '');
    const effectiveTags = tagsOverride !== undefined ? tagsOverride : ((gap.suggested_tags || []).join(', '));

    const submit = async () => {
        if (!answer.trim() || submitting) return;
        setSubmitting(true);
        // If untouched, use AI suggestion (or null). If touched, use the typed value (or null if cleared).
        const cat = categoryOverride !== undefined
            ? (categoryOverride.trim() || null)
            : (gap.suggested_category || null);
        const tagsStr = tagsOverride !== undefined ? tagsOverride : ((gap.suggested_tags || []).join(', '));
        const tags = tagsStr.split(',').map(t => t.trim()).filter(Boolean);
        const ok = await onAnswer(gap.id, answer.trim(), saveToBrain, cat, tags.length > 0 ? tags : null);
        setSubmitting(false);
        if (ok) setAnswer('');
    };

    return (
        <motion.div
            ref={cardRef}
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
                'rounded-2xl border bg-[#1a1b23] border-white/[0.06] overflow-hidden transition-all duration-500',
                isHighlighted && 'ring-2 ring-[#c5f04a]/60 shadow-[0_0_40px_rgba(197,240,74,0.2)] border-[#c5f04a]/40',
            )}
        >
            {/* Header */}
            <div className="flex items-start gap-3 p-4 pb-3">
                {/* Avatar */}
                <div className="shrink-0">
                    {isAutoLearn ? (
                        <div className="w-10 h-10 rounded-full grid place-items-center bg-[#c5f04a]/10 ring-1 ring-[#c5f04a]/20">
                            <BrainCircuit className="w-5 h-5" style={{ color: ACCENT }} />
                        </div>
                    ) : gap.customer_avatar_url ? (
                        <img src={gap.customer_avatar_url} alt="" className="w-10 h-10 rounded-full object-cover ring-1 ring-white/10" />
                    ) : (
                        <div className="w-10 h-10 rounded-full grid place-items-center bg-white/[0.06] text-neutral-300 text-sm font-bold ring-1 ring-white/10">
                            {initials(gap.customer_name)}
                        </div>
                    )}
                </div>

                {/* Identity + meta */}
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-neutral-100 truncate">{gap.customer_name || 'Customer'}</span>
                        <span className={cn(
                            'inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded',
                            isAutoLearn ? 'bg-[#c5f04a]/10 text-[#c5f04a]' :
                            isComment ? 'bg-sky-400/10 text-sky-300' : 'bg-violet-400/10 text-violet-300',
                        )}>
                            {isAutoLearn ? <BrainCircuit className="w-2.5 h-2.5" /> : <MessageCircle className="w-2.5 h-2.5" />}
                            {isAutoLearn ? 'Auto Learn' : isComment ? 'Comment' : 'DM'}
                        </span>
                        {gap.follow_up_count > 0 && isPending && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#f0564a]/10 text-[#f0564a]">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                {gap.follow_up_count} follow-up{gap.follow_up_count > 1 ? 's' : ''}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 mt-0.5">
                        <Clock className="w-3 h-3" />
                        <span>asked {timeAgo(gap.asked_at)}</span>
                    </div>
                    {!isAutoLearn && gap.customer_psid && (
                        <div className="flex items-center gap-2 mt-0.5">
                            <span className="group group/psid relative text-[10px] text-neutral-600 font-mono truncate cursor-help">
                                ID: {gap.customer_psid}
                                <span className="kb-tooltip kb-tooltip-bottom !left-0 !translate-x-0">
                                    {gap.customer_psid}
                                </span>
                            </span>
                            <Tooltip text="Open conversation in Live Inbox">
                            <a
                                href={`/dashboard/insights/facebook/inbox/${gap.customer_psid}`}
                                onClick={(e) => {
                                    e.preventDefault();
                                    window.history.pushState({}, '', `/dashboard/insights/facebook/inbox/${gap.customer_psid}`);
                                    window.dispatchEvent(new PopStateEvent('popstate'));
                                }}
                                className="inline-flex items-center gap-0.5 text-[9px] font-bold text-[#c5f04a]/70 hover:text-[#c5f04a] transition-colors"
                            >
                                <ArrowUpRight className="w-2.5 h-2.5" />
                                Open chat
                            </a>
                            </Tooltip>
                        </div>
                    )}
                </div>

                {/* SLA ring (pending, customer-facing only) or status (resolved) */}
                {isPending ? (
                    isAutoLearn ? (
                        <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded bg-[#c5f04a]/10 text-[#c5f04a] shrink-0">
                            <BrainCircuit className="w-2.5 h-2.5" /> AI
                        </span>
                    ) : (
                        <SlaRing askedAt={gap.asked_at} slaMinutes={slaMinutes} />
                    )
                ) : (
                    <StatusBadge gap={gap} />
                )}
            </div>

            {/* Post preview (comment-sourced) */}
            {isComment && (gap.post_url || gap.post_caption) && (
                <a
                    href={gap.post_url || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="mx-4 mb-3 flex items-center gap-3 p-2.5 rounded-xl bg-black/30 border border-white/[0.05] hover:border-white/15 transition-colors group"
                >
                    {gap.post_thumbnail_url ? (
                        <img src={gap.post_thumbnail_url} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0" />
                    ) : (
                        <div className="w-11 h-11 rounded-lg bg-white/[0.05] grid place-items-center shrink-0">
                            <MessageCircle className="w-4 h-4 text-neutral-500" />
                        </div>
                    )}
                    <p className="text-[11px] text-neutral-400 line-clamp-2 flex-1">{gap.post_caption || 'View original post'}</p>
                    <ExternalLink className="w-3.5 h-3.5 text-neutral-600 group-hover:text-neutral-300 shrink-0" />
                </a>
            )}

            {/* The gap + question */}
            <div className="px-4 space-y-2">
                {gap.ai_gap && (
                    <div className="flex items-start gap-2 text-[12px] text-neutral-300">
                        <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: ACCENT }} />
                        <span className="font-medium">{gap.ai_gap}</span>
                    </div>
                )}
                <p className="text-[12px] text-neutral-400 leading-relaxed border-l-2 border-white/10 pl-3 italic">
                    “{gap.question}”
                </p>
                {/* AI-suggested category + tags */}
                {(gap.suggested_category || (gap.suggested_tags && gap.suggested_tags.length > 0)) && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-neutral-600">AI suggests:</span>
                        {gap.suggested_category && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#c5f04a]/10 text-[#c5f04a]">
                                <Tag className="w-2.5 h-2.5" />
                                {gap.suggested_category}
                            </span>
                        )}
                        {(gap.suggested_tags || []).map((t, i) => (
                            <span key={i} className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.06] text-neutral-400">
                                {t}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* Answer composer (pending) or delivered answer (resolved) */}
            {isPending ? (
                <div className="p-4 pt-3 space-y-2.5">
                    {/* Quick suggestion chips (like Scan & Suggest modal) */}
                    {gap.suggested_answers && gap.suggested_answers.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-[9px] text-neutral-600">Quick fill:</span>
                            {gap.suggested_answers.map((sa, si) => (
                                <button
                                    key={si}
                                    onClick={() => setAnswer(sa)}
                                    className="text-[9px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.06] text-neutral-400 hover:bg-[#c5f04a]/10 hover:text-[#c5f04a] transition-colors"
                                >
                                    {sa.length > 50 ? sa.slice(0, 50) + '…' : sa}
                                </button>
                            ))}
                        </div>
                    )}
                    <textarea
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        placeholder={isAutoLearn ? 'Type the answer Auto Learn should learn…' : 'Type the answer the AI should send the customer…'}
                        rows={2}
                        className="w-full resize-none rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2.5 text-[13px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                    />
                    {/* Category + Tags override (only when saving to brain) */}
                    {saveToBrain && (
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                value={effectiveCategory}
                                onChange={e => setCategoryOverride(e.target.value)}
                                placeholder="Category (auto-filled by AI)"
                                className="rounded-lg bg-black/30 border border-white/[0.05] px-2.5 py-1.5 text-[11px] text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/30 transition-colors"
                            />
                            <input
                                type="text"
                                value={effectiveTags}
                                onChange={e => setTagsOverride(e.target.value)}
                                placeholder="Tags (comma-separated)"
                                className="rounded-lg bg-black/30 border border-white/[0.05] px-2.5 py-1.5 text-[11px] text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/30 transition-colors"
                            />
                        </div>
                    )}
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3">
                            {!isAutoLearn && (
                                <Checkbox
                                    checked={saveToBrain}
                                    onChange={(e) => setSaveToBrain(e.target.checked)}
                                    label="Save to brain"
                                    size="sm"
                                />
                            )}
                            <Tooltip text="Explain this question to the AI agent">
                            <button
                                type="button"
                                onClick={() => explainWithAgent({
                                    question: gap.question,
                                    category: gap.suggested_category || 'General',
                                    hint: gap.ai_gap || undefined,
                                })}
                                className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-md text-neutral-500 hover:text-[#c5f04a] hover:bg-[#c5f04a]/10 transition-colors"
                            >
                                <HelpCircle className="w-3 h-3" />
                                Explain
                            </button>
                            </Tooltip>
                            {!isAutoLearn && (
                                <button
                                    type="button"
                                    onClick={() => onAskAgent(gap)}
                                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-300 hover:text-white px-2 py-1 rounded-lg hover:bg-white/[0.05] transition-colors"
                                >
                                    <Bot className="w-3.5 h-3.5" style={{ color: ACCENT }} />
                                    Ask Agent
                                </button>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={submit}
                            disabled={!answer.trim() || submitting}
                            className="inline-flex items-center gap-1.5 text-[12px] font-bold px-3.5 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]"
                            style={{ backgroundColor: ACCENT }}
                        >
                            <Send className="w-3.5 h-3.5" />
                            {submitting ? 'Sending…' : 'Send'}
                        </button>
                    </div>
                </div>
            ) : (
                <ResolvedFooter gap={gap} />
            )}
        </motion.div>
    );
}

// ── Resolved sub-views ─────────────────────────────────────────────────

function StatusBadge({ gap }: { gap: KnowledgeGap }) {
    if (gap.status === 'auto_resumed') {
        return (
            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded bg-[#f5b94a]/10 text-[#f5b94a] shrink-0">
                <Clock className="w-2.5 h-2.5" /> Auto
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded bg-[#c5f04a]/10 text-[#c5f04a] shrink-0">
            <CheckCheck className="w-2.5 h-2.5" /> {gap.saved_to_brain ? 'Learned' : 'Sent'}
        </span>
    );
}

function ResolvedFooter({ gap }: { gap: KnowledgeGap }) {
    const took = gap.answered_at ? durationBetween(gap.asked_at, gap.answered_at) : null;
    return (
        <div className="p-4 pt-3 space-y-2">
            {gap.answer && (
                <div className="rounded-xl bg-[#c5f04a]/[0.06] border border-[#c5f04a]/15 px-3 py-2.5">
                    <p className="text-[12px] text-neutral-200 leading-relaxed whitespace-pre-wrap">{gap.answer}</p>
                </div>
            )}
            <div className="flex items-center gap-3 text-[10px] text-neutral-500">
                {gap.status === 'auto_resumed'
                    ? <span className="text-[#f5b94a]">AI auto-resumed (SLA passed)</span>
                    : took && <span>answered in {took}</span>}
                {gap.saved_to_brain && <span className="inline-flex items-center gap-1">· <Sparkles className="w-2.5 h-2.5" style={{ color: ACCENT }} /> saved to brain</span>}
            </div>
        </div>
    );
}
