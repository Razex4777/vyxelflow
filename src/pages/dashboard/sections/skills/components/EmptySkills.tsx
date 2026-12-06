/**
 * EmptySkills.tsx
 * Empty state shown when no skills match the selected category.
 */

import { Sparkles } from 'lucide-react';
import type { CategoryFilter } from '../types';

export function EmptySkills({ category }: { category: CategoryFilter }) {
    return (
        <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] flex items-center justify-center mb-4">
                <Sparkles className="w-5 h-5 text-neutral-600" />
            </div>
            <p className="text-sm font-medium text-neutral-400">
                No skills in &ldquo;{category}&rdquo;
            </p>
            <p className="text-xs text-neutral-600 mt-1">
                New skills will appear here as they are added.
            </p>
        </div>
    );
}
