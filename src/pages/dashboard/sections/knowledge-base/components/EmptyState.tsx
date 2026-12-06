/**
 * EmptyState — centered icon + title + subtitle + optional action.
 * Shared placeholder used by the Knowledge Base for its empty / no-match views.
 */
import type { ReactNode } from 'react';

export function EmptyState({
    icon, title, subtitle, action,
}: {
    icon: ReactNode; title: string; subtitle: string; action?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center justify-center text-center py-20 px-4">
            <div className="p-4 rounded-2xl bg-white/[0.03] text-neutral-500 mb-4">{icon}</div>
            <h3 className="text-sm font-semibold text-neutral-200">{title}</h3>
            <p className="text-[12px] text-neutral-500 mt-1 max-w-sm">{subtitle}</p>
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}
