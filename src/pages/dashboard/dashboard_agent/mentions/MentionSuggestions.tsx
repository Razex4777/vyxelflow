/**
 * MentionSuggestions — the @-mention autocomplete popover
 * ─────────────────────────────────────────────────────────────────────────
 * Two-stage flow:
 *   `@`        → category picker (Conversations / Knowledge Base / Posts /
 *                Tickets / Questions), filterable by name.
 *   `@kb:` …   → scoped results for that kind — the 5 most recent, filtered
 *                live by whatever is typed after the colon.
 * Full keyboard navigation, match highlighting, loading shimmer and themed
 * icon tiles. Mirrors the SkillSuggestions aesthetic so `/` and `@` feel
 * like siblings.
 */

import { memo, useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'framer-motion';
import { AtSign, X, SearchX, ChevronRight } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import { MENTION_PROVIDERS, MENTION_THEMES, MENTION_TOKENS, DIRECTIVE_ITEMS, isDirectiveKind, filterMentionItems } from './registry';
import type { MentionTrigger } from './useMentions';
import type { MentionItem, MentionKind } from './types';

/** "shows last 5 results" — providers list newest-first, so slice(0, 5) = the latest. */
const MAX_RESULTS = 5;

interface MentionSuggestionsProps {
  trigger: MentionTrigger;
  items: MentionItem[];
  isLoading: boolean;
  onSelect: (item: MentionItem) => void;
  onSelectKind: (kind: MentionKind) => void;
  onClose: () => void;
}

function highlightMatch(text: string, filter: string) {
  if (!filter.trim()) return text;
  const index = text.toLowerCase().indexOf(filter.toLowerCase());
  if (index === -1) return text;
  return (
    <>
      {text.slice(0, index)}
      <span className="text-white font-semibold">{text.slice(index, index + filter.length)}</span>
      {text.slice(index + filter.length)}
    </>
  );
}

/** Item avatar or themed icon tile. */
function ItemVisual({ item, isSelected }: { item: MentionItem; isSelected: boolean }) {
  const theme = MENTION_THEMES[item.kind];
  const Icon = theme.icon;
  if (item.avatarUrl) {
    return (
      <img
        src={item.avatarUrl}
        alt=""
        className="w-7 h-7 rounded-lg object-cover shrink-0 border border-white/[0.08]"
        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
      />
    );
  }
  return (
    <div className={cn(
      'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors',
      theme.bg, theme.border, isSelected && 'brightness-125',
    )}>
      <Icon className={cn('w-3.5 h-3.5', theme.text)} />
    </div>
  );
}

export const MentionSuggestions = memo(function MentionSuggestions({
  trigger,
  items,
  isLoading,
  onSelect,
  onSelectKind,
  onClose,
}: MentionSuggestionsProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const isCategoryStage = trigger.kind === null;

  // ── Stage 1: categories, filterable by label/token ──
  const categories = useMemo(() => {
    if (!isCategoryStage) return [];
    const q = trigger.query.trim().toLowerCase();
    return MENTION_PROVIDERS
      .map((p) => ({
        kind: p.kind,
        theme: MENTION_THEMES[p.kind],
        token: MENTION_TOKENS[p.kind],
        count: items.filter((i) => i.kind === p.kind).length,
      }))
      .filter((c) =>
        !q ||
        c.theme.label.toLowerCase().includes(q) ||
        c.token.startsWith(q) ||
        c.kind.startsWith(q),
      );
  }, [isCategoryStage, trigger.query, items]);

  // ── Stage 2: scoped items — filter within the kind, keep the 5 most recent ──
  const results = useMemo(() => {
    if (isCategoryStage) return [];
    const scoped = items.filter((i) => i.kind === trigger.kind);
    return filterMentionItems(scoped, trigger.query).slice(0, MAX_RESULTS);
  }, [isCategoryStage, items, trigger.kind, trigger.query]);

  const navLength = isCategoryStage ? categories.length : results.length;

  useEffect(() => setSelectedIndex(0), [trigger.kind, trigger.query, items]);

  // Keyboard nav — window-level, exactly like SkillSuggestions. The textarea
  // preventDefaults these keys while the popover is open so nothing double-fires.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => (prev < navLength - 1 ? prev + 1 : 0));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : navLength - 1));
          break;
        case 'Enter':
          e.preventDefault();
          if (isCategoryStage && categories[selectedIndex]) {
            onSelectKind(categories[selectedIndex].kind);
          } else if (!isCategoryStage && results[selectedIndex]) {
            onSelect(results[selectedIndex]);
          }
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCategoryStage, categories, results, selectedIndex, navLength, onSelect, onSelectKind, onClose]);

  useEffect(() => {
    itemRefs.current.get(selectedIndex)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selectedIndex]);

  const activeTheme = trigger.kind ? MENTION_THEMES[trigger.kind] : null;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: 5 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className="absolute bottom-full left-0 right-0 mb-2 z-50"
    >
      <div className="bg-[#111113] border border-white/[0.08] rounded-xl shadow-2xl overflow-hidden">
        {/* Header — shows the active scope once a category is picked */}
        <div className="px-3 py-2.5 border-b border-white/[0.04] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium tracking-wide">
            {activeTheme ? (
              <>
                <activeTheme.icon className={cn('w-3.5 h-3.5', activeTheme.text)} />
                <span className={activeTheme.text}>{activeTheme.label}s</span>
                <span className="text-zinc-600">·</span>
                <span>{trigger.query ? `matching "${trigger.query}"` : `last ${MAX_RESULTS}`}</span>
              </>
            ) : (
              <>
                <AtSign className="w-3.5 h-3.5 text-[#c8f534]" />
                <span>Mention — pick a source</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-white/[0.06] text-zinc-500 hover:text-zinc-300 transition-colors"
            aria-label="Close mentions"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[300px] overflow-y-auto scrollbar-thin">
          {isCategoryStage ? (
            categories.length === 0 ? (
              <div className="px-4 py-6 text-center text-zinc-500 text-sm">
                No source matches "{trigger.query}"
              </div>
            ) : (
              <div className="py-1.5">
                {categories.map((cat, index) => {
                  const isSelected = index === selectedIndex;
                  const Icon = cat.theme.icon;
                  return (
                    <div
                      key={cat.kind}
                      ref={(el) => { if (el) itemRefs.current.set(index, el); }}
                      onClick={() => onSelectKind(cat.kind)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2.5 mx-1.5 rounded-lg cursor-pointer transition-colors duration-150',
                        isSelected ? 'bg-zinc-800 text-white' : 'hover:bg-zinc-800/60 text-zinc-300',
                      )}
                    >
                      <div className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-all',
                        cat.theme.bg, cat.theme.border, isSelected && 'brightness-125 scale-105',
                      )}>
                        <Icon className={cn('w-4 h-4', cat.theme.text)} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={cn('text-[13px] font-medium', isSelected ? 'text-white' : 'text-zinc-200')}>
                            {highlightMatch(cat.theme.label, trigger.query)}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500 bg-zinc-800/50 px-1.5 py-0.5 rounded border border-zinc-700/50 tracking-wide">
                            @{cat.token}{isDirectiveKind(cat.kind) ? '' : ':'}
                          </span>
                        </div>
                        <p className={cn('text-[11px] mt-0.5', isSelected ? 'text-zinc-400' : 'text-zinc-500')}>
                          {isDirectiveKind(cat.kind)
                            ? (DIRECTIVE_ITEMS[cat.kind]?.subtitle ?? 'Attach')
                            : isLoading ? 'Loading…' : `${cat.count} available`}
                        </p>
                      </div>
                      <ChevronRight className={cn('w-3.5 h-3.5 shrink-0 transition-transform', isSelected ? 'text-zinc-300 translate-x-0.5' : 'text-zinc-600')} />
                    </div>
                  );
                })}
              </div>
            )
          ) : isLoading ? (
            /* Loading shimmer rows */
            <div className="py-2 px-3 space-y-2" aria-label="Loading mentions">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 animate-pulse" style={{ animationDelay: `${i * 120}ms` }}>
                  <div className="w-7 h-7 rounded-lg bg-white/[0.05]" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-2.5 rounded bg-white/[0.06]" style={{ width: `${65 - i * 10}%` }} />
                    <div className="h-2 rounded bg-white/[0.04]" style={{ width: `${40 - i * 5}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-8 text-center text-zinc-500 text-sm">
              <div className="flex flex-col items-center gap-2">
                <SearchX className="w-5 h-5 opacity-40" />
                <p>No {activeTheme?.label.toLowerCase()} found{trigger.query ? ` for "${trigger.query}"` : ''}</p>
                <p className="text-xs text-zinc-600">Try a different search term</p>
              </div>
            </div>
          ) : (
            <div className="py-1.5">
              {results.map((item, index) => {
                const isSelected = index === selectedIndex;
                const theme = MENTION_THEMES[item.kind];
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    ref={(el) => { if (el) itemRefs.current.set(index, el); }}
                    onClick={() => onSelect(item)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={cn(
                      'flex items-center gap-2.5 px-3 py-2 mx-1.5 rounded-lg cursor-pointer transition-colors duration-150',
                      isSelected ? 'bg-zinc-800 text-white' : 'hover:bg-zinc-800/60 text-zinc-300',
                    )}
                  >
                    <ItemVisual item={item} isSelected={isSelected} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={cn('text-[13px] font-medium truncate', isSelected ? 'text-white' : 'text-zinc-200')}>
                          {highlightMatch(item.title, trigger.query)}
                        </span>
                        {item.meta && (
                          <span className={cn(
                            'text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded border leading-none ml-auto shrink-0',
                            theme.bg, theme.border, theme.text,
                          )}>
                            {item.meta}
                          </span>
                        )}
                      </div>
                      {item.subtitle && (
                        <p className={cn('text-[11px] truncate mt-0.5', isSelected ? 'text-zinc-400' : 'text-zinc-500')}>
                          {highlightMatch(item.subtitle, trigger.query)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer hints */}
        <div className="px-3 py-2 border-t border-white/[0.06] flex items-center gap-4 text-[10px] text-zinc-600">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">↑</kbd>
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">↓</kbd>
            <span>Navigate</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">↵</kbd>
            <span>{isCategoryStage ? 'Open' : 'Attach'}</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">esc</kbd>
            <span>Close</span>
          </span>
        </div>
      </div>
    </motion.div>
  );
});
