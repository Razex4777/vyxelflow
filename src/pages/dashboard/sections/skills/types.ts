// Types for the Skills section UI — re-exports from Supabase layer + UI-specific extensions

export type { AgentSkill, UserCustomSkill, SkillCategory } from '../../../../supabase/agent_skills';

/** All available filter categories including 'All' for the tabs */
export type CategoryFilter = 'All' | 'Sales' | 'Support' | 'Personality' | 'E-Commerce' | 'Booking' | 'General';

export const CATEGORY_FILTERS: CategoryFilter[] = [
    'All',
    'Sales',
    'E-Commerce',
    'Support',
    'Personality',
    'Booking',
    'General',
];

/** Lucide icon name + accent color from ui_metadata — resolved per category for fallback */
export const CATEGORY_DEFAULTS: Record<string, { icon: string; color: string }> = {
    Sales: { icon: 'TrendingUp', color: 'emerald' },
    'E-Commerce': { icon: 'ShoppingBag', color: 'violet' },
    Support: { icon: 'HeadphonesIcon', color: 'blue' },
    Personality: { icon: 'Smile', color: 'amber' },
    Booking: { icon: 'Calendar', color: 'orange' },
    General: { icon: 'Sparkles', color: 'neutral' },
};

/** Map accent color string to Tailwind classes */
export const COLOR_MAP: Record<string, { badge: string; dot: string; ring: string }> = {
    emerald: { badge: 'bg-emerald-500/10 text-emerald-400', dot: 'bg-emerald-400', ring: 'ring-emerald-500/30' },
    violet: { badge: 'bg-violet-500/10  text-violet-400', dot: 'bg-violet-400', ring: 'ring-violet-500/30' },
    blue: { badge: 'bg-blue-500/10    text-blue-400', dot: 'bg-blue-400', ring: 'ring-blue-500/30' },
    amber: { badge: 'bg-amber-500/10   text-amber-400', dot: 'bg-amber-400', ring: 'ring-amber-500/30' },
    orange: { badge: 'bg-orange-500/10  text-orange-400', dot: 'bg-orange-400', ring: 'ring-orange-500/30' },
    rose: { badge: 'bg-rose-500/10    text-rose-400', dot: 'bg-rose-400', ring: 'ring-rose-500/30' },
    sky: { badge: 'bg-sky-500/10     text-sky-400', dot: 'bg-sky-400', ring: 'ring-sky-500/30' },
    pink: { badge: 'bg-pink-500/10    text-pink-400', dot: 'bg-pink-400', ring: 'ring-pink-500/30' },
    teal: { badge: 'bg-teal-500/10    text-teal-400', dot: 'bg-teal-400', ring: 'ring-teal-500/30' },
    neutral: { badge: 'bg-neutral-500/10 text-neutral-400', dot: 'bg-neutral-400', ring: 'ring-neutral-500/30' },
    yellow: { badge: 'bg-yellow-500/10  text-yellow-400', dot: 'bg-yellow-400', ring: 'ring-yellow-500/30' },
};
