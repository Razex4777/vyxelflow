/**
 * CategoryTabs.tsx
 * Horizontal filter tabs for skill categories.
 */

import { cn } from '../../../../../utils/cn';
import { CATEGORY_FILTERS, type CategoryFilter } from '../types';
import type { AgentSkill } from '../types';

interface CategoryTabsProps {
    active: CategoryFilter;
    onChange: (cat: CategoryFilter) => void;
    skills: AgentSkill[];
}

export function CategoryTabs({ active, onChange, skills }: CategoryTabsProps) {
    const countByCategory = (cat: CategoryFilter): number => {
        if (cat === 'All') return skills.length;
        return skills.filter((s) => s.category === cat).length;
    };

    return (
        <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label="Filter skills by category">
            {CATEGORY_FILTERS.map((cat) => {
                const count = countByCategory(cat);
                const isActive = active === cat;
                return (
                    <button
                        key={cat}
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => onChange(cat)}
                        className={cn(
                            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150',
                            isActive
                                ? 'bg-white/[0.10] text-white border border-white/[0.12]'
                                : 'text-neutral-500 hover:text-neutral-300 hover:bg-white/[0.05]',
                        )}
                    >
                        {cat}
                        <span className={cn(
                            'tabular-nums text-[10px]',
                            isActive ? 'text-neutral-400' : 'text-neutral-600',
                        )}>
                            {count}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
