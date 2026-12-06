/**
 * SkillDetailDrawer.tsx
 * Side drawer / modal that shows full skill details when a card is clicked.
 * Minimal overlay — slides in from the right on desktop, bottom-sheet on mobile.
 */

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Toggle } from '../../../../../global/components/ui/Toggle';
import { Badge } from '../../../../../global/components/ui/Badge';
import { cn } from '../../../../../utils/cn';
import { COLOR_MAP } from '../types';
import type { AgentSkill } from '../types';
import { usePlanLimits } from '../../../../../services/billing/hooks/usePlanLimits';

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

interface SkillDetailDrawerProps {
    skill: AgentSkill | null;
    isEnabled: boolean;
    onToggle: (slug: string) => void;
    onClose: () => void;
}

export function SkillDetailDrawer({ skill, isEnabled, onToggle, onClose }: SkillDetailDrawerProps) {
    const backdropRef = useRef<HTMLDivElement>(null);

    // Close on Escape
    useEffect(() => {
        if (!skill) return;
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [skill, onClose]);

    // Close on backdrop click
    const handleBackdropClick = (e: React.MouseEvent) => {
        if (e.target === backdropRef.current) onClose();
    };

    if (!skill) return null;

    const { icon, color } = skill.ui_metadata ?? { icon: 'Sparkles', color: 'neutral' };
    const colors = COLOR_MAP[color] ?? COLOR_MAP.neutral;
    const IconComponent = ICON_MAP[icon] ?? Sparkles;

    const { planName } = usePlanLimits();
    const PLAN_RANK: Record<string, number> = {
        'Starter': 0,
        'Lite': 1, 'Lite Annual': 1,
        'Pro': 2, 'Pro Annual': 2,
        'Business': 3, 'Business Annual': 3,
        'Enterprise': 3, 'Enterprise Annual': 3
    };
    const userRank = PLAN_RANK[planName] ?? 0;
    const reqRank = PLAN_RANK[skill.requires_plan || 'Starter'] ?? 0;
    const isLocked = reqRank > userRank;

    return (
        <div
            ref={backdropRef}
            onClick={handleBackdropClick}
            className={cn(
                'fixed inset-0 z-50 flex items-end sm:items-center sm:justify-end',
                'bg-black/60 backdrop-blur-sm',
                'animate-in fade-in duration-200',
            )}
        >
            <div
                className={cn(
                    'w-full sm:w-[420px] sm:h-full',
                    'max-h-[85vh] sm:max-h-full',
                    'bg-[#111113] border-t sm:border-t-0 sm:border-l border-white/[0.08]',
                    'rounded-t-2xl sm:rounded-none',
                    'flex flex-col overflow-hidden',
                    'animate-in slide-in-from-bottom sm:slide-in-from-right duration-300',
                )}
            >
                {/* ── Header ─────────────────────────────────────── */}
                <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-white/[0.06]">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className={cn(
                            'flex-shrink-0 flex items-center justify-center w-11 h-11 rounded-xl',
                            colors.badge,
                        )}>
                            <IconComponent className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-base font-bold text-neutral-100 leading-tight truncate font-orbitron">
                                {skill.display_name}
                            </h2>
                            <div className="flex items-center gap-2 mt-1">
                                <Badge variant="default" className="text-[10px]">
                                    {skill.category}
                                </Badge>
                                {skill.requires_plan !== 'Starter' && (
                                    <Badge variant="purple" className="text-[10px]">
                                        {skill.requires_plan}+
                                    </Badge>
                                )}
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={onClose}
                        className="flex-shrink-0 p-1.5 rounded-lg text-neutral-600 hover:text-neutral-300 hover:bg-white/[0.06] transition-colors"
                        aria-label="Close"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* ── Body ──────────────────────────────────────── */}
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                    {/* Description */}
                    <section>
                        <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-2 font-orbitron">
                            Description
                        </h3>
                        <p className="text-sm text-neutral-300 leading-relaxed">
                            {skill.description || 'No description available.'}
                        </p>
                    </section>



                    {/* Metadata */}
                    <section>
                        <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-2 font-orbitron">
                            Details
                        </h3>
                        <div className="space-y-2.5">
                            <MetaRow label="Slug" value={skill.skill_slug} />
                            <MetaRow label="Category" value={skill.category} />
                            <MetaRow label="Required Plan" value={skill.requires_plan} />
                            <MetaRow label="Created" value={new Date(skill.created_at).toLocaleDateString()} />
                        </div>
                    </section>
                </div>

                {/* ── Footer ─────────────────────────────────────── */}
                <div className="px-6 py-4 border-t border-white/[0.06] flex items-center justify-between bg-white/[0.02]">
                    <span className="text-sm font-medium text-neutral-300">
                        {isEnabled ? 'Active' : 'Inactive'}
                    </span>
                    <Toggle
                        size="md"
                        checked={isEnabled}
                        disabled={isLocked}
                        onChange={() => !isLocked && onToggle(skill.skill_slug)}
                        aria-label={`Toggle ${skill.display_name}`}
                    />
                </div>
            </div>
        </div>
    );
}

function MetaRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-600">{label}</span>
            <span className="text-neutral-400 font-medium font-mono">{value}</span>
        </div>
    );
}
