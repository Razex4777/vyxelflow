/**
 * SourcesPanel — owner control over what Auto Learn is allowed to read.
 *
 * Rendered inside the AutoLearnDrawer ("Learning sources" view): native
 * source toggles, safety policies, and the configured external sources
 * (websites, documents) with live status, health, fact
 * counts, and add/remove actions. Realtime keeps statuses truthful while
 * the worker ingests.
 */
import { useEffect, useState, useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
    Globe, FileText, Plug, Plus, Trash2, Loader2, MessageSquare, ShieldCheck,
    Megaphone, Bot, Info, Image as ImageIcon, Film, HeartPulse, AlertCircle,
    CheckCircle2, CircleSlash, RefreshCw, BadgeCheck,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useToast } from '@/global/contexts/ToastContext';
import { supabase } from '@/supabase/core/client';
import {
    learningSourcesService, DEFAULT_AUTO_LEARN_TOGGLES, DEFAULT_AUTO_LEARN_POLICIES,
    type LearningSource, type AutoLearnSettings, type AutoLearnToggles, type AutoLearnPolicies,
} from '@/supabase/auto_learn';
import { ACCENT } from '../shared';
import { AddSourceModal } from './AddSourceModal';

const TOGGLE_ROWS: { key: keyof AutoLearnToggles; label: string; icon: typeof Globe; hint: string }[] = [
    { key: 'conversations', label: 'Customer conversations', icon: MessageSquare, hint: 'Messenger DM threads' },
    { key: 'owner_answers', label: 'Your Owner Inbox answers', icon: ShieldCheck, hint: 'Your literal words — highest trust' },
    { key: 'urgence_resolutions', label: 'Urgence resolutions', icon: ShieldCheck, hint: 'Your replies to escalated cases' },
    { key: 'posts', label: 'Page posts & comments', icon: Megaphone, hint: 'Recent posts with top comments' },
    { key: 'comment_bridge', label: 'Comment Bridge replies', icon: Bot, hint: 'AI answers to public comments' },
    { key: 'page_info', label: 'Page information', icon: Info, hint: 'About, hours, contact details' },
    { key: 'sentiment', label: 'Sentiment signals', icon: HeartPulse, hint: 'Happy/frustrated thread tagging' },
    { key: 'media_images', label: 'Post images', icon: ImageIcon, hint: 'Menus, price lists, posters' },
    { key: 'media_videos', label: 'Videos & reels', icon: Film, hint: 'Spoken facts and demos' },
];

const POLICY_ROWS: { key: keyof Pick<AutoLearnPolicies, 'always_review_customer' | 'never_autopublish_prices' | 'review_website_changes'>; label: string; hint: string }[] = [
    { key: 'always_review_customer', label: 'Always review customer facts', hint: 'Customer conversations never auto-publish' },
    { key: 'never_autopublish_prices', label: 'Never auto-publish prices', hint: 'Amounts always wait for your approval' },
    { key: 'review_website_changes', label: 'Review website changes', hint: 'Website facts always wait for review' },
];

const KIND_ICONS: Record<LearningSource['kind'], typeof Globe> = { website: Globe, file: FileText, connected: Plug };

const STATUS_META: Record<string, { label: string; cls: string; icon: typeof CheckCircle2 }> = {
    pending: { label: 'Waiting for next pass', cls: 'text-neutral-400', icon: RefreshCw },
    processing: { label: 'Processing…', cls: 'text-[#c5f04a]', icon: Loader2 },
    ok: { label: 'Healthy', cls: 'text-[#c5f04a]', icon: CheckCircle2 },
    no_changes: { label: 'No changes detected', cls: 'text-neutral-400', icon: CheckCircle2 },
    error: { label: 'Failed — will retry next pass', cls: 'text-[#f0564a]', icon: AlertCircle },
    unavailable: { label: 'Unavailable — reconnect or remove', cls: 'text-amber-300', icon: CircleSlash },
};

function timeAgo(iso: string | null): string {
    if (!iso) return 'never';
    const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
}

function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange: () => void; disabled?: boolean; label: string }) {
    return (
        <button
            role="switch"
            aria-checked={on}
            aria-label={label}
            onClick={onChange}
            disabled={disabled}
            className={cn('relative w-9 h-5 rounded-full transition-colors duration-300 shrink-0 cursor-pointer', on ? '' : 'bg-white/[0.1]', disabled && 'opacity-50 cursor-wait')}
            style={on ? { backgroundColor: ACCENT } : undefined}
        >
            <span className={cn('absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-300 ease-out', on && 'translate-x-4')} />
        </button>
    );
}

export function SourcesPanel({
    pageId,
    settings,
    saving,
    onConfigure,
}: {
    pageId: string;
    settings: AutoLearnSettings;
    saving: boolean;
    onConfigure: (patch: { sources?: Partial<AutoLearnToggles>; policies?: Partial<AutoLearnPolicies> }) => Promise<void> | void;
}) {
    const { success, error: toastError } = useToast();
    const [sources, setSources] = useState<LearningSource[] | null>(null);
    const [showAdd, setShowAdd] = useState(false);
    const [removing, setRemoving] = useState<string | null>(null);

    const toggles: AutoLearnToggles = { ...DEFAULT_AUTO_LEARN_TOGGLES, ...(settings.sources || {}) };
    const policies: AutoLearnPolicies = { ...DEFAULT_AUTO_LEARN_POLICIES, ...(settings.policies || {}) };

    const refresh = useCallback(async () => {
        try {
            setSources(await learningSourcesService.list(pageId));
        } catch { /* keep last known list */ }
    }, [pageId]);

    useEffect(() => { refresh(); }, [refresh]);

    // Live source status while the worker ingests.
    useEffect(() => {
        const channel = supabase!
            .channel(`learn-sources-${pageId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'auto_learn_sources', filter: `page_id=eq.${pageId}` }, refresh)
            .subscribe();
        return () => { supabase!.removeChannel(channel); };
    }, [pageId, refresh]);

    const flipToggle = (key: keyof AutoLearnToggles) => {
        onConfigure({ sources: { ...(settings.sources || {}), [key]: !toggles[key] } });
    };
    const flipPolicy = (key: keyof AutoLearnPolicies) => {
        onConfigure({ policies: { ...(settings.policies || {}), [key]: !policies[key] } });
    };

    const toggleSource = async (source: LearningSource) => {
        try {
            await learningSourcesService.update(source.id, { enabled: !source.enabled });
            setSources(prev => prev ? prev.map(s => s.id === source.id ? { ...s, enabled: !source.enabled } : s) : prev);
        } catch { toastError('Could not update the source'); }
    };

    const removeSource = async (source: LearningSource) => {
        if (removing) return;
        setRemoving(source.id);
        try {
            await learningSourcesService.remove(source);
            setSources(prev => prev ? prev.filter(s => s.id !== source.id) : prev);
            success('Source removed — knowledge already learned stays, its receipts are kept');
        } catch {
            toastError('Could not remove the source');
        } finally {
            setRemoving(null);
        }
    };

    return (
        <div className="space-y-5">
            {/* Native toggles */}
            <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-2">What Auto Learn can read</p>
                <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] divide-y divide-white/[0.04]">
                    {TOGGLE_ROWS.map(row => (
                        <div key={row.key} className="flex items-center gap-2.5 px-3.5 py-2.5">
                            <row.icon className="w-3.5 h-3.5 shrink-0" style={{ color: toggles[row.key] ? ACCENT : '#737373' }} />
                            <div className="min-w-0 flex-1">
                                <p className="text-[11.5px] font-semibold text-neutral-200">{row.label}</p>
                                <p className="text-[9.5px] text-neutral-600">{row.hint}</p>
                            </div>
                            <Toggle on={toggles[row.key]} onChange={() => flipToggle(row.key)} disabled={saving} label={row.label} />
                        </div>
                    ))}
                </div>
            </div>

            {/* Safety policies */}
            <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-2">Safety policies</p>
                <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] divide-y divide-white/[0.04]">
                    {POLICY_ROWS.map(row => (
                        <div key={row.key} className="flex items-center gap-2.5 px-3.5 py-2.5">
                            <BadgeCheck className="w-3.5 h-3.5 shrink-0" style={{ color: policies[row.key] ? ACCENT : '#737373' }} />
                            <div className="min-w-0 flex-1">
                                <p className="text-[11.5px] font-semibold text-neutral-200">{row.label}</p>
                                <p className="text-[9.5px] text-neutral-600">{row.hint}</p>
                            </div>
                            <Toggle on={policies[row.key] as boolean} onChange={() => flipPolicy(row.key)} disabled={saving} label={row.label} />
                        </div>
                    ))}
                </div>
            </div>

            {/* Configured sources */}
            <div>
                <div className="flex items-center justify-between mb-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Websites · documents</p>
                    <button
                        onClick={() => setShowAdd(true)}
                        className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2.5 py-1.5 rounded-lg text-[#0a0b0d] transition-transform hover:scale-[1.03] cursor-pointer"
                        style={{ backgroundColor: ACCENT }}
                    >
                        <Plus className="w-3 h-3" /> Add source
                    </button>
                </div>

                {sources === null ? (
                    <div className="grid place-items-center py-6 text-neutral-500"><Loader2 className="w-5 h-5 animate-spin" /></div>
                ) : sources.length === 0 ? (
                    <p className="text-[11px] text-neutral-600 rounded-xl border border-dashed border-white/[0.07] p-4 text-center leading-relaxed">
                        Teach the brain from beyond the page — add your website or upload a menu, price sheet, or policy document.
                    </p>
                ) : (
                    <div className="space-y-1.5">
                        {sources.map(source => {
                            const Icon = KIND_ICONS[source.kind];
                            const meta = STATUS_META[source.status] || STATUS_META.pending;
                            const StatusIcon = meta.icon;
                            return (
                                <div key={source.id} className={cn(
                                    'rounded-xl border px-3 py-2.5 space-y-1.5',
                                    source.enabled ? 'bg-white/[0.02] border-white/[0.05]' : 'bg-white/[0.01] border-white/[0.03] opacity-60',
                                )}>
                                    <div className="flex items-center gap-2">
                                        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: ACCENT }} />
                                        <p className="text-[11.5px] font-semibold text-neutral-200 truncate flex-1" title={source.name}>{source.name}</p>
                                        {source.trust === 'official' && (
                                            <span className="text-[8px] font-black uppercase tracking-wider px-1 py-0.5 rounded bg-sky-400/10 text-sky-300 shrink-0">Official</span>
                                        )}
                                        <Toggle on={source.enabled} onChange={() => toggleSource(source)} label={`Enable ${source.name}`} />
                                        <button
                                            onClick={() => removeSource(source)}
                                            disabled={removing === source.id}
                                            aria-label={`Remove ${source.name}`}
                                            className="p-1 rounded-md hover:bg-white/[0.06] text-neutral-500 hover:text-[#f0564a] transition-colors cursor-pointer"
                                        >
                                            {removing === source.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-2.5 flex-wrap text-[9.5px] text-neutral-600 pl-5">
                                        <span className={cn('inline-flex items-center gap-1 font-semibold', meta.cls)}>
                                            <StatusIcon className={cn('w-2.5 h-2.5', source.status === 'processing' && 'animate-spin')} /> {meta.label}
                                        </span>
                                        <span>checked {timeAgo(source.last_checked_at)}</span>
                                        {source.facts_count > 0 && <span className="text-neutral-400">{source.facts_count} fact{source.facts_count === 1 ? '' : 's'} learned</span>}
                                    </div>
                                    {source.status === 'error' && source.last_error && (
                                        <p className="text-[9.5px] text-[#f0564a]/80 leading-snug pl-5">{source.last_error}</p>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
                <p className="text-[9.5px] text-neutral-600 mt-2 leading-relaxed">
                    New sources start in Review First — facts they produce wait for your approval. Sources are read on every learning pass; unchanged content is skipped.
                </p>
            </div>

            <AnimatePresence>
                {showAdd && (
                    <AddSourceModal
                        pageId={pageId}
                        onClose={() => setShowAdd(false)}
                        onAdded={(created) => {
                            setSources(prev => prev ? [...prev, created] : [created]);
                            setShowAdd(false);
                            success('Source added — it will be read on the next learning pass');
                        }}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
