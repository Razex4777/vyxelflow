import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Settings, AlertTriangle, ShieldOff,
    Zap, Eye, MessageSquare, Sparkles, Mic2,
    ShieldCheck,
    ArrowRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// ─── Protocol Definitions ────────────────────────────────────────────────────

export interface ProtocolDef {
    key: string;
    name: string;
    tagline: string;
    route: string;
    Icon: React.ComponentType<{ className?: string }>;
    accent?: string;
}

export const PROTOCOLS: ProtocolDef[] = [
    {
        key: 'urgence',
        name: 'Urgence Protocol',
        tagline: 'Smart handover & emergency escalation when AI detects frustration.',
        route: '/dashboard/protocols/urgence',
        Icon: AlertTriangle,
        accent: '#ef4444',
    },
    {
        key: 'anti-spam',
        name: 'Anti-Spam Hub',
        tagline: 'Automated sentiment defense and repetitive message protection.',
        route: '/dashboard/protocols/anti-spam',
        Icon: ShieldOff,
        accent: '#06b6d4',
    },
    {
        key: 'engagement',
        name: 'Engagement Hub',
        tagline: 'Emoji reactions and smart quick replies for enhanced user engagement.',
        route: '/dashboard/protocols/engagement',
        Icon: Zap,
        accent: '#C4F500',
    },
    {
        key: 'voice',
        name: 'Voice Protocol',
        tagline: 'AI TTS — text, voice, or AI-decided audio responses.',
        route: '/dashboard/protocols/voice',
        Icon: Mic2,
        accent: '#8b5cf6',
    },
    {
        key: 'anticipatory-soul',
        name: 'Anticipatory Soul',
        tagline: 'Intelligent follow-ups for users who leave messages on seen.',
        route: '/dashboard/protocols/anticipatory-soul',
        Icon: Eye,
        accent: '#8b5cf6',
    },
    {
        key: 'comment-bridge',
        name: 'Comment Bridge',
        tagline: 'Convert public post comments into private Messenger conversations.',
        route: '/dashboard/protocols/comment-bridge',
        Icon: MessageSquare,
        accent: '#3b82f6',
    },
    {
        key: 'comment-moderation',
        name: 'Comment Moderation',
        tagline: 'Auto-hide spam, profanity, PII leaks, and toxic comments before they damage your wall.',
        route: '/dashboard/protocols/comment-moderation',
        Icon: ShieldCheck,
        accent: '#f43f5e',
    },
];

/** Search terms for each protocol (used by hub search) */
export const PROTOCOL_SEARCH_TERMS: Record<string, string> = {
    'urgence':            'urgence protocol emergency handover support',
    'anti-spam':          'anti-spam hub sentiment defense security protection',
    'engagement':         'engagement reactions quick replies emojis',
    'voice':              'voice audio speech tts text-to-speech sound mic',
    'anticipatory-soul':  'anticipatory soul behavioral re-engagement seen follow-up foresight',
    'comment-bridge':     'comment bridge sales conversion public private bridge captures feed',
    'comment-moderation': 'comment moderation hide delete spam profanity pii toxicity ai filter',
};

// ─── Single Protocol Card ────────────────────────────────────────────────────

interface ProtocolCardProps {
    def: ProtocolDef;
    enabled: boolean;
    index: number;
}

const ProtocolCard = React.forwardRef<HTMLDivElement, ProtocolCardProps>(({ def, enabled, index }, ref) => {
    const navigate = useNavigate();
    const { Icon, accent = '#C4F500' } = def;

    return (
        <motion.div
            ref={ref}
            layout
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.3, delay: index * 0.05, ease: 'easeOut' }}
            className="group relative flex flex-col gap-4 p-6 rounded-[20px] border border-white/[0.08] bg-gradient-to-b from-[#10141d] via-[#0d1219] to-[#0a0e14] transition-all duration-500 ease-out hover:-translate-y-2 hover:border-white/[0.15] hover:shadow-[0_20px_40px_-15px_rgba(0,0,0,0.5)] overflow-hidden cursor-pointer"
            onClick={() => navigate(def.route)}
        >
            {/* Colored Top Accent Line */}
            <div 
                className="absolute top-0 inset-x-0 h-1 opacity-40 group-hover:opacity-100 transition-opacity duration-500"
                style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
            />
            {/* Dynamic Background Glow */}
            <div 
                className="absolute -top-32 -right-32 w-64 h-64 rounded-full blur-[80px] opacity-0 group-hover:opacity-20 transition-opacity duration-700 pointer-events-none"
                style={{ backgroundColor: accent }}
            />

            {/* Header row */}
            <div className="flex items-start justify-between gap-3 relative z-10">
                <div className="flex items-center gap-3 min-w-0">
                    {/* Icon bubble */}
                    <div 
                        className="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-lg border border-white/[0.08] shadow-inner"
                        style={{ backgroundColor: `${accent}15`, color: accent }}
                    >
                        <Icon className="w-5 h-5" />
                    </div>

                    {/* Name */}
                    <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-white leading-tight truncate font-orbitron group-hover:drop-shadow-md transition-all">
                            {def.name}
                        </h3>
                    </div>
                </div>

                {/* Active badge */}
                {enabled ? (
                    <div className="flex-shrink-0 flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span className="text-[9px] font-semibold uppercase tracking-wider text-emerald-400">Active</span>
                    </div>
                ) : (
                    <div className="flex-shrink-0 flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                        <div className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
                        <span className="text-[9px] font-semibold uppercase tracking-wider text-zinc-500">Offline</span>
                    </div>
                )}
            </div>

            {/* Tagline */}
            <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2 mt-1 relative z-10 group-hover:text-zinc-300 transition-colors">
                {def.tagline}
            </p>

            {/* Configure button area */}
            <div className="mt-auto pt-2 flex items-center justify-between relative z-10">
                <div className="text-[11px] font-bold tracking-[0.15em] uppercase" style={{ color: accent }}>
                    Configure
                </div>
                <div className="w-8 h-8 rounded-full border border-white/[0.06] bg-white/[0.02] flex items-center justify-center group-hover:bg-white/[0.08] transition-colors">
                    <ArrowRight className="w-4 h-4 text-white/50 group-hover:text-white transition-colors" />
                </div>
            </div>
        </motion.div>
    );
});
ProtocolCard.displayName = 'ProtocolCard';

// ─── Coming Soon Card ────────────────────────────────────────────────────────

const ComingSoonCard = React.forwardRef<HTMLDivElement>((_, ref) => (
    <motion.div
        ref={ref}
        layout
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3, delay: 0.25 }}
        className="relative flex flex-col items-center justify-center p-8 rounded-[20px] border border-white/[0.04] bg-gradient-to-b from-[#10141d]/50 via-[#0d1219]/50 to-[#0a0e14]/50 text-center min-h-[200px] overflow-hidden"
    >
        <div className="absolute inset-0 bg-[url('/noise.png')] opacity-10 mix-blend-overlay pointer-events-none" />
        <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-white/[0.02] border border-white/[0.04] shadow-inner mb-4 relative z-10">
            <Sparkles className="w-5 h-5 text-zinc-500" />
        </div>
        <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-zinc-500 relative z-10">
            More Protocols Coming Soon
        </p>
    </motion.div>
));
ComingSoonCard.displayName = 'ComingSoonCard';

// ─── Main Export ─────────────────────────────────────────────────────────────

interface ProtocolCardsProps {
    /** Pre-filtered & sorted protocol keys to display */
    visibleKeys: string[];
    /** Map of protocol key → enabled boolean */
    enabledMap: Record<string, boolean>;
    /** Whether any filters are active (hides Coming Soon when filtered) */
    hasActiveFilters: boolean;
}

export const ProtocolCards = ({
    visibleKeys,
    enabledMap,
    hasActiveFilters,
}: ProtocolCardsProps) => {
    const visibleProtocols = visibleKeys
        .map(key => PROTOCOLS.find(p => p.key === key))
        .filter(Boolean) as ProtocolDef[];

    let cardIndex = 0;

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
            <AnimatePresence mode="popLayout">
                {visibleProtocols.map((def) => (
                    <ProtocolCard
                        key={def.key}
                        def={def}
                        enabled={enabledMap[def.key] ?? false}
                        index={cardIndex++}
                    />
                ))}
                {!hasActiveFilters && <ComingSoonCard key="coming-soon" />}
            </AnimatePresence>
        </div>
    );
};
