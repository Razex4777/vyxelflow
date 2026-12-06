/**
 * RunTrace — the glass box: a full-screen inspector for one Auto Learn pass.
 *
 * Counters lie by omission. "3 posts" tells you nothing about WHY the brain
 * learned the wrong thing, skipped your website, or interrupted you with a
 * question your own docs already answered. This shows the raw material instead:
 * every source with its real content, every thought in full, every tool call
 * with what actually came back, and every card with the rule that decided it.
 *
 * Four tabs, because these are four different questions:
 *   Reasoning  — how did it think? what did it call?
 *   Sources    — what did it actually read? (names + content, not counts)
 *   Cards      — what did it decide, and why did each land where it did?
 *   Questions  — what did it interrupt me with? (should usually be empty)
 */
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X, Brain, Wrench, CheckCircle2, XCircle, Sparkles, AlertTriangle,
    Database, Layers, HelpCircle, ScrollText, ExternalLink, Clock,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type {
    AutoLearnRun, ReasoningStep, TraceEvidence, TraceDecision,
} from '@/supabase/auto_learn';
import { ModalPortal } from './ModalPortal';
import { ACCENT } from './shared';

/** Trust tiers, in the language the owner cares about: can this go live alone? */
const TRUST_META: Record<string, { dot: string; label: string; hint: string }> = {
    owner: { dot: 'bg-emerald-400', label: 'You said it', hint: 'Highest trust — can auto-publish' },
    official: { dot: 'bg-sky-400', label: 'Your official content', hint: 'Can auto-publish' },
    customer: { dot: 'bg-amber-400', label: 'A customer said it', hint: 'Always waits for review' },
    ai: { dot: 'bg-red-400', label: 'AI-generated', hint: 'Never auto-publishes' },
    external: { dot: 'bg-neutral-400', label: 'Fetched from the web', hint: 'Never auto-publishes alone' },
};

const SOURCE_LABEL: Record<string, string> = {
    page_info: 'Page info',
    page_post: 'Facebook post',
    conversation: 'Customer chat',
    owner_answer: 'Your inbox answer',
    urgence_resolution: 'Your urgence reply',
    comment_bridge: 'AI comment reply',
    media_image: 'Post image',
    media_video: 'Post video',
    website: 'Website',
    file: 'Document',
    connected: 'Connected tool',
    web_search: 'Web search',
};

type Tab = 'reasoning' | 'sources' | 'cards' | 'questions';

function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' }) {
    return (
        <span className={cn(
            'text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0',
            tone === 'good' && 'bg-[#c5f04a]/15 text-[#c5f04a]',
            tone === 'warn' && 'bg-amber-400/15 text-amber-300',
            tone === 'bad' && 'bg-red-400/15 text-red-300',
            tone === 'neutral' && 'bg-white/[0.06] text-neutral-400',
        )}>
            {children}
        </span>
    );
}

/* ── Tab: how it reasoned ─────────────────────────────────────────────── */
function ReasoningTab({ steps }: { steps: ReasoningStep[] }) {
    if (!steps.length) {
        return <p className="text-[12px] text-neutral-500">No reasoning was recorded for this pass.</p>;
    }
    return (
        <div className="space-y-5">
            {steps.map((s, i) => (
                <div key={i} className="relative pl-6">
                    {i < steps.length - 1 && <span className="absolute left-[7px] top-6 bottom-[-20px] w-px bg-white/[0.07]" />}
                    <span className={cn(
                        'absolute left-0 top-1 w-[15px] h-[15px] rounded-full grid place-items-center',
                        s.concluded ? 'bg-[#c5f04a]/20' : s.tool ? 'bg-sky-400/20' : 'bg-white/[0.06]',
                    )}>
                        <span className={cn(
                            'w-[7px] h-[7px] rounded-full',
                            s.concluded ? 'bg-[#c5f04a]' : s.tool ? 'bg-sky-400' : 'bg-neutral-500',
                        )} />
                    </span>

                    <div className="flex items-center gap-1.5 mb-1.5">
                        {s.concluded
                            ? <Sparkles className="w-3.5 h-3.5" style={{ color: ACCENT }} />
                            : <Brain className="w-3.5 h-3.5 text-neutral-500" />}
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-neutral-400">
                            {s.concluded ? 'Final decision' : `Turn ${s.turn} · thinking`}
                        </span>
                    </div>

                    {/* Full thought — never truncated. RTL-aware for Darija/Arabic. */}
                    <p dir="auto" className="text-[12.5px] leading-relaxed text-neutral-200 whitespace-pre-wrap rounded-lg bg-white/[0.03] border border-white/[0.06] p-3">
                        {s.thought || <span className="text-neutral-600 italic">(no reasoning text)</span>}
                    </p>

                    {s.tool && (
                        <div className="mt-2 rounded-lg border border-sky-400/25 bg-sky-400/[0.05] overflow-hidden">
                            <div className="flex items-center gap-2 px-3 py-2 border-b border-sky-400/15">
                                <Wrench className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                <code className="text-[12px] font-bold text-sky-300">{s.tool}</code>
                                {s.ok === true && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                                {s.ok === false && <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />}
                                <span className="ml-auto flex items-center gap-2 shrink-0">
                                    {s.evidence_id && <Pill tone="good">→ [{s.evidence_id}]</Pill>}
                                    {typeof s.ms === 'number' && (
                                        <span className="text-[10px] text-neutral-500 flex items-center gap-0.5">
                                            <Clock className="w-2.5 h-2.5" />{s.ms}ms
                                        </span>
                                    )}
                                </span>
                            </div>
                            {s.args && (
                                <code className="block px-3 py-1.5 text-[11px] text-neutral-400 break-all border-b border-sky-400/10">
                                    {JSON.stringify(s.args)}
                                </code>
                            )}
                            {s.observation && (
                                <div className="px-3 py-2">
                                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                                        What came back
                                    </p>
                                    <pre dir="auto" className="text-[11px] leading-relaxed text-neutral-300 whitespace-pre-wrap max-h-56 overflow-y-auto">
                                        {s.observation}
                                    </pre>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

/* ── Tab: what it actually read ───────────────────────────────────────── */
function SourcesTab({ evidence }: { evidence: TraceEvidence[] }) {
    if (!evidence.length) {
        return (
            <p className="text-[12px] text-amber-300/90 leading-relaxed">
                It read nothing this pass. Auto Learn only sees material created <em>after</em> the
                previous run — running it twice in a row leaves an empty window.
            </p>
        );
    }
    return (
        <div className="space-y-2.5">
            {evidence.map((e) => {
                const t = TRUST_META[e.trust] || TRUST_META.external;
                return (
                    <div key={e.id} className="rounded-lg border border-white/[0.07] bg-white/[0.02] overflow-hidden">
                        <div className="flex items-center gap-2 px-3 py-2 border-b border-white/[0.05] flex-wrap">
                            <code className="text-[11px] font-bold text-neutral-300 shrink-0">[{e.id}]</code>
                            <Pill>{SOURCE_LABEL[e.source_type] || e.source_type}</Pill>
                            <span className="flex items-center gap-1.5 shrink-0" title={t.hint}>
                                <span className={cn('w-2 h-2 rounded-full', t.dot)} />
                                <span className="text-[10.5px] text-neutral-400">{t.label}</span>
                            </span>
                            <span className="text-[10px] text-neutral-600 ml-auto shrink-0">{e.chars.toLocaleString()} chars</span>
                        </div>
                        <div className="px-3 py-2">
                            <p className="text-[11px] font-semibold text-neutral-400 mb-1 flex items-center gap-1.5">
                                {e.source_name}
                                {e.source_url && (
                                    <a
                                        href={e.source_url} target="_blank" rel="noopener noreferrer"
                                        className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-0.5"
                                    >
                                        <ExternalLink className="w-3 h-3" />
                                    </a>
                                )}
                            </p>
                            {/* The ACTUAL content it reasoned over. */}
                            <pre dir="auto" className="text-[11.5px] leading-relaxed text-neutral-300 whitespace-pre-wrap max-h-72 overflow-y-auto">
                                {e.text}
                            </pre>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

/* ── Tab: what it decided, and why ────────────────────────────────────── */
function CardsTab({ decisions }: { decisions: TraceDecision[] }) {
    if (!decisions.length) {
        return <p className="text-[12px] text-neutral-500">It proposed no cards this pass.</p>;
    }
    return (
        <div className="space-y-2.5">
            {decisions.map((d, i) => (
                <div key={i} className={cn(
                    'rounded-lg border overflow-hidden',
                    d.outcome === 'live' && 'border-[#c5f04a]/25 bg-[#c5f04a]/[0.04]',
                    d.outcome === 'review' && 'border-amber-400/25 bg-amber-400/[0.04]',
                    d.outcome === 'duplicate' && 'border-white/[0.07] bg-white/[0.02]',
                )}>
                    <div className="flex items-center gap-2 px-3 py-2 border-b border-white/[0.05] flex-wrap">
                        {d.outcome === 'live' && <Pill tone="good">✓ LIVE</Pill>}
                        {d.outcome === 'review' && <Pill tone="warn">◐ WAITING FOR YOU</Pill>}
                        {d.outcome === 'duplicate' && <Pill>🔁 DUPLICATE</Pill>}
                        {d.confidence && <Pill tone={d.confidence === 'high' ? 'good' : 'neutral'}>{d.confidence} confidence</Pill>}
                        {d.trust && <Pill>{TRUST_META[d.trust]?.label || d.trust}</Pill>}
                        {d.evidence_ids?.length > 0 && (
                            <span className="text-[10px] text-neutral-500 ml-auto shrink-0">
                                from {d.evidence_ids.map((id) => `[${id}]`).join(' ')}
                            </span>
                        )}
                    </div>
                    <div className="px-3 py-2.5">
                        <p dir="auto" className="text-[12.5px] font-semibold text-neutral-100 leading-snug">{d.question}</p>
                        <p dir="auto" className="text-[11.5px] text-neutral-400 mt-1 leading-relaxed whitespace-pre-wrap">{d.answer}</p>
                        {/* The exact rule that decided this card's fate. */}
                        <p className="mt-2 pt-2 border-t border-white/[0.05] text-[11px] text-neutral-500">
                            <span className="font-semibold text-neutral-400">Why: </span>{d.reason}
                        </p>
                    </div>
                </div>
            ))}
        </div>
    );
}

/* ── Tab: what it interrupted you with ────────────────────────────────── */
function QuestionsTab({ questions }: { questions: { question: string; context: string }[] }) {
    if (!questions.length) {
        return (
            <div className="rounded-lg border border-[#c5f04a]/20 bg-[#c5f04a]/[0.05] p-4">
                <p className="text-[12.5px] font-semibold text-[#c5f04a] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> It didn't need to ask you anything
                </p>
                <p className="text-[11.5px] text-neutral-400 mt-1 leading-relaxed">
                    Every fact it wanted came from a source it could read. This is the ideal outcome.
                </p>
            </div>
        );
    }
    return (
        <div className="space-y-2.5">
            <p className="text-[11.5px] text-neutral-500 leading-relaxed">
                It couldn't answer these from any source it could read, so it asked you.
                If one of these <em>is</em> answered on a page you configured, it failed to dig deep enough.
            </p>
            {questions.map((q, i) => (
                <div key={i} className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                    <p dir="auto" className="text-[12.5px] font-semibold text-neutral-100 leading-snug flex items-start gap-1.5">
                        <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-neutral-500" />
                        {q.question}
                    </p>
                    {q.context && (
                        <p dir="auto" className="text-[11.5px] text-neutral-500 mt-1.5 leading-relaxed pl-[22px]">{q.context}</p>
                    )}
                </div>
            ))}
        </div>
    );
}

/* ── The modal ────────────────────────────────────────────────────────── */
export function RunTraceModal({ run, onClose }: { run: AutoLearnRun; onClose: () => void }) {
    const stats = run.stats || {};
    const trace = stats.reasoning;
    const steps = trace?.steps || [];
    const evidence = trace?.evidence || [];
    const decisions = stats.decisions || [];
    const questions = stats.questions || [];
    const toolCalls = steps.filter((s) => s.tool).length;

    const [tab, setTab] = useState<Tab>('reasoning');

    const TABS: { id: Tab; label: string; icon: typeof Brain; count: number }[] = [
        { id: 'reasoning', label: 'Reasoning', icon: ScrollText, count: steps.length },
        { id: 'sources', label: 'What it read', icon: Database, count: evidence.length },
        { id: 'cards', label: 'Cards', icon: Layers, count: decisions.length },
        { id: 'questions', label: 'Asked you', icon: HelpCircle, count: questions.length },
    ];

    return (
        <ModalPortal>
            <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm"
                onClick={onClose}
            />
            <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8 }}
                transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                className="fixed z-[71] inset-3 sm:inset-6 lg:inset-x-[8vw] lg:inset-y-[5vh] flex flex-col rounded-2xl border border-white/[0.08] bg-[#131419] shadow-2xl overflow-hidden"
            >
                {/* Header */}
                <div className="shrink-0 border-b border-white/[0.07]">
                    <div className="flex items-start justify-between p-4 sm:p-5">
                        <div className="min-w-0">
                            <h2 className="text-[15px] font-bold text-neutral-100">How Auto Learn thought</h2>
                            <p className="text-[11.5px] text-neutral-500 mt-0.5">
                                {new Date(run.started_at).toLocaleString()} · {run.trigger} ·{' '}
                                {steps.length} turn{steps.length === 1 ? '' : 's'} · {toolCalls} tool call{toolCalls === 1 ? '' : 's'}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <span className="hidden sm:flex items-center gap-1.5">
                                <Pill tone="good">{run.entries_added} live</Pill>
                                {run.entries_review > 0 && <Pill tone="warn">{run.entries_review} review</Pill>}
                                {run.entries_flagged > 0 && <Pill tone="bad">{run.entries_flagged} flagged</Pill>}
                            </span>
                            <button
                                onClick={onClose}
                                className="p-1.5 rounded-lg hover:bg-white/[0.07] text-neutral-400 hover:text-white transition-colors cursor-pointer"
                            >
                                <X className="w-[18px] h-[18px]" />
                            </button>
                        </div>
                    </div>

                    {/* Tabs */}
                    <div className="flex gap-1 px-3 sm:px-4 overflow-x-auto">
                        {TABS.map((t) => (
                            <button
                                key={t.id}
                                onClick={() => setTab(t.id)}
                                className={cn(
                                    'flex items-center gap-1.5 px-3 py-2 text-[12px] font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer whitespace-nowrap',
                                    tab === t.id
                                        ? 'border-[#c5f04a] text-neutral-100'
                                        : 'border-transparent text-neutral-500 hover:text-neutral-300',
                                )}
                            >
                                <t.icon className="w-3.5 h-3.5" />
                                {t.label}
                                {t.count > 0 && (
                                    <span className="text-[10px] text-neutral-500">{t.count}</span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                    {trace?.note && (
                        <p className="mb-4 flex items-start gap-1.5 text-[11.5px] text-amber-300/90 leading-relaxed rounded-lg border border-amber-400/20 bg-amber-400/[0.06] p-2.5">
                            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                            {trace.note}
                        </p>
                    )}
                    {tab === 'reasoning' && <ReasoningTab steps={steps} />}
                    {tab === 'sources' && <SourcesTab evidence={evidence} />}
                    {tab === 'cards' && <CardsTab decisions={decisions} />}
                    {tab === 'questions' && <QuestionsTab questions={questions} />}
                </div>
            </motion.div>
        </ModalPortal>
    );
}

/** The row-level trigger that opens the inspector. */
export function RunTrace({ run }: { run: AutoLearnRun }) {
    const [open, setOpen] = useState(false);

    const stats = run.stats || {};
    const steps = stats.reasoning?.steps || [];
    const toolCalls = steps.filter((s) => s.tool).length;
    const questions = stats.questions?.length || 0;

    // Older runs predate the trace — nothing to inspect.
    if (!steps.length) return null;

    return (
        <>
            <button
                onClick={() => setOpen(true)}
                className="mt-1.5 w-full flex items-center gap-1.5 text-[10px] text-neutral-500 hover:text-[#c5f04a] transition-colors cursor-pointer"
            >
                <ScrollText className="w-3 h-3" />
                <span className="font-semibold">
                    How it thought · {steps.length} turn{steps.length === 1 ? '' : 's'}
                    {toolCalls > 0 && ` · ${toolCalls} tool call${toolCalls === 1 ? '' : 's'}`}
                    {questions > 0 && ` · asked you ${questions}`}
                </span>
            </button>

            <AnimatePresence>
                {open && <RunTraceModal run={run} onClose={() => setOpen(false)} />}
            </AnimatePresence>
        </>
    );
}
