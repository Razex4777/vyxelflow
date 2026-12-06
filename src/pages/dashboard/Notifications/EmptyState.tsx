/**
 * EmptyState — Clean empty state, no blur, no glassmorphism
 */

import { BellOff } from 'lucide-react';

export function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1e1f26] to-[#16171c] border border-white/[0.06] mb-6">
        <BellOff className="h-7 w-7 text-neutral-500" />
      </div>
      <h3 className="text-lg font-bold text-white tracking-tight">
        All caught up!
      </h3>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-neutral-500">
        No new notifications. We'll let you know when something important happens.
      </p>
    </div>
  );
}
