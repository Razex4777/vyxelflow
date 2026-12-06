/**
 * CurrentPlanBadge.tsx
 * Premium pill badge showing the user's current plan in the navbar.
 * Features custom SVG plan icons, gradient borders, and a glow effect.
 * Pulses subtly on the free plan to nudge upgrade.
 */

import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../../../utils/cn';
import { useBillingState } from '../../../../../services/billing';
import { Sparkles, ArrowRight, ShieldCheck, Zap } from 'lucide-react';
import StarterIcon from '../../../../../assets/plans/starter-icon.svg';
import ProIcon from '../../../../../assets/plans/pro-icon.svg';
import BusinessIcon from '../../../../../assets/plans/business-icon.svg';
import LiteIcon from '../../../../../assets/plans/lite-icon.svg';

interface PlanBadgeConfig {
    icon: string;
    text: string;
    bg: string;
    border: string;
    glow: string;
    iconGlow: string;
    iconBg: string;
}

const PLAN_CONFIGS: Record<string, PlanBadgeConfig> = {
    Starter: {
        icon: StarterIcon,
        text: 'text-amber-400',
        bg: 'from-amber-500/10 via-amber-500/5 to-transparent',
        border: 'border-amber-500/20',
        glow: 'shadow-[0_0_15px_rgba(245,158,11,0.1)]',
        iconGlow: 'shadow-[0_0_10px_rgba(245,158,11,0.3)]',
        iconBg: 'bg-amber-500/10',
    },
    Lite: {
        icon: LiteIcon,
        text: 'text-cyan-400',
        bg: 'from-cyan-500/10 via-cyan-500/5 to-transparent',
        border: 'border-cyan-500/20',
        glow: 'shadow-[0_0_15px_rgba(6,182,212,0.1)]',
        iconGlow: 'shadow-[0_0_10px_rgba(6,182,212,0.3)]',
        iconBg: 'bg-cyan-500/10',
    },
    'Lite Annual': {
        icon: LiteIcon,
        text: 'text-cyan-400',
        bg: 'from-cyan-500/10 via-cyan-500/5 to-transparent',
        border: 'border-cyan-500/20',
        glow: 'shadow-[0_0_15px_rgba(6,182,212,0.1)]',
        iconGlow: 'shadow-[0_0_10px_rgba(6,182,212,0.3)]',
        iconBg: 'bg-cyan-500/10',
    },
    Pro: {
        icon: ProIcon,
        text: 'text-blue-400',
        bg: 'from-blue-500/10 via-blue-500/5 to-transparent',
        border: 'border-blue-500/20',
        glow: 'shadow-[0_0_15px_rgba(59,130,246,0.1)]',
        iconGlow: 'shadow-[0_0_10px_rgba(59,130,246,0.3)]',
        iconBg: 'bg-blue-500/10',
    },
    'Pro Annual': {
        icon: ProIcon,
        text: 'text-blue-400',
        bg: 'from-blue-500/10 via-blue-500/5 to-transparent',
        border: 'border-blue-500/20',
        glow: 'shadow-[0_0_15px_rgba(59,130,246,0.1)]',
        iconGlow: 'shadow-[0_0_10px_rgba(59,130,246,0.3)]',
        iconBg: 'bg-blue-500/10',
    },
    Business: {
        icon: BusinessIcon,
        text: 'text-purple-400',
        bg: 'from-purple-500/10 via-purple-500/5 to-transparent',
        border: 'border-purple-500/20',
        glow: 'shadow-[0_0_15px_rgba(168,85,247,0.1)]',
        iconGlow: 'shadow-[0_0_10px_rgba(168,85,247,0.3)]',
        iconBg: 'bg-purple-500/10',
    },
    'Business Annual': {
        icon: BusinessIcon,
        text: 'text-purple-400',
        bg: 'from-purple-500/10 via-purple-500/5 to-transparent',
        border: 'border-purple-500/20',
        glow: 'shadow-[0_0_15px_rgba(168,85,247,0.1)]',
        iconGlow: 'shadow-[0_0_10px_rgba(168,85,247,0.3)]',
        iconBg: 'bg-purple-500/10',
    },
};

/** Strip "Annual" suffix for display — shows "PRO" not "PRO ANNUAL" */
function getDisplayName(name: string): string {
    return name.replace(/\s*Annual$/i, '');
}

const CurrentPlanBadge = () => {
    const { currentPlan, isFreePlan, loading } = useBillingState();
    const navigate = useNavigate();

    if (loading || !currentPlan) return null;

    const planName = currentPlan.name;
    const config = PLAN_CONFIGS[planName] || PLAN_CONFIGS.Starter;
    const displayName = getDisplayName(planName);

    return (
        <motion.button
            onClick={() => navigate('/dashboard/settings/billing')}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={cn(
                'group relative flex items-center gap-3 pl-1.5 pr-4 py-1.5 rounded-full overflow-hidden',
                'border backdrop-blur-xl transition-all duration-500',
                'bg-gradient-to-r',
                config.bg,
                config.border,
                config.glow
            )}
            data-plan={isFreePlan ? 'free' : displayName}
        >
            {/* Shimmer effect */}
            <motion.div 
                className="absolute inset-0 -translate-x-[150%] bg-gradient-to-r from-transparent via-white/10 to-transparent skew-x-12"
                animate={{ translateX: ['-150%', '150%'] }}
                transition={{ duration: 2.5, ease: "easeInOut", repeat: Infinity, repeatDelay: 5 }}
            />
            <span className="kb-tooltip kb-tooltip-bottom">{isFreePlan ? 'Upgrade your plan' : `${displayName} Plan`}</span>

            {/* Plan Icon Container */}
            <div className={cn(
                'relative flex items-center justify-center w-6 h-6 rounded-full',
                config.iconBg,
                config.iconGlow
            )}>
                <img
                    src={config.icon}
                    alt=""
                    className="w-3.5 h-3.5 drop-shadow-sm"
                />
            </div>

            <div className="flex flex-col items-start justify-center leading-none">
                <span className="text-[9px] font-black uppercase tracking-widest text-neutral-500 mb-[1px]">
                    Current Plan
                </span>
                <span className={cn(
                    'text-[12px] font-black uppercase tracking-wider',
                    config.text
                )}>
                    {displayName}
                </span>
            </div>

            {/* Upgrade arrow / status indicator */}
            <div className="flex items-center ml-1">
                {isFreePlan ? (
                    <motion.div 
                        initial={{ opacity: 0.5, x: 0 }}
                        whileHover={{ opacity: 1, x: 2 }}
                        className={cn("bg-amber-500/20 p-1 rounded-full", config.text)}
                    >
                        <Zap className="w-3 h-3 fill-amber-400" />
                    </motion.div>
                ) : (
                    <ShieldCheck className={cn("w-3.5 h-3.5 opacity-80", config.text)} />
                )}
            </div>
        </motion.button>
    );
};

export default CurrentPlanBadge;
