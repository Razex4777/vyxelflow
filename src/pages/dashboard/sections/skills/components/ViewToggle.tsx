/**
 * ViewToggle.tsx
 * Toggle between "Library" (platform/public) and "Custom" (user-uploaded) views.
 * Pill-style segmented control.
 */

import { BookOpen, FolderOpen } from 'lucide-react';
import { cn } from '../../../../../utils/cn';

export type SkillView = 'library' | 'custom';

interface ViewToggleProps {
    active: SkillView;
    onChange: (view: SkillView) => void;
    customCount: number;
}

export function ViewToggle({ active, onChange, customCount }: ViewToggleProps) {
    return (
        <div className="inline-flex items-center bg-white/[0.04] rounded-xl p-0.5 border border-white/[0.06]">
            <ToggleButton
                isActive={active === 'library'}
                onClick={() => onChange('library')}
                icon={<BookOpen className="w-3.5 h-3.5" />}
                label="Library"
            />
            <ToggleButton
                isActive={active === 'custom'}
                onClick={() => onChange('custom')}
                icon={<FolderOpen className="w-3.5 h-3.5" />}
                label="Custom"
                count={customCount}
            />
        </div>
    );
}

function ToggleButton({
    isActive,
    onClick,
    icon,
    label,
    count,
}: {
    isActive: boolean;
    onClick: () => void;
    icon: React.ReactNode;
    label: string;
    count?: number;
}) {
    return (
        <button
            onClick={onClick}
            className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150',
                isActive
                    ? 'bg-white/[0.10] text-white shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-300',
            )}
        >
            {icon}
            {label}
            {count !== undefined && count > 0 && (
                <span className={cn(
                    'ml-0.5 tabular-nums text-[10px]',
                    isActive ? 'text-neutral-400' : 'text-neutral-600',
                )}>
                    {count}
                </span>
            )}
        </button>
    );
}
