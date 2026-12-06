/**
 * MentionChips — selected @-mentions rendered inline in the composer
 * (next to the skill chip) and, via `MentionRefsCard`, inside a sent user
 * bubble. Themed per mention kind, removable while composing.
 */

import { memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import { MENTION_THEMES } from './registry';
import type { MentionItem, MentionRef } from './types';

interface MentionChipsProps {
  mentions: MentionItem[];
  onRemove: (item: MentionItem) => void;
}

/** Editable chips inside the composer input. */
export const MentionChips = memo(function MentionChips({ mentions, onRemove }: MentionChipsProps) {
  return (
    <AnimatePresence>
      {mentions.map((item) => {
        const theme = MENTION_THEMES[item.kind];
        const Icon = theme.icon;
        return (
          <motion.div
            key={`${item.kind}-${item.id}`}
            initial={{ opacity: 0, scale: 0.9, width: 0 }}
            animate={{ opacity: 1, scale: 1, width: 'auto' }}
            exit={{ opacity: 0, scale: 0.9, width: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className={cn(
              'flex items-center gap-1.5 px-2 py-0.5 ml-1 mt-1 mb-1 rounded-md border text-xs font-medium select-none whitespace-nowrap overflow-hidden',
              theme.bg, theme.border,
            )}
          >
            <Icon className={cn('w-3 h-3 shrink-0', theme.text)} />
            <span className="text-zinc-200 max-w-[140px] truncate">@{item.title}</span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRemove(item); }}
              className="ml-0.5 text-zinc-500 hover:text-zinc-200 transition-colors shrink-0"
              aria-label={`Remove mention ${item.title}`}
            >
              <X className="w-3 h-3" />
            </button>
          </motion.div>
        );
      })}
    </AnimatePresence>
  );
});

interface MentionRefsCardProps {
  mentions: MentionRef[];
}

/** Read-only chips rendered inside a sent user bubble (parsed from content). */
export const MentionRefsCard = memo(function MentionRefsCard({ mentions }: MentionRefsCardProps) {
  if (mentions.length === 0) return null;
  return (
    <div className="px-2.5 pt-2.5">
      <div className="flex flex-wrap gap-1.5">
        {mentions.map((ref, i) => {
          const theme = MENTION_THEMES[ref.kind];
          const Icon = theme.icon;
          return (
            <span
              key={`${ref.kind}-${i}`}
              className={cn(
                'group relative inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium bg-black/25',
                theme.border,
              )}
            >
              <Icon className={cn('w-3 h-3 shrink-0', theme.text)} />
              <span className={cn('text-[9px] font-bold uppercase tracking-wider', theme.text)}>
                {theme.label}
              </span>
              <span className="text-white/85 max-w-[180px] truncate">{ref.title}</span>
              <span className="kb-tooltip kb-tooltip-top">{`${theme.label}: ${ref.title}`}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
});
