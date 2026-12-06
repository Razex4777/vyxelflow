import { useState } from 'react';
import {
    Hash, Bot, Phone, Zap, ShieldCheck, Bell,
    Mail, MessagesSquare, UserCheck, Globe, AlertTriangle
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Toggle, Slider, Textarea } from '@/global/components/ui';
import type { CommentModerationConfig, ModerationAction } from '@/supabase/types/protocols.types';
import { RepeatOffenderSection } from './sections/RepeatOffenderSection';
import { CoordinatedDetectionSection } from './sections/CoordinatedDetectionSection';
import { MediaModerationSection } from './sections/MediaModerationSection';
import { AttachmentGuardSection } from './sections/AttachmentGuardSection';
import { ActionDropdown } from './sections/ActionDropdown';

interface Props {
    config: CommentModerationConfig;
    onUpdate: (updates: Partial<CommentModerationConfig>) => void;
}

const ACTION_OPTIONS: { value: ModerationAction; label: string; help: string; tone: string }[] = [
    { value: 'hide', label: 'Hide', help: 'Comment stays visible only to its author. Reversible.', tone: 'amber' },
    { value: 'delete', label: 'Delete', help: 'Comment is permanently removed. Irreversible.', tone: 'rose' },
    { value: 'flag_only', label: 'Flag', help: 'Just notify admin — leave the comment public.', tone: 'cyan' },
];

// ── Section wrapper ────────────────────────────────────────────────────────
function Section({
    enabled,
    icon: Icon,
    title,
    subtitle,
    accent,
    children,
}: {
    enabled: boolean;
    icon: any;
    title: string;
    subtitle: string;
    accent: 'rose' | 'violet' | 'amber' | 'cyan' | 'emerald';
    children: React.ReactNode;
}) {
    return (
        <div className={cn(
            'p-6 sm:p-8 rounded-3xl border transition-all duration-300',
            enabled ? 'bg-white/[0.03] border-white/10' : 'bg-[#1A1A1A] border-neutral-800 opacity-60 grayscale-[0.5]'
        )}>
            <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                    <div className={cn(
                        'p-3 rounded-2xl border',
                        accent === 'rose' && 'bg-rose-500/10 text-rose-500 border-rose-500/20',
                        accent === 'violet' && 'bg-violet-500/10 text-violet-500 border-violet-500/20',
                        accent === 'amber' && 'bg-amber-500/10 text-amber-500 border-amber-500/20',
                        accent === 'cyan' && 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20',
                        accent === 'emerald' && 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
                    )}>
                        <Icon className="w-6 h-6" />
                    </div>
                    <div>
                        <h4 className="text-md font-black text-white uppercase tracking-tight">{title}</h4>
                        <p className="text-xs text-neutral-500 font-medium mt-0.5">{subtitle}</p>
                    </div>
                </div>
            </div>
            {children}
        </div>
    );
}

// ── Action selector pill row ───────────────────────────────────────────────
function ActionPicker({
    value,
    onChange,
    disabled,
}: {
    value: ModerationAction;
    onChange: (v: ModerationAction) => void;
    disabled?: boolean;
}) {
    return (
        <div className="space-y-2">
            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Action when triggered</span>
            <div className="flex flex-wrap gap-2">
                {ACTION_OPTIONS.map((opt) => {
                    const selected = value === opt.value;
                    return (
                        <button
                            key={opt.value}
                            onClick={() => !disabled && onChange(opt.value)}
                            disabled={disabled}
                            className={cn(
                                'group relative px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all',
                                selected
                                    ? opt.tone === 'rose'
                                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                        : opt.tone === 'amber'
                                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                            : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'
                                    : 'bg-black/30 text-neutral-500 border-neutral-800 hover:border-neutral-700',
                                disabled && 'opacity-40 cursor-not-allowed'
                            )}
                        >
                            {opt.label}
                            <span className="kb-tooltip kb-tooltip-bottom">{opt.help}</span>
                        </button>
                    );
                })}
            </div>
            <p className="text-[10px] text-neutral-600 font-medium italic">
                {ACTION_OPTIONS.find(o => o.value === value)?.help}
            </p>
        </div>
    );
}

// ── Main settings ──────────────────────────────────────────────────────────
export const CommentModerationSettings = ({ config, onUpdate }: Props) => {
    const [keywordInput, setKeywordInput] = useState('');
    const [allowlistInput, setAllowlistInput] = useState('');
    const [domainInput, setDomainInput] = useState('');

    const enabled = config.enabled;

    // Keyword filter helpers
    const addKeyword = () => {
        const v = keywordInput.trim();
        if (!v) return;
        if (config.keyword_filter.banned_words.includes(v)) {
            setKeywordInput('');
            return;
        }
        onUpdate({
            keyword_filter: {
                ...config.keyword_filter,
                banned_words: [...config.keyword_filter.banned_words, v],
            },
        });
        setKeywordInput('');
    };
    const removeKeyword = (kw: string) => onUpdate({
        keyword_filter: {
            ...config.keyword_filter,
            banned_words: config.keyword_filter.banned_words.filter(k => k !== kw),
        },
    });

    // Allowlist helpers
    const addAllowlistUser = () => {
        const v = allowlistInput.trim();
        if (!v || config.allowlist_user_ids.includes(v)) return;
        onUpdate({ allowlist_user_ids: [...config.allowlist_user_ids, v] });
        setAllowlistInput('');
    };
    const removeAllowlistUser = (id: string) => onUpdate({
        allowlist_user_ids: config.allowlist_user_ids.filter(u => u !== id),
    });

    // Allowed domain helpers (used when block_external_links is on)
    const addAllowedDomain = () => {
        const v = domainInput.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
        if (!v || config.allowed_domains.includes(v)) return;
        onUpdate({ allowed_domains: [...config.allowed_domains, v] });
        setDomainInput('');
    };
    const removeAllowedDomain = (d: string) => onUpdate({
        allowed_domains: config.allowed_domains.filter(x => x !== d),
    });

    return (
        <div className="space-y-6 pb-12">
            {!enabled && (
                <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0" />
                    <p className="text-xs text-amber-200 font-medium">
                        The protocol is currently <span className="font-black uppercase">disabled</span>. Toggle it on at the top to start moderating comments.
                    </p>
                </div>
            )}

            {/* ── 1. Keyword Filter ── */}
            <Section
                enabled={enabled}
                icon={Hash}
                title="Keyword Filter"
                subtitle="Block any comment containing words you define"
                accent="cyan"
            >
                <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-neutral-400">Enable layer</span>
                    <Toggle
                        checked={config.keyword_filter.enabled}
                        onChange={(e) => onUpdate({ keyword_filter: { ...config.keyword_filter, enabled: e.target.checked } })}
                        disabled={!enabled}
                    />
                </div>

                <div className="space-y-4">
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={keywordInput}
                            onChange={(e) => setKeywordInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && addKeyword()}
                            disabled={!enabled || !config.keyword_filter.enabled}
                            placeholder="Add banned word (e.g. scam, fraud, اتنصب)"
                            className="flex-1 bg-black/40 border border-neutral-800 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50 transition-all disabled:opacity-50"
                        />
                        <button
                            onClick={addKeyword}
                            disabled={!enabled || !config.keyword_filter.enabled}
                            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-neutral-800 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all"
                        >
                            Add
                        </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {config.keyword_filter.banned_words.map((kw) => (
                            <span
                                key={kw}
                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-bold"
                            >
                                {kw}
                                <button
                                    onClick={() => removeKeyword(kw)}
                                    disabled={!enabled || !config.keyword_filter.enabled}
                                    className="hover:text-white transition-colors"
                                >
                                    ×
                                </button>
                            </span>
                        ))}
                        {config.keyword_filter.banned_words.length === 0 && (
                            <p className="text-[10px] text-neutral-600 italic">No banned words yet — add some above.</p>
                        )}
                    </div>

                    <ActionPicker
                        value={config.keyword_filter.action}
                        onChange={(v) => onUpdate({ keyword_filter: { ...config.keyword_filter, action: v } })}
                        disabled={!enabled || !config.keyword_filter.enabled}
                    />
                </div>
            </Section>

            {/* ── 2. AI Toxicity Filter ── */}
            <Section
                enabled={enabled}
                icon={Bot}
                title="AI Toxicity Filter"
                subtitle="AI analyzes intent and context — catches what regex can't"
                accent="violet"
            >
                <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-neutral-400">Enable layer</span>
                    <Toggle
                        checked={config.ai_filter.enabled}
                        onChange={(e) => onUpdate({ ai_filter: { ...config.ai_filter, enabled: e.target.checked } })}
                        disabled={!enabled}
                    />
                </div>

                <div className="space-y-6">
                    {/* Threshold slider */}
                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <span className="text-xs font-bold text-neutral-300">Confidence threshold</span>
                            <span className="text-xs font-black text-violet-400 font-mono">
                                {Math.round(config.ai_filter.toxicity_threshold * 100)}%
                            </span>
                        </div>
                        <Slider
                            min={0.5}
                            max={1}
                            step={0.05}
                            value={config.ai_filter.toxicity_threshold}
                            onChange={(e) => onUpdate({ ai_filter: { ...config.ai_filter, toxicity_threshold: e.target.value } })}
                            disabled={!enabled || !config.ai_filter.enabled}
                        />
                        <p className="text-[10px] text-neutral-600 font-medium italic mt-2">
                            Higher = stricter (fewer false positives, may miss subtle violations). 70% is the sweet spot.
                        </p>
                    </div>

                    {/* Categories */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {([
                            ['check_profanity', 'Profanity & slurs'],
                            ['check_hate_speech', 'Hate speech'],
                            ['check_spam_promo', 'Spam & self-promo'],
                            ['check_harassment', 'Harassment & threats'],
                            ['check_scam', 'Scams & phishing'],
                        ] as const).map(([key, label]) => (
                            <label
                                key={key}
                                className={cn(
                                    'flex items-center justify-between p-3 rounded-xl border bg-black/30 cursor-pointer transition-all',
                                    config.ai_filter[key]
                                        ? 'border-violet-500/30 bg-violet-500/5'
                                        : 'border-neutral-800 hover:border-neutral-700',
                                    (!enabled || !config.ai_filter.enabled) && 'opacity-50 cursor-not-allowed'
                                )}
                            >
                                <span className="text-xs font-medium text-white">{label}</span>
                                <Toggle
                                    checked={config.ai_filter[key]}
                                    onChange={(e) => onUpdate({ ai_filter: { ...config.ai_filter, [key]: e.target.checked } })}
                                    disabled={!enabled || !config.ai_filter.enabled}
                                />
                            </label>
                        ))}
                    </div>

                    {/* Custom rules — operator-written natural-language policy */}
                    <div className="space-y-3 p-4 rounded-2xl bg-gradient-to-br from-violet-500/[0.04] to-transparent border border-violet-500/20">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Bot className="w-4 h-4 text-violet-400" />
                                <span className="text-xs font-black text-white uppercase tracking-widest">AI Decides — Custom Rules</span>
                                <span className="text-[9px] font-bold text-violet-400 bg-violet-500/10 px-2 py-0.5 rounded-full uppercase tracking-widest">Smart</span>
                            </div>
                            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                                {(config.ai_filter.custom_rules?.length || 0)} / 1000
                            </span>
                        </div>

                        <p className="text-[11px] text-neutral-400 font-medium leading-relaxed">
                            Skip the fixed boxes — describe in your own words what to block. The AI will read every comment and judge intent against your policy.
                        </p>

                        <Textarea
                            value={config.ai_filter.custom_rules || ''}
                            onChange={(e) => onUpdate({ ai_filter: { ...config.ai_filter, custom_rules: e.target.value.slice(0, 1000) } })}
                            disabled={!enabled || !config.ai_filter.enabled}
                            rows={5}
                            placeholder={`e.g.

Block anyone trying to trick people into giving away money or personal info.
Block negative reviews about product quality on photo posts.
Block users who name a competitor brand.
Allow honest questions about price even if they sound demanding.`}
                        />

                        {/* Example chips — one-click seed templates */}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                            <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-widest mr-2 self-center">Quick start:</span>
                            {([
                                ['Anti-Scam Sweep', 'Block anyone trying to trick or scam people. Block fake giveaways and "I got hacked" requests. Block anyone asking other commenters for money or personal info.'],
                                ['No Negativity', 'Block comments that drag the brand down with no constructive value. Allow real questions and respectful complaints.'],
                                ['Competitor Shield', 'Block any comment that names a competitor brand to redirect customers.'],
                                ['Reseller Guard', 'Block resellers trying to poach our customers by offering the same product cheaper.'],
                            ] as const).map(([label, text]) => (
                                <button
                                    key={label}
                                    onClick={() => onUpdate({ ai_filter: { ...config.ai_filter, custom_rules: text } })}
                                    disabled={!enabled || !config.ai_filter.enabled}
                                    className="px-2.5 py-1 rounded-md text-[10px] font-bold text-violet-300 bg-violet-500/10 border border-violet-500/20 hover:bg-violet-500/20 hover:border-violet-500/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        {!!config.ai_filter.custom_rules?.trim() && (
                            <div className="flex items-start gap-2 p-2 rounded-lg bg-emerald-500/5 border border-emerald-500/15">
                                <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest pt-0.5">Active</span>
                                <span className="text-[10px] text-emerald-200/80 italic leading-relaxed">
                                    The AI is now weighing your custom policy on every comment. Matches will appear in protocol logs as <code className="font-mono">ai_toxicity</code> with category <code className="font-mono">custom</code>.
                                </span>
                            </div>
                        )}
                    </div>

                    <ActionPicker
                        value={config.ai_filter.action}
                        onChange={(v) => onUpdate({ ai_filter: { ...config.ai_filter, action: v } })}
                        disabled={!enabled || !config.ai_filter.enabled}
                    />
                </div>
            </Section>

            {/* ── 3. PII Protection ── */}
            <Section
                enabled={enabled}
                icon={Phone}
                title="PII Protection"
                subtitle="Stop people from leaking personal info or stealing your traffic"
                accent="amber"
            >
                <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-neutral-400">Enable layer</span>
                    <Toggle
                        checked={config.pii_protection.enabled}
                        onChange={(e) => onUpdate({ pii_protection: { ...config.pii_protection, enabled: e.target.checked } })}
                        disabled={!enabled}
                    />
                </div>

                <div className="space-y-6">
                    {/* Per-rule grid with inline action dropdown */}
                    <div className="space-y-3">
                        <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                            Rules — pick what to detect and how to act on each
                        </span>
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                            {([
                                ['block_phone', 'phone_action', 'Phone numbers', Phone, '+212 6XX XX XX XX'],
                                ['block_email', 'email_action', 'Email addresses', Mail, 'name@domain.com'],
                                ['block_external_links', 'link_action', 'External links', Globe, 'https://other-site'],
                            ] as const).map(([blockKey, actionKey, label, Icon, example]) => {
                                const isOn = config.pii_protection[blockKey];
                                const ruleAction = config.pii_protection[actionKey];
                                return (
                                    <div
                                        key={blockKey}
                                        className={cn(
                                            'p-3 rounded-xl border bg-black/30 transition-all',
                                            isOn
                                                ? 'border-amber-500/30 bg-amber-500/5'
                                                : 'border-neutral-800',
                                            (!enabled || !config.pii_protection.enabled) && 'opacity-50',
                                        )}
                                    >
                                        <label
                                            className={cn(
                                                'flex items-start gap-3 cursor-pointer',
                                                (!enabled || !config.pii_protection.enabled) && 'cursor-not-allowed',
                                            )}
                                        >
                                            <Icon
                                                className={cn(
                                                    'w-4 h-4 flex-shrink-0 mt-0.5',
                                                    isOn ? 'text-amber-400' : 'text-neutral-500',
                                                )}
                                            />
                                            <div className="flex-1 min-w-0">
                                                <div className="text-xs font-bold text-white">{label}</div>
                                                <div className="text-[10px] text-neutral-500 leading-snug mt-0.5">
                                                    e.g. <code className="text-neutral-400">{example}</code>
                                                </div>
                                            </div>
                                            <Toggle
                                                checked={isOn}
                                                onChange={(e) =>
                                                    onUpdate({
                                                        pii_protection: {
                                                            ...config.pii_protection,
                                                            [blockKey]: e.target.checked,
                                                        },
                                                    })
                                                }
                                                disabled={!enabled || !config.pii_protection.enabled}
                                            />
                                        </label>

                                        {isOn && (
                                            <div className="mt-3 pt-3 border-t border-white/[0.04]">
                                                <ActionDropdown
                                                    value={ruleAction}
                                                    onChange={(v) =>
                                                        onUpdate({
                                                            pii_protection: {
                                                                ...config.pii_protection,
                                                                [actionKey]: v,
                                                            },
                                                        })
                                                    }
                                                    allowInherit
                                                    parentDefault={config.pii_protection.action}
                                                    disabled={!enabled || !config.pii_protection.enabled}
                                                />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Allowed domains — only shows when external link blocking is on */}
                    {config.pii_protection.block_external_links && (
                        <div className="space-y-3 p-4 rounded-xl bg-black/30 border border-neutral-800">
                            <div className="flex items-center gap-2">
                                <Globe className="w-4 h-4 text-emerald-400" />
                                <span className="text-xs font-bold text-emerald-300 uppercase tracking-widest">Allowed domains</span>
                            </div>
                            <p className="text-[10px] text-neutral-500 italic">Comments linking only to these domains stay public. e.g. <code>razexdev47.com</code></p>
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={domainInput}
                                    onChange={(e) => setDomainInput(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && addAllowedDomain()}
                                    placeholder="razexdev47.com"
                                    className="flex-1 bg-black/40 border border-neutral-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/50"
                                />
                                <button
                                    onClick={addAllowedDomain}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-widest rounded-lg transition-all"
                                >
                                    Add
                                </button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {config.allowed_domains.map((d) => (
                                    <span key={d} className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold">
                                        {d}
                                        <button onClick={() => removeAllowedDomain(d)} className="hover:text-white">×</button>
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Default action — used when a rule chose "Inherit" */}
                    <div className="space-y-2">
                        <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">
                            Default action (used when a rule above is set to Inherit)
                        </span>
                        <ActionDropdown
                            value={config.pii_protection.action}
                            onChange={(v) =>
                                onUpdate({
                                    pii_protection: {
                                        ...config.pii_protection,
                                        action: (v ?? 'hide') as ModerationAction,
                                    },
                                })
                            }
                            disabled={!enabled || !config.pii_protection.enabled}
                        />
                    </div>
                </div>
            </Section>

            {/* ── 4. Spam Patterns ── */}
            <Section
                enabled={enabled}
                icon={Zap}
                title="Spam Pattern Defense"
                subtitle="Heuristics that don't need AI — catches obvious noise instantly"
                accent="rose"
            >
                <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-neutral-400">Enable layer</span>
                    <Toggle
                        checked={config.spam_patterns.enabled}
                        onChange={(e) => onUpdate({ spam_patterns: { ...config.spam_patterns, enabled: e.target.checked } })}
                        disabled={!enabled}
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {([
                        ['block_caps_lock', 'ALL CAPS rage (>85%)'],
                        ['block_emoji_flood', 'Emoji floods (5+)'],
                        ['block_repetition', 'Character spam (aaaaa)'],
                        ['block_short_gibberish', 'Short gibberish'],
                    ] as const).map(([key, label]) => (
                        <label
                            key={key}
                            className={cn(
                                'flex items-center justify-between p-3 rounded-xl border bg-black/30 cursor-pointer transition-all',
                                config.spam_patterns[key]
                                    ? 'border-rose-500/30 bg-rose-500/5'
                                    : 'border-neutral-800 hover:border-neutral-700',
                                (!enabled || !config.spam_patterns.enabled) && 'opacity-50 cursor-not-allowed'
                            )}
                        >
                            <span className="text-xs font-medium text-white">{label}</span>
                            <Toggle
                                checked={config.spam_patterns[key]}
                                onChange={(e) => onUpdate({ spam_patterns: { ...config.spam_patterns, [key]: e.target.checked } })}
                                disabled={!enabled || !config.spam_patterns.enabled}
                            />
                        </label>
                    ))}
                </div>

                <p className="text-[10px] text-neutral-600 font-medium italic mt-4">
                    Spam patterns always <span className="font-black">hide</span> — they're noisy enough that delete or flag rarely makes sense.
                </p>
            </Section>

            {/* ── 5. Allowlist ── */}
            <Section
                enabled={enabled}
                icon={UserCheck}
                title="Allowlist"
                subtitle="Skip moderation for trusted users (your team, VIP customers, partners)"
                accent="emerald"
            >
                <div className="space-y-4">
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={allowlistInput}
                            onChange={(e) => setAllowlistInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && addAllowlistUser()}
                            disabled={!enabled}
                            placeholder="Add Facebook user ID (e.g. 1234567890)"
                            className="flex-1 bg-black/40 border border-neutral-800 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/50 transition-all"
                        />
                        <button
                            onClick={addAllowlistUser}
                            disabled={!enabled}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all"
                        >
                            Add
                        </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {config.allowlist_user_ids.map((id) => (
                            <span key={id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold font-mono">
                                {id}
                                <button onClick={() => removeAllowlistUser(id)} disabled={!enabled} className="hover:text-white transition-colors">×</button>
                            </span>
                        ))}
                        {config.allowlist_user_ids.length === 0 && (
                            <p className="text-[10px] text-neutral-600 italic">Nobody allowlisted yet.</p>
                        )}
                    </div>
                </div>
            </Section>

            {/* ── 6. Notifications & Education ── */}
            <Section
                enabled={enabled}
                icon={Bell}
                title="Alerts & User Education"
                subtitle="Get notified — optionally explain why a comment was hidden"
                accent="violet"
            >
                <div className="space-y-5">
                    <label className={cn(
                        'flex items-center justify-between p-4 rounded-xl border bg-black/30 cursor-pointer',
                        config.notify_admin_on_action
                            ? 'border-violet-500/30 bg-violet-500/5'
                            : 'border-neutral-800',
                        !enabled && 'opacity-50 cursor-not-allowed'
                    )}>
                        <div>
                            <div className="text-sm font-bold text-white">Notify admin on every action</div>
                            <div className="text-[11px] text-neutral-500 mt-1">A notification appears in your inbox whenever a comment is hidden, deleted, or flagged.</div>
                        </div>
                        <Toggle
                            checked={config.notify_admin_on_action}
                            onChange={(e) => onUpdate({ notify_admin_on_action: e.target.checked })}
                            disabled={!enabled}
                        />
                    </label>

                    <label className={cn(
                        'flex items-center justify-between p-4 rounded-xl border bg-black/30 cursor-pointer',
                        config.educate_offender
                            ? 'border-violet-500/30 bg-violet-500/5'
                            : 'border-neutral-800',
                        !enabled && 'opacity-50 cursor-not-allowed'
                    )}>
                        <div>
                            <div className="text-sm font-bold text-white flex items-center gap-2">
                                <MessagesSquare className="w-4 h-4 text-violet-400" />
                                Educate offender via DM
                            </div>
                            <div className="text-[11px] text-neutral-500 mt-1">When a comment is hidden, send the user a private message explaining why. Encourages better behavior next time.</div>
                        </div>
                        <Toggle
                            checked={config.educate_offender}
                            onChange={(e) => onUpdate({ educate_offender: e.target.checked })}
                            disabled={!enabled}
                        />
                    </label>

                    {config.educate_offender && (
                        <div className="space-y-2">
                            <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Educate message template</span>
                                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{config.educate_message?.length || 0} / 500</span>
                            </div>
                            <Textarea
                                value={config.educate_message}
                                onChange={(e) => onUpdate({ educate_message: e.target.value.slice(0, 500) })}
                                disabled={!enabled}
                                rows={4}
                                placeholder="Hi! Your comment was hidden because..."
                            />
                        </div>
                    )}
                </div>
            </Section>

            {/* ── Power features (v2) ── */}
            <RepeatOffenderSection config={config} onUpdate={onUpdate} />
            <CoordinatedDetectionSection config={config} onUpdate={onUpdate} />
            <AttachmentGuardSection config={config} onUpdate={onUpdate} />
            <MediaModerationSection config={config} onUpdate={onUpdate} />
        </div>
    );
};
