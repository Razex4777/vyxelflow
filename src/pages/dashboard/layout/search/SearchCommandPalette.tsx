import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, ArrowRight, CornerDownLeft,
  LayoutGrid, Brain, FileText,
  Workflow, Settings, BarChart3, Sparkles, Globe,
} from 'lucide-react';
import { cn } from '../../../../utils/cn';
import { useNavigate } from 'react-router-dom';
import { buildSearchIndex, searchItems, groupResults, mcpProvidersToSearchItems } from './searchIndex';
import type { SearchItem, SearchCategory } from './types';
import { fetchMcpProviders } from '../../../../supabase/edge_mcp';

const CATEGORY_ICONS: Record<SearchCategory, typeof LayoutGrid> = {
  navigation: LayoutGrid,
  skills: Brain,
  protocols: FileText,
  studio: Sparkles,
  tools: Workflow,
  settings: Settings,
  insights: BarChart3,
  gateway: Globe,
};

const CATEGORY_COLORS: Record<SearchCategory, string> = {
  navigation: 'text-blue-400',
  skills: 'text-amber-400',
  protocols: 'text-violet-400',
  studio: 'text-orange-400',
  tools: 'text-emerald-400',
  settings: 'text-neutral-400',
  insights: 'text-sky-400',
  gateway: 'text-teal-400',
};

const CATEGORY_DOT: Record<SearchCategory, string> = {
  navigation: 'bg-blue-400',
  skills: 'bg-amber-400',
  protocols: 'bg-violet-400',
  studio: 'bg-orange-400',
  tools: 'bg-emerald-400',
  settings: 'bg-neutral-400',
  insights: 'bg-sky-400',
  gateway: 'bg-teal-400',
};

const FILTER_TABS: { category: SearchCategory | 'all'; label: string; icon: typeof LayoutGrid }[] = [
  { category: 'all', label: 'All', icon: Search },
  { category: 'navigation', label: 'Pages', icon: LayoutGrid },
  { category: 'insights', label: 'Insights', icon: BarChart3 },
  { category: 'skills', label: 'Skills', icon: Brain },
  { category: 'protocols', label: 'Protocols', icon: FileText },
  { category: 'studio', label: 'Studio', icon: Sparkles },
  { category: 'tools', label: 'Tools', icon: Workflow },
  { category: 'settings', label: 'Settings', icon: Settings },
  { category: 'gateway', label: 'Gateway', icon: Globe },
];

interface SearchCommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export const SearchCommandPalette = ({ open, onClose }: SearchCommandPaletteProps) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeFilter, setActiveFilter] = useState<SearchCategory | 'all'>('all');
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const [allItems, setAllItems] = useState<SearchItem[]>(() => buildSearchIndex());

  // Load MCP providers dynamically and merge into search index
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const providers = await fetchMcpProviders();
        if (cancelled || !providers.length) return;
        const providerItems = mcpProvidersToSearchItems(providers);
        setAllItems(prev => {
          const existingIds = new Set(prev.map(i => i.id));
          const newItems = providerItems.filter(i => !existingIds.has(i.id));
          return newItems.length ? [...prev, ...newItems] : prev;
        });
      } catch { /* MCP providers unavailable — static index still works */ }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { setMounted(true); }, []);

  // Reset on open
  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setActiveFilter('all');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // Keyboard: escape to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  const MAX_RESULTS = 20;
  const MAX_PER_GROUP = 5;

  const filtered = useMemo(() => {
    const base = activeFilter === 'all'
      ? allItems
      : allItems.filter(i => i.category === activeFilter);
    return query.trim() ? searchItems(query, base) : base;
  }, [query, activeFilter, allItems]);

  const groups = useMemo(() => {
    const rawGroups = groupResults(filtered);
    // Single category → show up to MAX_RESULTS from that group (ignore per-group cap)
    if (rawGroups.length === 1) {
      const items = rawGroups[0].items.slice(0, MAX_RESULTS);
      return items.length ? [{ ...rawGroups[0], items }] : [];
    }
    // Multiple categories → cap each group, then flatten to overall limit
    const capped = rawGroups.map(g => ({ ...g, items: g.items.slice(0, MAX_PER_GROUP) })).filter(g => g.items.length > 0);
    const total = capped.flatMap(g => g.items);
    if (total.length <= MAX_RESULTS) return capped;
    let count = 0;
    return capped.map(g => {
      const take = Math.min(g.items.length, MAX_RESULTS - count);
      count += take;
      return { ...g, items: g.items.slice(0, take) };
    }).filter(g => g.items.length > 0);
  }, [filtered]);

  const flatItems = useMemo(() => groups.flatMap(g => g.items), [groups]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, activeFilter]);

  const selectItem = useCallback((item: SearchItem) => {
    if (item.disabled) return;
    navigate(item.path);
    onClose();
  }, [navigate, onClose]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatItems.length === 0) return;
      setActiveIndex(i => Math.min(i + 1, flatItems.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatItems.length === 0) return;
      setActiveIndex(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && flatItems[activeIndex]) {
      e.preventDefault();
      selectItem(flatItems[activeIndex]);
    }
  }, [flatItems, activeIndex, selectItem]);

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.querySelector('[data-active="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[200] flex items-start justify-center pt-[12vh] sm:pt-[15vh] px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          {/* Backdrop */}
          <motion.div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />

          {/* Palette */}
          <motion.div
            className="relative w-full max-w-[620px] rounded-2xl border border-white/[0.08] bg-[#12131a]/95 backdrop-blur-xl shadow-2xl shadow-black/60 overflow-hidden"
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ type: 'spring', duration: 0.25, bounce: 0 }}
            onKeyDown={handleKeyDown}
          >
            {/* ── Search Input ── */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.06]">
              <Search className="w-[18px] h-[18px] text-[#c5f04a] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search pages, skills, protocols, tools..."
                className="flex-1 bg-transparent text-white text-[15px] placeholder:text-neutral-500 outline-none"
              />
              <kbd className="hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.06] text-[10px] text-neutral-500 font-mono">
                ESC
              </kbd>
            </div>

            {/* ── Filter Tabs ── */}
            <div className="flex items-center gap-1 px-3 py-2 border-b border-white/[0.04] overflow-x-auto scrollbar-none">
              {FILTER_TABS.map(tab => {
                const isActive = activeFilter === tab.category;
                return (
                  <button
                    key={tab.category}
                    onClick={() => setActiveFilter(tab.category)}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap transition-all duration-200',
                      isActive
                        ? 'bg-[#c5f04a]/[0.1] text-[#c5f04a] border border-[#c5f04a]/20'
                        : 'text-neutral-500 hover:text-neutral-300 hover:bg-white/[0.04] border border-transparent'
                    )}
                  >
                    <tab.icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* ── Results ── */}
            <div
              ref={listRef}
              className="max-h-[380px] overflow-y-auto overscroll-contain py-2 px-1.5 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent"
            >
              {flatItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-neutral-500">
                  <Search className="w-8 h-8 mb-3 opacity-40" />
                  <p className="text-sm font-medium">No results found</p>
                  <p className="text-xs mt-1 text-neutral-600">Try a different search term or filter</p>
                </div>
              ) : (
                groups.map(group => {
                  const GroupIcon = CATEGORY_ICONS[group.category];
                  const groupColor = CATEGORY_COLORS[group.category];
                  const groupDot = CATEGORY_DOT[group.category];
                  const globalBaseIdx = groups
                    .filter(g => g.category !== group.category)
                    .filter(g => groups.indexOf(g) < groups.indexOf(group))
                    .reduce((acc, g) => acc + g.items.length, 0);

                  return (
                    <div key={group.category} className="mb-1 last:mb-0">
                      {/* Group Header */}
                      <div className="flex items-center gap-2 px-3 py-1.5">
                        <div className={cn('w-1.5 h-1.5 rounded-full', groupDot)} />
                        <GroupIcon className={cn('w-3.5 h-3.5', groupColor)} />
                        <span className={cn('text-[11px] font-semibold uppercase tracking-wider', groupColor)}>
                          {group.label}
                        </span>
                        <span className="text-[10px] text-neutral-600 ml-auto">
                          {group.items.length}
                        </span>
                      </div>

                      {/* Group Items */}
                      {group.items.map((item, i) => {
                        const flatIdx = globalBaseIdx + i;
                        const isActive = flatIdx === activeIndex;
                        const Icon = item.icon;

                        return (
                          <motion.button
                            key={item.id}
                            data-active={isActive}
                            onClick={() => selectItem(item)}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            className={cn(
                              'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-150 group',
                              isActive
                                ? 'bg-white/[0.06] shadow-[0_0_20px_rgba(197,240,74,0.03)]'
                                : 'hover:bg-white/[0.03]',
                              item.disabled && 'opacity-40 pointer-events-none'
                            )}
                            layout
                          >
                            {/* Icon */}
                            <div className={cn(
                              'flex items-center justify-center w-8 h-8 rounded-lg shrink-0 transition-colors duration-150',
                              isActive
                                ? 'bg-[#c5f04a]/[0.1] border border-[#c5f04a]/20'
                                : 'bg-white/[0.04] border border-white/[0.05]'
                            )}>
                              <Icon className={cn(
                                'w-4 h-4 transition-colors duration-150',
                                isActive ? 'text-[#c5f04a]' : 'text-neutral-400'
                              )} />
                            </div>

                            {/* Text */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={cn(
                                  'text-[13px] font-medium truncate transition-colors',
                                  isActive ? 'text-white' : 'text-neutral-300'
                                )}>
                                  {item.title}
                                </span>
                                {item.badge && (
                                  <span className={cn(
                                    'px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider',
                                    item.badge === 'New'
                                      ? 'bg-[#c5f04a]/10 text-[#c5f04a]'
                                      : item.badge === 'Soon'
                                        ? 'bg-white/[0.05] text-neutral-500'
                                        : 'bg-white/[0.05] text-neutral-400'
                                  )}>
                                    {item.badge}
                                  </span>
                                )}
                              </div>
                              {item.description && (
                                <p className={cn(
                                  'text-[11px] truncate mt-0.5 transition-colors',
                                  isActive ? 'text-neutral-400' : 'text-neutral-600'
                                )}>
                                  {item.description}
                                </p>
                              )}
                            </div>

                            {/* Arrow / Shortcut */}
                            <div className={cn(
                              'flex items-center shrink-0 transition-all duration-150',
                              isActive ? 'opacity-100' : 'opacity-0'
                            )}>
                              <CornerDownLeft className="w-3.5 h-3.5 text-[#c5f04a]/60" />
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>

            {/* ── Footer ── */}
            <div className="flex items-center justify-between px-4 py-2.5 border-t border-white/[0.04] bg-white/[0.01]">
              <div className="flex items-center gap-3 text-[10px] text-neutral-600">
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 rounded bg-white/[0.05] border border-white/[0.06] font-mono">↑↓</kbd>
                  navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 rounded bg-white/[0.05] border border-white/[0.06] font-mono">↵</kbd>
                  select
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 rounded bg-white/[0.05] border border-white/[0.06] font-mono">esc</kbd>
                  close
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-neutral-600">
                <ArrowRight className="w-3 h-3" />
                <span>{flatItems.length} result{flatItems.length !== 1 ? 's' : ''}</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
