/**
 * AutoLearnDrawer — the Pro-only self-improving brain control center.
 *
 * A right-side drawer: master switch, Review/Autopilot mode cards, a live
 * "Run now" (streams progress via realtime on auto_learn_runs), the run
 * history timeline, and the review-queue shortcut. Free/Lite plans see a
 * locked hero with an upgrade CTA — the real gate lives server-side.
 */
import { useEffect, useState, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
    X, Zap, Lock, Loader2, Play, ShieldCheck, Rocket, CheckCircle2,
    AlertCircle, Clock, BadgeCheck, Bot, CalendarClock, Layers, ArrowLeft, ChevronRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/utils/cn';
import { useToast } from '@/global/contexts/ToastContext';
import { supabase } from '@/supabase/core/client';
import {
    autoLearnService, type AutoLearnSettings, type AutoLearnRun, type AutoLearnMode,
    type AutoLearnToggles, type AutoLearnPolicies,
} from '@/supabase/auto_learn';
import { ModalPortal } from './ModalPortal';
import { ACCENT } from './shared';
import { SourcesPanel } from './auto-learn/SourcesPanel';
import { RunTrace } from './RunTrace';

/** Desktop breakpoint (matches Tailwind `lg`). */
const LG_BREAKPOINT = 1024;
/** Navbar + gap values from layout/constants.ts */
const NAVBAR_H = 56;
const GAP = 12;

const PRO_PLANS = new Set(['Pro', 'Pro Annual', 'Business', 'Business Annual']);

function timeAgo(iso: string | null): string {
    if (!iso) return 'never';
    const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
}

export function AutoLearnDrawer({
    pageId,
    planName,
    reviewCount,
    onClose,
    onShowReviewQueue,
}: {
    pageId: string;
    planName: string;
    /** Cards currently waiting in the review lane (parent owns the entries). */
    reviewCount: number;
    onClose: () => void;
    /** Jump to the main list filtered to the review lane. */
    onShowReviewQueue: () => void;
}) {
    const navigate = useNavigate();
    const { success, error: toastError } = useToast();
    const isPro = PRO_PLANS.has(planName);

    /* ── Responsive: desktop vs mobile ── */
    const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.innerWidth >= LG_BREAKPOINT);
    useEffect(() => {
        const mql = window.matchMedia(`(min-width: ${LG_BREAKPOINT}px)`);
        const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
        setIsDesktop(mql.matches);
        mql.addEventListener('change', handler);
        return () => mql.removeEventListener('change', handler);
    }, []);

    const [settings, setSettings] = useState<AutoLearnSettings | null>(null);
    const [runs, setRuns] = useState<AutoLearnRun[]>([]);
    const [saving, setSaving] = useState(false);
    const [kicking, setKicking] = useState(false);
    /** Progressive disclosure: main controls vs the Learning Sources view. */
    const [view, setView] = useState<'main' | 'sources'>('main');
    /** Prevents realtime refresh from clobbering an in-flight optimistic update */
    const savingRef = useRef(false);

    const isLearning = runs.some(r => r.status === 'running');

    const refresh = useCallback(async () => {
        // Skip if a local save is in-flight — the optimistic state is already correct
        if (savingRef.current) return;
        try {
            const [s, r] = await Promise.all([
                autoLearnService.getSettings(pageId),
                autoLearnService.getRuns(pageId),
            ]);
            if (savingRef.current) return; // double-check after await
            setSettings(s);
            setRuns(r);
        } catch { /* drawer stays on last known state */ }
    }, [pageId]);

    useEffect(() => { refresh(); }, [refresh]);

    // Live: run rows stream in while the engine learns.
    useEffect(() => {
        if (!isPro) return;
        const channel = supabase!
            .channel(`auto-learn-${pageId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'auto_learn_runs', filter: `page_id=eq.${pageId}` }, refresh)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'auto_learn_settings', filter: `page_id=eq.${pageId}` }, refresh)
            .subscribe();
        return () => { supabase!.removeChannel(channel); };
    }, [pageId, isPro, refresh]);

    const configure = async (patch: {
        enabled?: boolean;
        mode?: AutoLearnMode;
        sources?: Partial<AutoLearnToggles>;
        policies?: Partial<AutoLearnPolicies>;
    }) => {
        if (!settings || savingRef.current) return;
        savingRef.current = true;
        setSaving(true);
        const prev = settings;
        setSettings({ ...settings, ...patch });
        try {
            await autoLearnService.configure(pageId, patch);
        } catch {
            setSettings(prev);
            toastError('Could not update Auto Learn settings');
        } finally {
            savingRef.current = false;
            setSaving(false);
            // Pull the canonical state now that the save is done
            refresh();
        }
    };

    const runNow = async () => {
        if (kicking || isLearning) return;
        setKicking(true);
        const res = await autoLearnService.runNow(pageId);
        setKicking(false);
        if (res.started) {
            success('Auto Learn is running — new knowledge will land live');
            refresh();
        } else {
            toastError(res.error || 'Could not start Auto Learn');
        }
    };

    return (
        <ModalPortal>
            {/* Scrim — click to close, NO blur so the brain stays visible while it learns */}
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
                    isDesktop
                        ? 'rounded-2xl border border-white/[0.05]'
                        : 'inset-0 rounded-none',
                )}
                style={isDesktop ? {
                    top: NAVBAR_H + GAP,
                    bottom: GAP,
                    right: GAP,
                    width: 360,
                    maxWidth: 'calc(100vw - 24px)',
                } : undefined}
            >
                {/* ── Header ─────────────────────────────────────────── */}
                <div className="relative overflow-hidden shrink-0 border-b border-white/[0.06]">
                    {/* Ambient glow */}
                    <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full opacity-20 blur-3xl pointer-events-none" style={{ backgroundColor: ACCENT }} />
                    <div className="relative flex items-start justify-between p-5">
                        <div className="flex items-center gap-3">
                            <div className={cn('relative p-2.5 rounded-2xl', isLearning ? 'bg-[#c5f04a]/20' : 'bg-[#c5f04a]/10')}>
                                <Zap className="w-5 h-5" style={{ color: ACCENT }} />
                                {isLearning && (
                                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full animate-ping" style={{ backgroundColor: ACCENT }} />
                                )}
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-base font-bold text-neutral-100">Auto Learn</h2>
                                    <span className="text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-gradient-to-r from-[#c5f04a] to-[#8de84a] text-[#0a0b0d]">
                                        Pro
                                    </span>
                                </div>
                                <p className="text-[11px] text-neutral-500 mt-0.5">
                                    {isLearning ? 'Learning right now…' : 'Your brain, improving itself while you sleep'}
                                </p>
                            </div>
                        </div>
                        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors cursor-pointer">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* ── Body ───────────────────────────────────────────── */}
                {!isPro ? (
                    /* Locked state for Starter / Lite */
                    <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
                        <div className="relative">
                            <div className="p-5 rounded-3xl bg-[#c5f04a]/[0.06] border border-[#c5f04a]/15">
                                <Bot className="w-10 h-10" style={{ color: ACCENT }} />
                            </div>
                            <div className="absolute -bottom-1.5 -right-1.5 p-1.5 rounded-xl bg-[#131419] border border-white/[0.08]">
                                <Lock className="w-3.5 h-3.5 text-neutral-400" />
                            </div>
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-neutral-100">The AI that teaches itself</h3>
                            <p className="text-[11.5px] text-neutral-500 mt-2 max-w-xs leading-relaxed">
                                Auto Learn reads every new conversation and every answer you give, extracts the facts
                                with proof, and grows the brain on its own — flagging outdated cards before they cost you a sale.
                            </p>
                        </div>
                        <ul className="space-y-2 text-left">
                            {['Learns from real conversations daily', 'Auto-saves only evidence-backed facts', 'Flags outdated answers automatically'].map(f => (
                                <li key={f} className="flex items-center gap-2 text-[11px] text-neutral-400">
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: ACCENT }} /> {f}
                                </li>
                            ))}
                        </ul>
                        <button
                            onClick={() => navigate('/dashboard/settings?tab=billing')}
                            className="mt-2 inline-flex items-center gap-2 text-[12px] font-bold px-5 py-2.5 rounded-xl text-[#0a0b0d] transition-transform hover:scale-[1.03]"
                            style={{ backgroundColor: ACCENT }}
                        >
                            <Rocket className="w-4 h-4" /> Upgrade to Pro
                        </button>
                        <p className="text-[10px] text-neutral-600">You're on {planName}</p>
                    </div>
                ) : !settings ? (
                    <div className="flex-1 grid place-items-center text-neutral-500">
                        <Loader2 className="w-6 h-6 animate-spin" />
                    </div>
                ) : view === 'sources' ? (
                    <div className="flex-1 overflow-y-auto p-5 space-y-4">
                        <button
                            onClick={() => setView('main')}
                            className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-neutral-400 hover:text-white transition-colors cursor-pointer"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> Back to Auto Learn
                        </button>
                        <SourcesPanel
                            pageId={pageId}
                            settings={settings}
                            saving={saving}
                            onConfigure={configure}
                        />
                    </div>
                ) : (
                    <div className="flex-1 overflow-y-auto p-5 space-y-5">
                        {/* Master switch */}
                        <button
                            onClick={() => configure({ enabled: !settings.enabled })}
                            disabled={saving}
                            className={cn(
                                'w-full flex items-center justify-between rounded-2xl border p-4 transition-all cursor-pointer select-none',
                                settings.enabled
                                    ? 'border-[#c5f04a]/25 bg-[#c5f04a]/[0.06]'
                                    : 'border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04]',
                                saving && 'opacity-50 cursor-wait',
                            )}
                        >
                            <div className="text-left">
                                <p className="text-[13px] font-bold text-neutral-100">
                                    {settings.enabled ? 'Auto Learn is ON' : 'Auto Learn is off'}
                                </p>
                                <p className="text-[10.5px] text-neutral-500 mt-0.5 flex items-center gap-1">
                                    <CalendarClock className="w-3 h-3" />
                                    {settings.enabled ? `Runs daily · last pass ${timeAgo(settings.last_run_at)}` : 'Flip it on and forget it'}
                                </p>
                            </div>
                            {/* Track + thumb */}
                            <span className={cn('relative w-11 h-6 rounded-full transition-colors duration-300 shrink-0', settings.enabled ? '' : 'bg-white/[0.1]')}
                                  style={settings.enabled ? { backgroundColor: ACCENT } : undefined}>
                                <span className={cn(
                                    'absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-transform duration-300 ease-out',
                                    settings.enabled && 'translate-x-5',
                                )} />
                            </span>
                        </button>

                        {/* Mode cards */}
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-2">How bold should it be?</p>
                            <div className="grid grid-cols-2 gap-2">
                                {([
                                    { id: 'review' as const, icon: ShieldCheck, title: 'Review first', desc: 'Everything waits for your approval' },
                                    { id: 'autopilot' as const, icon: Rocket, title: 'Autopilot', desc: 'Proven facts go live instantly' },
                                ]).map(m => (
                                    <button
                                        key={m.id}
                                        onClick={() => configure({ mode: m.id })}
                                        disabled={saving}
                                        className={cn(
                                            'rounded-2xl border p-3.5 text-left transition-all cursor-pointer select-none',
                                            settings.mode === m.id
                                                ? 'border-[#c5f04a]/30 bg-[#c5f04a]/[0.07]'
                                                : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]',
                                            saving && 'opacity-50 cursor-wait',
                                        )}
                                    >
                                        <m.icon className="w-4 h-4 mb-2" style={{ color: settings.mode === m.id ? ACCENT : '#737373' }} />
                                        <p className="text-[12px] font-bold text-neutral-100">{m.title}</p>
                                        <p className="text-[10px] text-neutral-500 mt-0.5 leading-snug">{m.desc}</p>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Learning sources — what Auto Learn is allowed to read */}
                        <button
                            onClick={() => setView('sources')}
                            className="w-full flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 hover:bg-white/[0.04] transition-colors cursor-pointer"
                        >
                            <span className="flex items-center gap-3 text-left">
                                <Layers className="w-4 h-4 shrink-0" style={{ color: ACCENT }} />
                                <span>
                                    <span className="block text-[12.5px] font-bold text-neutral-100">Learning sources</span>
                                    <span className="block text-[10.5px] text-neutral-500 mt-0.5">Choose what it reads — chats, posts, media, websites, documents, tools</span>
                                </span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                        </button>

                        {/* Run now */}
                        <button
                            onClick={runNow}
                            disabled={kicking || isLearning}
                            className="w-full inline-flex items-center justify-center gap-2 text-[12.5px] font-bold px-4 py-3 rounded-2xl text-[#0a0b0d] transition-all cursor-pointer disabled:cursor-wait disabled:opacity-50 disabled:hover:scale-100 hover:scale-[1.01]"
                            style={{ backgroundColor: ACCENT }}
                        >
                            {kicking || isLearning
                                ? <><Loader2 className="w-4 h-4 animate-spin" /> {isLearning ? 'Learning… watch the cards land live' : 'Starting…'}</>
                                : <><Play className="w-4 h-4" /> Learn now</>}
                        </button>

                        {/* Review queue shortcut */}
                        {reviewCount > 0 && (
                            <button
                                onClick={onShowReviewQueue}
                                className="w-full flex items-center justify-between rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-3.5 hover:bg-amber-400/[0.1] transition-colors cursor-pointer"
                            >
                                <span className="flex items-center gap-2 text-[12px] font-semibold text-amber-200">
                                    <BadgeCheck className="w-4 h-4" />
                                    {reviewCount} card{reviewCount === 1 ? '' : 's'} waiting for your review
                                </span>
                                <span className="text-[10px] font-bold text-amber-300/80">Open queue →</span>
                            </button>
                        )}

                        {/* Run history */}
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-2">Recent passes</p>
                            {runs.length === 0 ? (
                                <p className="text-[11px] text-neutral-600 rounded-xl border border-dashed border-white/[0.07] p-4 text-center">
                                    No runs yet — hit “Learn now” for the first pass.
                                </p>
                            ) : (
                                <div className="space-y-1.5">
                                    {runs.map(r => (
                                        <div key={r.id} className="rounded-xl bg-white/[0.02] border border-white/[0.05] px-3 py-2.5">
                                            <div className="flex items-center gap-2.5">
                                                {r.status === 'running'
                                                    ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" style={{ color: ACCENT }} />
                                                    : r.status === 'failed'
                                                        ? <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#f0564a]" />
                                                        : <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: ACCENT }} />}
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-[11px] font-semibold text-neutral-200 truncate">
                                                        {r.status === 'running' ? 'Learning…'
                                                            : r.status === 'failed' ? 'Failed'
                                                            : `+${r.entries_added} live · ${r.entries_review} to review${r.entries_flagged ? ` · ${r.entries_flagged} flagged` : ''}`}
                                                    </p>
                                                    <p className="text-[9.5px] text-neutral-600 flex items-center gap-1">
                                                        <Clock className="w-2.5 h-2.5" /> {timeAgo(r.started_at)} · {r.trigger}
                                                    </p>
                                                </div>
                                            </div>
                                            {r.status === 'failed' && r.error && (
                                                <p className="mt-1.5 text-[10.5px] text-[#f0564a]/90 leading-relaxed">{r.error}</p>
                                            )}
                                            {/* The glass box: what it read, how it reasoned, what it called. */}
                                            {r.status === 'completed' && <RunTrace run={r} />}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </motion.aside>
        </ModalPortal>
    );
}
