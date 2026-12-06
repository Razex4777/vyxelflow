/**
 * Comment Moderation — Overview Tab
 * ─────────────────────────────────────────────────────────────────────────
 * Surfaces every v2 layer at a glance: text filters, AI text + visual
 * classifiers, hard attachment guard, repeat-offender ladder, coordinated
 * spam detection, and educate-DM. Live stats reflect the operator's
 * current config so they always see their actual posture.
 *
 * Razex Xelite — kept under 500 lines. Visual layers re-use the same
 * FeatureCard motif as v1 so the page feels consistent.
 */

import { motion } from 'framer-motion';
import {
    ShieldCheck, Bot, Phone, Zap, Gavel, Users, ScanEye, Image as ImageIcon,
    Eye, Sparkles, MessagesSquare, Hash,
} from 'lucide-react';
import type { CommentModerationConfig } from '@/supabase/types/protocols.types';
import { cn } from '@/utils/cn';

// ───────────────────────────────────────────────────────────────────────────
// FeatureCard — re-usable card for the top grid
// ───────────────────────────────────────────────────────────────────────────

type Accent = 'rose' | 'amber' | 'cyan' | 'violet' | 'orange' | 'sky' | 'fuchsia' | 'emerald';

const ACCENT_GLOW: Record<Accent, string> = {
    rose: 'bg-rose-500/10', amber: 'bg-amber-500/10', cyan: 'bg-cyan-500/10',
    violet: 'bg-violet-500/10', orange: 'bg-orange-500/10', sky: 'bg-sky-500/10',
    fuchsia: 'bg-fuchsia-500/10', emerald: 'bg-emerald-500/10',
};
const ACCENT_ICON: Record<Accent, string> = {
    rose: 'bg-rose-500/10 text-rose-400', amber: 'bg-amber-500/10 text-amber-400',
    cyan: 'bg-cyan-500/10 text-cyan-400', violet: 'bg-violet-500/10 text-violet-400',
    orange: 'bg-orange-500/10 text-orange-400', sky: 'bg-sky-500/10 text-sky-400',
    fuchsia: 'bg-fuchsia-500/10 text-fuchsia-400', emerald: 'bg-emerald-500/10 text-emerald-400',
};

interface FeatureCardProps {
    icon: any;
    title: string;
    description: string;
    delay?: number;
    color: Accent;
    /** Live state badge (e.g. "ON" / "Off" / "3 strikes"). */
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
    config: CommentModerationConfig;
}

export const CommentModerationOverview = ({ config }: Props) => {
    // ── Live posture flags from config ──
    const layerStates = {
        keyword: config.keyword_filter.enabled,
        ai: config.ai_filter.enabled,
        pii: config.pii_protection.enabled,
        spam: config.spam_patterns.enabled,
        attachmentGuard: config.attachment_guard.enabled,
        media: config.media_moderation.enabled,
        repeat: config.repeat_offender.enabled,
        coordinated: config.coordinated_detection.enabled,
    };
    const enabledLayerCount = Object.values(layerStates).filter(Boolean).length;
    const hasCustomRules = !!config.ai_filter.custom_rules?.trim();

    // ── 8 feature cards covering every v2 layer ──
    const features: FeatureCardProps[] = [
        {
            icon: Hash, title: 'Keyword Shield', color: 'rose',
            description: 'Block any comment containing words you define. Multilingual (Darija, Arabic, French, English).',
            statusLabel: layerStates.keyword ? `${config.keyword_filter.banned_words.length} words` : 'Off',
            statusActive: layerStates.keyword,
        },
        {
            icon: Bot, title: 'AI Toxicity Filter', color: 'violet',
            description: 'AI classifies hate, scam, spam-promo, profanity, harassment + your own custom rules.',
            statusLabel: layerStates.ai ? (hasCustomRules ? 'AI + Rules' : 'AI on') : 'Off',
            statusActive: layerStates.ai,
        },
        {
            icon: Phone, title: 'PII Protection', color: 'amber',
            description: 'Phone, email, and external links each get their own action: hide, delete, or flag.',
            statusLabel: layerStates.pii ? 'Active' : 'Off',
            statusActive: layerStates.pii,
        },
        {
            icon: Zap, title: 'Spam Patterns', color: 'cyan',
            description: 'Auto-blocks emoji floods, character repetition, gibberish, and ALL CAPS rage.',
            statusLabel: layerStates.spam ? 'Watching' : 'Off',
            statusActive: layerStates.spam,
        },
        {
            icon: ImageIcon, title: 'Attachment Guard', color: 'sky',
            description: 'Hard rule. Block images, videos, stickers, or GIFs outright — no AI cost, instant action.',
            statusLabel: layerStates.attachmentGuard ? 'On' : 'Off',
            statusActive: layerStates.attachmentGuard,
        },
        {
            icon: ScanEye, title: 'Visual Moderation', color: 'fuchsia',
            description: 'AI multimodal vision scans images for NSFW, weapons, scam screenshots, QR codes, hate imagery, and competitor logos.',
            statusLabel: layerStates.media ? 'Vision on' : 'Off',
            statusActive: layerStates.media,
        },
        {
            icon: Gavel, title: 'Repeat Offender Ladder', color: 'orange',
            description: `Strikes per user inside a rolling window. Auto-escalates: hide → delete → ban from page.`,
            statusLabel: layerStates.repeat
                ? `${config.repeat_offender.ban_threshold ?? '∞'} → ban`
                : 'Off',
            statusActive: layerStates.repeat,
        },
        {
            icon: Users, title: 'Bot-Net Killer', color: 'emerald',
            description: `Detects coordinated attacks — N distinct accounts posting near-identical comments within a window. Mass-deletes + optional mass-ban.`,
            statusLabel: layerStates.coordinated
                ? `${config.coordinated_detection.distinct_user_threshold} in ${config.coordinated_detection.window_seconds}s`
                : 'Off',
            statusActive: layerStates.coordinated,
        },
    ];

    // ── Pipeline steps for the "how it works" diagram ──
    const steps = [
        { number: '01', title: 'Comment Lands', description: 'Webhook delivers the new comment from Facebook or Instagram in real time.' },
        { number: '02', title: 'Layered Scan', description: 'Allowlist → keyword → PII → spam → AI text → attachment → AI vision → cluster check. First hit wins.' },
        { number: '03', title: 'Action + Strike', description: 'Hide / delete / flag the comment, fire the educate-DM, increment the strike, ban if the ladder triggered.' },
    ];

    return (
        <div className="space-y-12">
            {/* Feature grid — 8 cards covering every v2 layer */}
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
                <StatCard
                    label="Layers Active"
                    value={`${enabledLayerCount}/8`}
                    accent="rose"
                />
                <StatCard
                    label="Banned Words"
                    value={String(config.keyword_filter.banned_words.length)}
                    accent="white"
                />
                <StatCard
                    label="AI Threshold"
                    value={`${(config.ai_filter.toxicity_threshold * 100).toFixed(0)}%`}
                    accent="violet"
                />
                <StatCard
                    label="Allowlisted Users"
                    value={String(config.allowlist_user_ids.length)}
                    accent="emerald"
                />
            </motion.div>

            {/* Pipeline diagram */}
            <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-gradient-to-br from-[#1A1A1A] to-black relative overflow-hidden"
            >
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-rose-500/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />

                <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight mb-6 sm:mb-12 uppercase flex items-center gap-4 italic text-rose-400">
                    <div className="w-10 h-10 rounded-full bg-rose-400 text-black flex items-center justify-center text-lg font-black not-italic rotate-12">
                        <ShieldCheck className="w-5 h-5" />
                    </div>
                    The Defense Pipeline
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 md:gap-12 relative z-10">
                    {steps.map((step, i) => (
                        <div key={i} className="space-y-4">
                            <span className="text-3xl sm:text-5xl font-black text-rose-400/20 tracking-tighter italic">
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

            {/* Bottom split — pitch + filtered list */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-8"
            >
                <div className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-[#0D0D0D] flex flex-col justify-center">
                    <div className="rounded-full text-[10px] font-bold px-4 py-1 border border-rose-400/30 text-rose-400 uppercase tracking-widest w-fit mb-6">
                        Defense In Depth
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight mb-6 uppercase leading-tight italic">
                        Sleep Well — <br /> <span className="text-rose-400">We Watch Your Wall</span>
                    </h2>
                    <p className="text-neutral-400 text-base sm:text-lg leading-relaxed font-medium">
                        Trolls work overnight. So does Comment Moderation. Eight layers running before any other automation touches the comment — text, vision, attachment guard, repeat-offender ladder, and bot-net detection.
                    </p>
                    {config.educate_offender && (
                        <div className="mt-6 inline-flex items-center gap-2 text-xs text-violet-300 font-bold">
                            <MessagesSquare className="w-4 h-4" />
                            Educate-DM is ON — offenders get a private explanation when their comment is removed.
                        </div>
                    )}
                </div>

                <div className="p-8 rounded-[2.5rem] border border-white/5 bg-[#0D0D0D] flex flex-col gap-4">
                    <div className="flex items-center gap-3">
                        <Sparkles className="w-5 h-5 text-rose-400" />
                        <span className="text-xs font-black text-neutral-400 uppercase tracking-widest">What's filtered right now</span>
                    </div>
                    <ul className="space-y-2.5 text-sm text-neutral-300 font-medium">
                        {/* Text — AI axes */}
                        {config.ai_filter.enabled && config.ai_filter.check_profanity && <FilteredItem accent="rose">Profanity & slurs</FilteredItem>}
                        {config.ai_filter.enabled && config.ai_filter.check_hate_speech && <FilteredItem accent="rose">Hate speech & identity attacks</FilteredItem>}
                        {config.ai_filter.enabled && config.ai_filter.check_spam_promo && <FilteredItem accent="rose">Self-promo & follow-back spam</FilteredItem>}
                        {config.ai_filter.enabled && config.ai_filter.check_harassment && <FilteredItem accent="rose">Harassment & threats</FilteredItem>}
                        {config.ai_filter.enabled && config.ai_filter.check_scam && <FilteredItem accent="rose">Scams & phishing</FilteredItem>}
                        {hasCustomRules && <FilteredItem accent="violet">Custom NL rules</FilteredItem>}

                        {/* PII */}
                        {config.pii_protection.enabled && config.pii_protection.block_phone && <FilteredItem accent="amber">Phone number leaks</FilteredItem>}
                        {config.pii_protection.enabled && config.pii_protection.block_email && <FilteredItem accent="amber">Email leaks</FilteredItem>}
                        {config.pii_protection.enabled && config.pii_protection.block_external_links && <FilteredItem accent="amber">External links</FilteredItem>}

                        {/* Attachment guard */}
                        {config.attachment_guard.enabled && config.attachment_guard.block_images && <FilteredItem accent="sky">Image attachments (hard rule)</FilteredItem>}
                        {config.attachment_guard.enabled && config.attachment_guard.block_videos && <FilteredItem accent="sky">Video attachments (hard rule)</FilteredItem>}
                        {config.attachment_guard.enabled && config.attachment_guard.block_stickers && <FilteredItem accent="sky">Sticker attachments (hard rule)</FilteredItem>}
                        {config.attachment_guard.enabled && config.attachment_guard.block_gifs && <FilteredItem accent="sky">GIF attachments (hard rule)</FilteredItem>}

                        {/* Vision axes */}
                        {config.media_moderation.enabled && config.media_moderation.check_nsfw && <FilteredItem accent="fuchsia">NSFW / gore in images</FilteredItem>}
                        {config.media_moderation.enabled && config.media_moderation.check_weapons && <FilteredItem accent="fuchsia">Weapons in images</FilteredItem>}
                        {config.media_moderation.enabled && config.media_moderation.check_scam_screenshot && <FilteredItem accent="fuchsia">Scam screenshots</FilteredItem>}
                        {config.media_moderation.enabled && config.media_moderation.check_qr_codes && <FilteredItem accent="fuchsia">QR codes / off-platform redirects</FilteredItem>}
                        {config.media_moderation.enabled && config.media_moderation.check_branded_competitor && <FilteredItem accent="fuchsia">Competitor logos / pricing</FilteredItem>}

                        {/* Behavior layers */}
                        {config.repeat_offender.enabled && (
                            <FilteredItem accent="orange">
                                Repeat offenders → ban after {config.repeat_offender.ban_threshold ?? '∞'} strikes / {config.repeat_offender.strike_window_days}d
                            </FilteredItem>
                        )}
                        {config.coordinated_detection.enabled && (
                            <FilteredItem accent="emerald">
                                Bot-net waves ({config.coordinated_detection.distinct_user_threshold} accounts in {config.coordinated_detection.window_seconds}s)
                            </FilteredItem>
                        )}

                        {/* Empty state */}
                        {enabledLayerCount === 0 && (
                            <li className="text-xs text-neutral-600 italic">No layers active. Toggle the protocol on and pick the layers you need from Settings.</li>
                        )}
                    </ul>
                </div>
            </motion.div>
        </div>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// Internal helpers
// ───────────────────────────────────────────────────────────────────────────

function StatCard({ label, value, accent }: { label: string; value: string; accent: 'rose' | 'white' | 'violet' | 'emerald' }) {
    const valueClass = {
        rose: 'text-rose-400',
        white: 'text-white',
        violet: 'text-violet-400',
        emerald: 'text-emerald-400',
    }[accent];
    return (
        <div className="p-6 rounded-[1.5rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] flex flex-col items-center text-center">
            <span className="text-[10px] font-black text-neutral-500 uppercase tracking-[0.2em] mb-2">{label}</span>
            <span className={cn('text-3xl sm:text-4xl font-black font-orbitron', valueClass)}>{value}</span>
        </div>
    );
}

function FilteredItem({ accent, children }: { accent: 'rose' | 'amber' | 'fuchsia' | 'violet' | 'sky' | 'orange' | 'emerald'; children: React.ReactNode }) {
    const dotClass = {
        rose: 'text-rose-400/80', amber: 'text-amber-400/80', fuchsia: 'text-fuchsia-400/80',
        violet: 'text-violet-400/80', sky: 'text-sky-400/80', orange: 'text-orange-400/80',
        emerald: 'text-emerald-400/80',
    }[accent];
    return (
        <li className="flex items-start gap-2">
            <Eye className={cn('w-4 h-4 mt-0.5 flex-shrink-0', dotClass)} />
            <span>{children}</span>
        </li>
    );
}
