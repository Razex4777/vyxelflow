/**
 * Comment Bridge — Overview Tab
 * ─────────────────────────────────────────────────────────────────────────
 * Surfaces every v2 feature: keyword + AI capture, post scoping (3 modes),
 * per-post overrides, and the public-reply / private-intro contracts.
 * All stats reflect the operator's current config.
 *
 * Razex Xelite — kept consistent with the moderation overview re-design.
 */

import { motion } from 'framer-motion';
import {
    Zap, Target, Share2, History, LayoutGrid, Filter, ShieldOff, Globe,
    Hash, MessageSquare, Settings2,
} from 'lucide-react';
import type { CommentBridgeConfig } from '@/supabase/types/protocols.types';
import { cn } from '@/utils/cn';

// ───────────────────────────────────────────────────────────────────────────
// FeatureCard
// ───────────────────────────────────────────────────────────────────────────

type Accent = 'blue' | 'emerald' | 'purple' | 'amber' | 'teal' | 'rose';

const ACCENT_GLOW: Record<Accent, string> = {
    blue: 'bg-blue-500/10', emerald: 'bg-emerald-500/10', purple: 'bg-purple-500/10',
    amber: 'bg-amber-500/10', teal: 'bg-teal-500/10', rose: 'bg-rose-500/10',
};
const ACCENT_ICON: Record<Accent, string> = {
    blue: 'bg-blue-500/10 text-blue-400', emerald: 'bg-emerald-500/10 text-emerald-400',
    purple: 'bg-purple-500/10 text-purple-400', amber: 'bg-amber-500/10 text-amber-400',
    teal: 'bg-teal-500/10 text-teal-400', rose: 'bg-rose-500/10 text-rose-400',
};

interface FeatureCardProps {
    icon: any;
    title: string;
    description: string;
    delay?: number;
    color: Accent;
    statusLabel?: string;
    statusActive?: boolean;
}

const FeatureCard = ({ icon: Icon, title, description, delay = 0, color, statusLabel, statusActive }: FeatureCardProps) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay, duration: 0.5 }}
        className="relative p-6 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] hover:border-white/[0.12] transition-all duration-300 group overflow-hidden"
    >
        <div className={cn('absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500', ACCENT_GLOW[color])} />
        <div className="flex items-start justify-between mb-5">
            <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300', ACCENT_ICON[color])}>
                <Icon className="w-6 h-6" />
            </div>
            {statusLabel && (
                <span className={cn(
                    'inline-flex items-center px-2 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wider',
                    statusActive
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-neutral-700 bg-neutral-800/50 text-neutral-400',
                )}>
                    {statusLabel}
                </span>
            )}
        </div>
        <h3 className="text-base font-black text-white tracking-tight mb-2 uppercase italic">{title}</h3>
        <p className="text-xs text-neutral-500 leading-relaxed font-medium">{description}</p>
    </motion.div>
);

// ───────────────────────────────────────────────────────────────────────────
// Main
// ───────────────────────────────────────────────────────────────────────────

interface Props {
    config: CommentBridgeConfig;
}

export const CommentBridgeOverview = ({ config }: Props) => {
    // ── Live posture from config ──
    const overrideCount = Object.keys(config.post_overrides || {}).length;
    const scopeMode = config.scope_mode;
    const scopedPostCount =
        scopeMode === 'whitelist' ? config.selected_post_ids.length :
            scopeMode === 'blacklist' ? config.excluded_post_ids.length : 0;

    const scopeLabel = scopeMode === 'all_posts' ? 'All posts'
        : scopeMode === 'whitelist' ? `${config.selected_post_ids.length} selected`
            : `${config.excluded_post_ids.length} excluded`;

    const scopeIcon = scopeMode === 'all_posts' ? Globe
        : scopeMode === 'whitelist' ? Filter
            : ShieldOff;

    // ── Feature cards covering every v2 layer ──
    const features: FeatureCardProps[] = [
        {
            icon: Hash, title: 'Keyword Capture', color: 'blue',
            description: 'Page-level trigger words detect sales intent in any new comment. Multilingual + Darija-friendly.',
            statusLabel: `${config.keywords.length} words`,
            statusActive: config.keywords.length > 0,
        },
        {
            icon: Target, title: 'Smart Keywords AI', color: 'teal',
            description: 'AI detects synonyms and intent variations of your keywords ("how much", "combien", "بكم").',
            statusLabel: config.ai_filtering ? 'On' : 'Off',
            statusActive: config.ai_filtering,
        },
        {
            icon: scopeIcon, title: 'Post Scope', color: scopeMode === 'all_posts' ? 'emerald' : 'rose',
            description:
                scopeMode === 'all_posts'
                    ? 'Bridge fires on every page post (default). Switch to whitelist or blacklist for fine-grained control.'
                    : scopeMode === 'whitelist'
                        ? 'Bridge ONLY fires on posts you tick — perfect for product-launch campaigns.'
                        : 'Bridge fires on every post EXCEPT the ones you skip. Great for "thank you" / quiet posts.',
            statusLabel: scopeLabel,
            statusActive: scopeMode !== 'all_posts',
        },
        {
            icon: Settings2, title: 'Per-Post Override', color: 'purple',
            description: 'Pick a post and override its keywords, public reply, private intro, or AI filter. Empty = inherit.',
            statusLabel: overrideCount > 0 ? `${overrideCount} active` : 'Available',
            statusActive: overrideCount > 0,
        },
        {
            icon: Zap, title: 'Public Boost Reply', color: 'amber',
            description: 'Replies publicly to the comment to boost reach + signals the customer their DM is on the way.',
            statusLabel: config.public_reply ? 'Set' : 'Empty',
            statusActive: !!config.public_reply,
        },
        {
            icon: MessageSquare, title: 'Private Intro', color: 'purple',
            description: 'First Messenger message to the commenter. Product context from your feed is auto-appended.',
            statusLabel: config.private_intro ? 'Set' : 'Empty',
            statusActive: !!config.private_intro,
        },
        {
            icon: Share2, title: 'Context Mapping', color: 'teal',
            description: 'AI identifies which product the user is asking about from the post details — no manual setup.',
            statusLabel: 'Auto',
            statusActive: true,
        },
        {
            icon: History, title: 'Audit Trail', color: 'blue',
            description: 'Every bridged comment is logged in protocol history with metadata, sender, and outcome.',
            statusLabel: 'On',
            statusActive: true,
        },
    ];

    // ── Pipeline steps ──
    const steps = [
        { number: '01', title: 'Customer Comments', description: 'A user asks about pricing or details on one of your Facebook posts.' },
        { number: '02', title: 'Scope + Capture', description: 'Bridge checks if the post is in scope, then matches keywords (with optional AI).' },
        { number: '03', title: 'Public + Private Reply', description: 'Public boost reply on the comment, then a private DM with product context — using overrides if set.' },
    ];

    return (
        <div className="space-y-12">
            {/* 8-card feature grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {features.map((f, i) => (
                    <FeatureCard key={i} {...f} delay={i * 0.05} />
                ))}
            </div>

            {/* Live posture stats */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-2 md:grid-cols-4 gap-5"
            >
                <StatCard label="Keywords" value={String(config.keywords.length)} accent="blue" />
                <StatCard
                    label={scopeMode === 'all_posts' ? 'Scope' : scopeMode === 'whitelist' ? 'Whitelisted' : 'Excluded'}
                    value={scopeMode === 'all_posts' ? 'All' : String(scopedPostCount)}
                    accent={scopeMode === 'all_posts' ? 'emerald' : 'rose'}
                />
                <StatCard label="Overrides" value={String(overrideCount)} accent="purple" />
                <StatCard label="AI Filter" value={config.ai_filtering ? 'On' : 'Off'} accent={config.ai_filtering ? 'teal' : 'white'} />
            </motion.div>

            {/* Pipeline diagram */}
            <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-gradient-to-br from-[#1A1A1A] to-black relative overflow-hidden"
            >
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-500/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />

                <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight mb-6 sm:mb-12 uppercase flex items-center gap-4 italic text-blue-500">
                    <div className="w-10 h-10 rounded-full bg-blue-500 text-black flex items-center justify-center text-lg font-black not-italic rotate-12">
                        <LayoutGrid className="w-5 h-5" />
                    </div>
                    The Bridge Logic Flow
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 md:gap-12 relative z-10">
                    {steps.map((step, i) => (
                        <div key={i} className="space-y-4">
                            <span className="text-3xl sm:text-5xl font-black text-blue-500/20 tracking-tighter italic">
                                {step.number}
                            </span>
                            <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight italic">
                                {step.title}
                            </h3>
                            <p className="text-sm text-neutral-400 leading-relaxed font-medium">
                                {step.description}
                            </p>
                        </div>
                    ))}
                </div>
            </motion.div>

            {/* Bottom split — pitch + scope detail */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-8"
            >
                <div className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-[#0D0D0D] flex flex-col justify-center">
                    <div className="rounded-full text-[10px] font-bold px-4 py-1 border border-blue-500/30 text-blue-500 uppercase tracking-widest w-fit mb-6">
                        Capture Intelligence
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight mb-6 uppercase leading-tight italic">
                        Convert Public <br /> <span className="text-blue-500">Interest into Sales</span>
                    </h2>
                    <p className="text-neutral-400 text-base sm:text-lg leading-relaxed font-medium">
                        Don't let high-intent buyers wait. The Bridge picks up "price?" / "how much?" / "بكم؟" and pivots
                        them into a private Messenger thread instantly — with the right product context attached.
                    </p>
                    {scopeMode !== 'all_posts' && (
                        <div className="mt-6 p-3 rounded-xl border border-blue-500/20 bg-blue-500/5 text-[11px] text-blue-200 leading-relaxed">
                            <span className="font-black text-blue-300 mr-1">Scope active:</span>
                            {scopeMode === 'whitelist'
                                ? `Only ${config.selected_post_ids.length} post${config.selected_post_ids.length === 1 ? '' : 's'} are bridged right now.`
                                : `${config.excluded_post_ids.length} post${config.excluded_post_ids.length === 1 ? ' is' : 's are'} excluded from bridging.`}
                            {overrideCount > 0 && ` ${overrideCount} post${overrideCount === 1 ? ' has' : 's have'} per-post override(s).`}
                        </div>
                    )}
                </div>

                <div className="p-8 rounded-[2.5rem] border border-white/5 bg-[#0D0D0D] flex flex-col gap-5">
                    <div className="flex items-center gap-3">
                        <Settings2 className="w-5 h-5 text-blue-400" />
                        <span className="text-xs font-black text-neutral-400 uppercase tracking-widest">Configuration snapshot</span>
                    </div>

                    <div className="space-y-3">
                        <ConfigRow label="Mode" value={
                            scopeMode === 'all_posts' ? 'All Posts (default)'
                                : scopeMode === 'whitelist' ? 'Whitelist (only selected)'
                                    : 'Blacklist (all except)'
                        } />
                        <ConfigRow label="Keywords" value={config.keywords.length === 0 ? '(none yet)' : config.keywords.slice(0, 5).join(', ') + (config.keywords.length > 5 ? `, +${config.keywords.length - 5} more` : '')} />
                        <ConfigRow label="AI Filter" value={config.ai_filtering ? 'Enabled (Smart Keywords)' : 'Disabled'} />
                        <ConfigRow label="Public Reply" value={config.public_reply ? `"${config.public_reply.slice(0, 40)}${config.public_reply.length > 40 ? '…' : ''}"` : '(not set)'} />
                        <ConfigRow label="Private Intro" value={config.private_intro ? `"${config.private_intro.slice(0, 40)}${config.private_intro.length > 40 ? '…' : ''}"` : '(not set)'} />
                        <ConfigRow label="Per-Post Overrides" value={overrideCount > 0 ? `${overrideCount} post${overrideCount === 1 ? '' : 's'}` : 'None'} />
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// Internal helpers
// ───────────────────────────────────────────────────────────────────────────

function StatCard({ label, value, accent }: { label: string; value: string; accent: 'blue' | 'emerald' | 'rose' | 'purple' | 'teal' | 'white' }) {
    const valueClass = {
        blue: 'text-blue-400',
        emerald: 'text-emerald-400',
        rose: 'text-rose-400',
        purple: 'text-purple-400',
        teal: 'text-teal-400',
        white: 'text-white',
    }[accent];
    return (
        <div className="p-6 rounded-[1.5rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] flex flex-col items-center text-center">
            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-[0.2em] mb-2">{label}</span>
            <span className={cn('text-3xl sm:text-4xl font-black font-orbitron', valueClass)}>{value}</span>
        </div>
    );
}

function ConfigRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-start justify-between gap-4 text-xs">
            <span className="text-neutral-500 font-medium uppercase tracking-wider text-[10px] flex-shrink-0">{label}</span>
            <span className="text-neutral-200 font-medium text-right break-words">{value}</span>
        </div>
    );
}
