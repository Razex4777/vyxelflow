/**
 * SkillBadge — Premium animated skill indicators for chat messages
 *
 * Renders compact, animated badges for each skill that was
 * dynamically loaded for an assistant message. Only shown
 * after the response finishes streaming.
 *
 * Design: Dark glass pill with shimmer entrance animation.
 * Includes a loading skeleton variant for the 'loading_skills' state.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, Loader2 } from 'lucide-react';
import { cn } from '../../../../utils/cn';

// ═══════════════════════════════════════════════════════════════
// SHIMMER KEYFRAMES (injected once via CSS-in-JS)
// ═══════════════════════════════════════════════════════════════

const SHIMMER_STYLE_ID = 'skill-badge-shimmer';

function ensureShimmerStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById(SHIMMER_STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = SHIMMER_STYLE_ID;
    style.textContent = `
@keyframes skill-shimmer {
    0% { background-position: -200% center; }
    100% { background-position: 200% center; }
}
.skill-shimmer-text {
    background: linear-gradient(
        90deg,
        rgba(255,255,255,0.5) 0%,
        rgba(255,255,255,1) 25%,
        rgba(197,240,74,0.9) 50%,
        rgba(255,255,255,1) 75%,
        rgba(255,255,255,0.5) 100%
    );
    background-size: 200% auto;
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: skill-shimmer 2s ease-in-out forwards;
}
.skill-shimmer-text-amber {
    background: linear-gradient(
        90deg,
        rgba(245,158,11,0.6) 0%,
        rgba(252,211,77,1) 25%,
        rgba(255,255,255,0.9) 50%,
        rgba(252,211,77,1) 75%,
        rgba(245,158,11,0.6) 100%
    );
    background-size: 200% auto;
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: skill-shimmer 2s ease-in-out forwards;
}
`;
    document.head.appendChild(style);
}

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface SkillUsageInfo {
    name: string;
    content?: string;
    description?: string;
}

// ═══════════════════════════════════════════════════════════════
// SINGLE BADGE — Premium animated pill
// ═══════════════════════════════════════════════════════════════

const SkillBadge = ({
    skill,
    index,
}: {
    skill: SkillUsageInfo | string;
    index: number;
}) => {
    ensureShimmerStyles();

    const isObject = typeof skill === 'object';
    let name = isObject ? (skill as SkillUsageInfo).name : skill as string;

    if (name === 'Vyxel Built-in Tools') {
        name = 'Browser Pilot';
    }

    const isBrowserPilot = name === 'Browser Pilot';

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.6, y: 8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            transition={{
                duration: 0.4,
                delay: index * 0.12,
                ease: [0.22, 1, 0.36, 1],
                filter: { type: 'tween', duration: 0.4, ease: 'easeOut' },
            }}
            className={cn(
                'inline-flex items-center gap-1.5',
                'px-2.5 py-1 rounded-lg',
                'border backdrop-blur-sm',
                'transition-colors duration-300',
                isBrowserPilot
                    ? 'bg-amber-900/20 border-amber-800/30 hover:bg-amber-900/30 hover:border-amber-700/40'
                    : 'bg-zinc-800/50 border-zinc-700/40 hover:bg-zinc-800/70 hover:border-zinc-600/50'
            )}
        >
            {/* Icon with glow entrance */}
            <motion.div
                initial={{ rotate: -30, scale: 0.5 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{
                    duration: 0.5,
                    delay: index * 0.12 + 0.15,
                    type: 'spring',
                    stiffness: 300,
                    damping: 15,
                }}
            >
                <BookOpen
                    className={cn(
                        'w-3 h-3 flex-shrink-0',
                        isBrowserPilot ? 'text-amber-500/80' : 'text-zinc-400'
                    )}
                    strokeWidth={2.5}
                />
            </motion.div>

            {/* Shiny text with shimmer sweep */}
            <span
                className={cn(
                    'text-[10.5px] font-semibold tracking-wide',
                    isBrowserPilot ? 'skill-shimmer-text-amber' : 'skill-shimmer-text'
                )}
                style={{
                    animationDelay: `${index * 0.12 + 0.2}s`,
                }}
            >
                {name}
            </span>
        </motion.div>
    );
};

// ═══════════════════════════════════════════════════════════════
// SKILL LOADING INDICATOR — shown during 'loading_skills' state
// ═══════════════════════════════════════════════════════════════

export const SkillLoadingIndicator = () => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="flex items-center gap-2 pl-[38px] mb-2"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-700/50"
            >
                <Loader2 className="w-3 h-3 text-zinc-400 animate-spin" />
                <span className="text-[10.5px] font-medium tracking-wide text-zinc-400">
                    skills...
                </span>
            </motion.div>
        </motion.div>
    );
};

// ═══════════════════════════════════════════════════════════════
// SKILL BADGES ROW — staggered reveal after response completion
// ═══════════════════════════════════════════════════════════════

interface SkillBadgesProps {
    skillNames: (SkillUsageInfo | string)[];
    isUser?: boolean;
}

export const SkillBadges = ({ skillNames, isUser }: SkillBadgesProps) => {
    if (!skillNames || skillNames.length === 0) return null;

    const uniqueSkills = Array.from(new Map(
        skillNames.map(skill => {
            const name = typeof skill === 'object' ? skill.name : skill;
            const mappedName = name === 'Vyxel Built-in Tools' ? 'Browser Pilot' : name;
            return [mappedName, skill];
        })
    ).values());

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                    'flex flex-col gap-2 overflow-hidden',
                    isUser && 'items-end pr-2'
                )}
            >
                {/* Badge pills */}
                <div className={cn('flex items-center gap-1.5 flex-wrap', isUser && 'justify-end')}>
                    {uniqueSkills.map((skill, i) => {
                        const name = typeof skill === 'object' ? skill.name : skill;
                        const mappedName = name === 'Vyxel Built-in Tools' ? 'Browser Pilot' : name;

                        return (
                            <SkillBadge
                                key={mappedName}
                                skill={skill}
                                index={i}
                            />
                        );
                    })}
                </div>
            </motion.div>
        </AnimatePresence>
    );
};

export default SkillBadges;
