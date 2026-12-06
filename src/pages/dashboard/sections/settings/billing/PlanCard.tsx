/**
 * PlanCard.tsx
 * Premium glassmorphic plan card with SVG tier icons,
 * feature lists, gradient borders, and glow effects.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { Check, ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import StarterIcon from '../../../../../assets/plans/starter-icon.svg';
import ProIcon from '../../../../../assets/plans/pro-icon.svg';
import BusinessIcon from '../../../../../assets/plans/business-icon.svg';
import LiteIcon from '../../../../../assets/plans/lite-icon.svg';

interface PlanCardProps {
    plan: {
        id: string;
        name: string;
        price: number;
        billing_cycle?: 'monthly' | 'annual';
        benefits?: string[];
    };
    isCurrentPlan: boolean;
    isPopular?: boolean;
    isDowngrade?: boolean;
    onUpgrade: (planId: string) => void;
    loading: boolean;
    disabled?: boolean;
}

// ─── Plan Visual Config ─────────────────────────────────────

interface PlanTheme {
    icon: string;
    gradient: string;
    glowColor: string;
    accentText: string;
    accentBg: string;
    borderColor: string;
    ctaGradient: string;
    ctaGlow: string;
    iconBg: string;
}

const PLAN_THEMES: Record<string, PlanTheme> = {
    Starter: {
        icon: StarterIcon,
        gradient: 'from-amber-500/20 via-transparent to-transparent',
        glowColor: 'rgba(245,158,11,0.06)',
        accentText: 'text-amber-400',
        accentBg: 'bg-amber-500/10',
        borderColor: 'border-neutral-800',
        ctaGradient: 'from-neutral-700 to-neutral-600',
        ctaGlow: '',
        iconBg: 'bg-amber-500/10 ring-amber-500/20',
    },
    Lite: {
        icon: LiteIcon,
        gradient: 'from-cyan-500/20 via-sky-500/10 to-transparent',
        glowColor: 'rgba(6,182,212,0.08)',
        accentText: 'text-cyan-400',
        accentBg: 'bg-cyan-500/10',
        borderColor: 'border-cyan-500/20',
        ctaGradient: 'from-cyan-600 via-cyan-500 to-sky-400',
        ctaGlow: 'shadow-[0_8px_30px_rgba(6,182,212,0.25)]',
        iconBg: 'bg-cyan-500/10 ring-cyan-500/20',
    },
    'Lite Annual': {
        icon: LiteIcon,
        gradient: 'from-cyan-500/20 via-sky-500/10 to-transparent',
        glowColor: 'rgba(6,182,212,0.08)',
        accentText: 'text-cyan-400',
        accentBg: 'bg-cyan-500/10',
        borderColor: 'border-cyan-500/20',
        ctaGradient: 'from-cyan-600 via-cyan-500 to-sky-400',
        ctaGlow: 'shadow-[0_8px_30px_rgba(6,182,212,0.25)]',
        iconBg: 'bg-cyan-500/10 ring-cyan-500/20',
    },
    Pro: {
        icon: ProIcon,
        gradient: 'from-blue-500/20 via-indigo-500/10 to-transparent',
        glowColor: 'rgba(59,130,246,0.08)',
        accentText: 'text-blue-400',
        accentBg: 'bg-blue-500/10',
        borderColor: 'border-blue-500/20',
        ctaGradient: 'from-blue-600 via-blue-500 to-cyan-500',
        ctaGlow: 'shadow-[0_8px_30px_rgba(59,130,246,0.25)]',
        iconBg: 'bg-blue-500/10 ring-blue-500/20',
    },
    'Pro Annual': {
        icon: ProIcon,
        gradient: 'from-blue-500/20 via-indigo-500/10 to-transparent',
        glowColor: 'rgba(59,130,246,0.08)',
        accentText: 'text-blue-400',
        accentBg: 'bg-blue-500/10',
        borderColor: 'border-blue-500/20',
        ctaGradient: 'from-blue-600 via-blue-500 to-cyan-500',
        ctaGlow: 'shadow-[0_8px_30px_rgba(59,130,246,0.25)]',
        iconBg: 'bg-blue-500/10 ring-blue-500/20',
    },
    Business: {
        icon: BusinessIcon,
        gradient: 'from-purple-500/20 via-fuchsia-500/10 to-transparent',
        glowColor: 'rgba(168,85,247,0.08)',
        accentText: 'text-purple-400',
        accentBg: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
        ctaGradient: 'from-purple-600 via-fuchsia-500 to-pink-500',
        ctaGlow: 'shadow-[0_8px_30px_rgba(168,85,247,0.25)]',
        iconBg: 'bg-purple-500/10 ring-purple-500/20',
    },
    'Business Annual': {
        icon: BusinessIcon,
        gradient: 'from-purple-500/20 via-fuchsia-500/10 to-transparent',
        glowColor: 'rgba(168,85,247,0.08)',
        accentText: 'text-purple-400',
        accentBg: 'bg-purple-500/10',
        borderColor: 'border-purple-500/20',
        ctaGradient: 'from-purple-600 via-fuchsia-500 to-pink-500',
        ctaGlow: 'shadow-[0_8px_30px_rgba(168,85,247,0.25)]',
        iconBg: 'bg-purple-500/10 ring-purple-500/20',
    },
};

// ─── Monthly base prices for savings calc ───────────────────

const MONTHLY_PRICES: Record<string, number> = {
    Lite: 1_900,
    Pro: 3_900,
    Business: 8_900,
};

// ─── Helpers ────────────────────────────────────────────────

function formatPrice(price: number): string {
    return price.toLocaleString('en-US');
}

function getDisplayName(name: string): string {
    return name.replace(/\s*Annual$/i, '');
}

function getAnnualSavings(name: string, price: number): number | null {
    const baseName = getDisplayName(name);
    const monthlyPrice = MONTHLY_PRICES[baseName];
    if (!monthlyPrice || !name.includes('Annual')) return null;
    return (monthlyPrice * 12) - price;
}

// ─── Component ──────────────────────────────────────────────

const PlanCard = ({ plan, isCurrentPlan, isPopular, isDowngrade, onUpgrade, loading, disabled }: PlanCardProps) => {
    const theme = PLAN_THEMES[plan.name] || PLAN_THEMES.Starter;
    const benefits = plan.benefits ?? [];
    const isFree = plan.price === 0;
    const displayName = getDisplayName(plan.name);
    const isAnnual = plan.billing_cycle === 'annual' || plan.name.includes('Annual');
    const savings = getAnnualSavings(plan.name, plan.price);
    const perMonth = isAnnual && plan.price > 0
        ? Math.round(plan.price / 12)
        : null;

    return (
        <motion.div
            whileHover={!isCurrentPlan && !disabled ? { y: -6 } : {}}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="relative h-full"
        >
            {/* Popular badge */}
            {isPopular && !isCurrentPlan && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10">
                    <span className="px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.15em] bg-gradient-to-r from-blue-500 to-cyan-400 text-white rounded-full shadow-lg shadow-blue-500/30 whitespace-nowrap">
                        Most Popular
                    </span>
                </div>
            )}

            {/* Current plan ring */}
            {isCurrentPlan && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10">
                    <span className={cn(
                        'px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.15em] rounded-full whitespace-nowrap border',
                        'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    )}>
                        Current Plan
                    </span>
                </div>
            )}

            {/* Card wrapper */}
            <div className={cn(
                'relative rounded-3xl p-px h-full transition-all duration-500',
                isCurrentPlan
                    ? 'bg-gradient-to-b from-emerald-500/50 to-transparent shadow-xl shadow-emerald-500/10'
                    : isPopular
                        ? 'bg-gradient-to-b from-blue-500/50 to-transparent shadow-xl shadow-blue-500/10'
                        : 'bg-gradient-to-b from-white/10 to-transparent'
            )}>
                {/* Card inner */}
                <div
                    className={cn(
                        'relative rounded-[23px] h-full flex flex-col overflow-hidden',
                        isCurrentPlan ? 'bg-gradient-to-b from-emerald-950/20 to-[#09090b]' :
                        isPopular ? 'bg-gradient-to-b from-blue-950/20 to-[#09090b]' :
                        'bg-gradient-to-b from-[#18181b] to-[#09090b]'
                    )}
                >
                    {/* Ambient glow (kept subtle) */}
                    <div
                        className="absolute top-0 left-0 right-0 h-40 pointer-events-none opacity-50"
                        style={{
                            background: `radial-gradient(ellipse at 50% 0%, ${theme.glowColor}, transparent 70%)`,
                        }}
                    />

                    <div className="relative p-6 flex flex-col flex-1">
                        {/* ─── Header: Icon + Name ─────────────── */}
                        <div className="flex items-center gap-3.5 mb-6">
                            <div className={cn(
                                'w-12 h-12 rounded-2xl flex items-center justify-center ring-1 shadow-lg',
                                theme.iconBg
                            )}>
                                <img
                                    src={theme.icon}
                                    alt={`${displayName} plan`}
                                    className="w-6 h-6 drop-shadow-md"
                                />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-white tracking-tight font-orbitron">
                                    {displayName}
                                </h3>
                                {isAnnual && (
                                    <span className="text-[10px] font-bold text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full">
                                        ANNUAL
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* ─── Price ───────────────────────────── */}
                        <div className="mb-6">
                            {isFree ? (
                                <div className="flex items-baseline gap-2">
                                    <span className="text-4xl font-black text-white">Free</span>
                                    <span className="text-sm text-neutral-500 font-medium">forever</span>
                                </div>
                            ) : (
                                <>
                                    <div className="flex items-baseline gap-1.5 h-14">
                                        <div className="relative flex items-end overflow-hidden h-full">
                                            <AnimatePresence mode="popLayout" initial={false}>
                                                <motion.span
                                                    key={plan.price}
                                                    initial={{ opacity: 0, y: -20 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    exit={{ opacity: 0, y: 20 }}
                                                    transition={{ duration: 0.25, ease: "easeOut" }}
                                                    className="text-5xl font-black text-white tabular-nums drop-shadow-sm leading-none"
                                                >
                                                    {formatPrice(plan.price)}
                                                </motion.span>
                                            </AnimatePresence>
                                        </div>
                                        <div className="flex flex-col overflow-hidden h-10 justify-end ml-1">
                                            <span className="text-sm font-bold text-neutral-400">DA</span>
                                            <div className="relative overflow-hidden h-4 mt-0.5">
                                                <AnimatePresence mode="popLayout" initial={false}>
                                                    <motion.span
                                                        key={isAnnual ? 'year' : 'month'}
                                                        initial={{ opacity: 0, x: -10 }}
                                                        animate={{ opacity: 1, x: 0 }}
                                                        exit={{ opacity: 0, x: 10 }}
                                                        transition={{ duration: 0.25, ease: "easeOut" }}
                                                        className="text-xs text-neutral-600 absolute bottom-0 left-0"
                                                    >
                                                        /{isAnnual ? 'year' : 'month'}
                                                    </motion.span>
                                                </AnimatePresence>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Per-month breakdown for annual */}
                                    {perMonth && (
                                        <p className="mt-1 text-xs text-neutral-500">
                                            ~{formatPrice(perMonth)} DA/month
                                        </p>
                                    )}

                                    {/* Annual savings pill */}
                                    {savings && savings > 0 && (
                                        <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                                            <span className="text-[10px] font-black text-emerald-400">
                                                Save {formatPrice(savings)} DA/year
                                            </span>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* ─── Divider ─────────────────────────── */}
                        <div className="h-px bg-gradient-to-r from-transparent via-neutral-800 to-transparent mb-5" />

                        {/* ─── Benefits ────────────────────────── */}
                        <div className="flex-1 space-y-2.5 mb-6">
                            {benefits.map((benefit: string) => (
                                <div key={benefit} className="flex items-start gap-2.5">
                                    <div className={cn(
                                        'w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5',
                                        theme.accentBg
                                    )}>
                                        <Check className={cn('w-2.5 h-2.5', theme.accentText)} strokeWidth={3} />
                                    </div>
                                    <span className="text-[13px] text-neutral-300 leading-snug">
                                        {benefit}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {/* ─── CTA Button ──────────────────────── */}
                        <button
                            onClick={() => onUpgrade(plan.id)}
                            disabled={isCurrentPlan || loading || disabled || isFree || isDowngrade}
                            className={cn(
                                'w-full py-3.5 px-4 rounded-xl font-bold text-sm transition-all duration-300',
                                'flex items-center justify-center gap-2 group',
                                isCurrentPlan
                                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 cursor-default'
                                    : isFree
                                        ? 'bg-neutral-900 text-neutral-600 border border-neutral-800 cursor-default'
                                        : isDowngrade
                                            ? 'bg-neutral-900/50 text-neutral-600 border border-neutral-800/50 cursor-not-allowed'
                                            : loading
                                                ? 'bg-neutral-800 text-neutral-400 cursor-wait'
                                                : cn(
                                                    `bg-gradient-to-r ${theme.ctaGradient} text-white`,
                                                    'hover:brightness-110 active:scale-[0.98]',
                                                    theme.ctaGlow
                                                )
                            )}
                        >
                            {isCurrentPlan ? (
                                <>
                                    <Check className="w-4 h-4" />
                                    Active
                                </>
                            ) : isFree ? (
                                'Free Forever'
                            ) : loading ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Processing...
                                </>
                            ) : isDowngrade ? (
                                'Downgrade Unavailable'
                            ) : (
                                <>
                                    Get {displayName}
                                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

export default PlanCard;
