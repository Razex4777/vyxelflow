/**
 * SkillCard.tsx
 * Single skill card with toggle. Minimal, shadcn-aligned style.
 * Clicking the card body opens the detail drawer.
 */

import { memo } from 'react';
import { Toggle } from '../../../../../global/components/ui/Toggle';
import { Badge } from '../../../../../global/components/ui/Badge';
import { cn } from '../../../../../utils/cn';
import { COLOR_MAP } from '../types';
import type { AgentSkill } from '../types';

import {
    ShoppingBag, Zap, Heart, Shield, UserCheck,
    MessageSquare, Calendar, Globe, Lock, TrendingUp, Sparkles,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
    ShoppingBag, Zap, Heart, Shield, UserCheck,
    MessageSquare, Calendar, Globe, Lock, TrendingUp, Sparkles,
    Handshake: TrendingUp,
    HeadphonesIcon: Shield,
    Smile: Sparkles,
};

interface SkillCardProps {
    skill: AgentSkill;
    isEnabled: boolean;
    activeScope?: 'all' | 'dashboard_agent' | 'outside_agent';
    onToggle: (slug: string, scope?: 'all' | 'dashboard_agent' | 'outside_agent') => void;
    onClick?: (skill: AgentSkill) => void;
    planName?: string;
}

const PLAN_RANK: Record<string, number> = {
    'Starter': 0,
    'Lite': 1, 'Lite Annual': 1,
    'Pro': 2, 'Pro Annual': 2,
    'Business': 3, 'Business Annual': 3,
    'Enterprise': 3, 'Enterprise Annual': 3
};

export const SkillCard = memo(function SkillCardInner({ skill, isEnabled, activeScope, onToggle, onClick, planName = 'Starter' }: SkillCardProps) {
    const { icon, color } = skill.ui_metadata ?? { icon: 'Sparkles', color: 'neutral' };
    const colors = COLOR_MAP[color] ?? COLOR_MAP.neutral;
    const IconComponent = ICON_MAP[icon] ?? Sparkles;

    const userRank = PLAN_RANK[planName] ?? 0;
    const requiredRank = PLAN_RANK[skill.requires_plan] ?? 0;
    const isLocked = userRank < requiredRank;

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={() => onClick?.(skill)}
            onKeyDown={(e) => e.key === 'Enter' && onClick?.(skill)}
            className={cn(
                'group relative flex flex-col gap-3 rounded-xl border p-4 cursor-pointer',
                'bg-white/[0.02] border-white/[0.06] transition-all duration-150',
                !isLocked && 'hover:bg-white/[0.04] hover:border-white/[0.10]',
                isLocked && 'opacity-60',
            )}
        >
            {/* Header row */}
            <div className="flex items-start justify-between gap-3 w-full">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Icon bubble */}
                    <div className={cn(
                        'flex-shrink-0 flex items-center justify-center w-9 h-9 rounded-lg',
                        colors.badge,
                    )}>
                        <IconComponent className="w-4 h-4" />
                    </div>

                    {/* Name + plan badge */}
                    <div className="min-w-0 flex flex-col items-start gap-1 flex-1 overflow-hidden pr-2">
                        <p className="text-sm font-semibold text-neutral-100 leading-tight truncate w-full block font-orbitron">
                            {skill.display_name}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {skill.requires_plan && skill.requires_plan !== 'Starter' && (
                                <Badge variant="purple" className="text-[9px] uppercase tracking-wider bg-purple-500/10 text-purple-400 border-purple-500/20 flex items-center gap-1 px-1.5 py-0 flex-shrink-0">
                                    <Lock className="w-2.5 h-2.5" />
                                    {skill.requires_plan}+
                                </Badge>
                            )}
                            {isEnabled && activeScope && activeScope !== 'all' && (
                                <Badge variant="default" className="text-[9px] uppercase tracking-wider bg-blue-500/10 text-blue-400 border-blue-500/20 flex items-center gap-1 px-1.5 py-0 flex-shrink-0">
                                    {activeScope === 'dashboard_agent' ? 'Dashboard Only' : 'Outside Only'}
                                </Badge>
                            )}
                        </div>
                    </div>
                </div>

                {/* Toggle — stop click propagation so it doesn't open the drawer */}
                <div
                    className="flex-shrink-0 pt-0.5"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                >
                    <Toggle
                        size="sm"
                        checked={isEnabled}
                        disabled={isLocked}
                        onChange={() => !isLocked && onToggle(skill.skill_slug)}
                        title={isLocked ? `Requires ${skill.requires_plan} plan` : undefined}
                        aria-label={`Toggle ${skill.display_name}`}
                    />
                </div>
            </div>

            <p className="text-xs text-neutral-500 leading-relaxed line-clamp-2">
                {skill.description || 'No description available.'}
            </p>

            {/* Active indicator dot */}
            {isEnabled && (
                <div className={cn(
                    'absolute top-3 right-3 w-1.5 h-1.5 rounded-full',
                    colors.dot,
                )} />
            )}
        </div>
    );
}, (prev, next) => {
    // Custom comparison to minimize re-renders since skills list is static
    return (
        prev.skill.skill_slug === next.skill.skill_slug &&
        prev.isEnabled === next.isEnabled &&
        prev.activeScope === next.activeScope &&
        prev.planName === next.planName
    );
});
