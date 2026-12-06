/**
 * Help Center · HelpSidebar
 * ─────────────────────────────────────────────────────────────────────────
 * Section navigation with search filtering. Available docs are clickable
 * with a golden active state; planned docs show a "Soon" pill and stay
 * disabled. Renders inline on desktop and as a slide-in drawer on mobile.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { Link, useParams } from 'react-router-dom';
import { ChevronDown, Search, Lock, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { HELP_CATEGORIES, HELP_DOCS } from '@/documents/registry';
import { cn } from '@/utils/cn';

function NavList({ onNavigate }: { onNavigate?: () => void }) {
    const { slug } = useParams<{ slug: string }>();
    const activeSlug = slug || 'index';
    const [query, setQuery] = useState('');
    const navRef = useRef<HTMLElement>(null);
    const activeCategory = useMemo(
        () => HELP_DOCS.find(doc => doc.slug === activeSlug)?.category ?? 'getting-started',
        [activeSlug]
    );
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
        () => new Set([activeCategory])
    );

    useEffect(() => {
        setExpandedCategories(current => new Set(current).add(activeCategory));
    }, [activeCategory]);

    useEffect(() => {
        const nav = navRef.current;
        if (!nav) return;

        const containWheel = (event: WheelEvent) => {
            if (nav.scrollHeight <= nav.clientHeight) return;
            const atTop = nav.scrollTop <= 0 && event.deltaY < 0;
            const atBottom = Math.ceil(nav.scrollTop + nav.clientHeight) >= nav.scrollHeight
                && event.deltaY > 0;
            event.stopPropagation();
            if (atTop || atBottom) event.preventDefault();
        };

        nav.addEventListener('wheel', containWheel, { passive: false });
        return () => nav.removeEventListener('wheel', containWheel);
    }, []);

    const q = query.trim().toLowerCase();
    const docs = q
        ? HELP_DOCS.filter(d =>
            d.title.toLowerCase().includes(q) || d.description.toLowerCase().includes(q))
        : HELP_DOCS;
    const groups = HELP_CATEGORIES
        .map(category => ({
            ...category,
            docs: docs.filter(doc => doc.category === category.id),
        }))
        .filter(group => group.docs.length > 0);

    return (
        <div className="flex h-full min-h-0 flex-col">
            {/* Search */}
            <div className="relative z-10 shrink-0 pb-4 bg-[#1a1b23]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search docs…"
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#202128] border border-white/[0.08] text-sm text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/40 transition-colors"
                />
            </div>

            <nav
                ref={navRef}
                className="min-h-0 flex-1 overflow-y-auto overscroll-none space-y-5 pr-1 [scrollbar-gutter:stable]"
            >
                {groups.map((group) => (
                    <div key={group.id}>
                        <button
                            type="button"
                            aria-expanded={Boolean(q) || expandedCategories.has(group.id)}
                            onClick={() => setExpandedCategories(current => {
                                const next = new Set(current);
                                if (next.has(group.id)) next.delete(group.id);
                                else next.add(group.id);
                                return next;
                            })}
                            className="group/category flex w-full items-center gap-2 rounded-lg px-2 py-1.5 mb-1 text-left transition-colors hover:bg-white/[0.035] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/60"
                        >
                            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                                {group.label}
                            </span>
                            <span className="h-px flex-1 bg-white/[0.06]" />
                            <span className="text-[9px] font-mono text-zinc-600">{group.docs.length}</span>
                            <ChevronDown className={cn(
                                'h-3 w-3 text-zinc-600 transition-transform duration-200 group-hover/category:text-zinc-400',
                                (q || expandedCategories.has(group.id)) && 'rotate-180'
                            )} />
                        </button>
                        {(q || expandedCategories.has(group.id)) && (
                        <div className="space-y-1 border-l border-white/[0.05] ml-2 pl-1">
                {group.docs.map((doc) => {
                    const Icon = doc.icon;
                    const isActive = doc.slug === activeSlug;
                    const isPlanned = doc.status === 'planned';

                    if (isPlanned) {
                        return (
                            <div
                                key={doc.slug}
                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg opacity-45 cursor-not-allowed select-none"
                            >
                                <Icon className="w-4 h-4 text-zinc-500 shrink-0" />
                                <span className="text-sm text-zinc-400 flex-1 truncate">{doc.shortTitle}</span>
                                <span className="flex items-center gap-1 text-[10px] font-medium text-zinc-500 bg-white/[0.05] border border-white/[0.06] rounded-full px-2 py-0.5">
                                    <Lock className="w-2.5 h-2.5" /> Soon
                                </span>
                            </div>
                        );
                    }

                    return (
                        <Link
                            key={doc.slug}
                            to={`/help/${doc.slug}`}
                            onClick={onNavigate}
                            className={cn(
                                'group flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all',
                                isActive
                                    ? 'bg-gradient-to-r from-amber-500/15 to-amber-500/[0.03] border border-amber-500/25 shadow-[0_2px_20px_-4px_rgba(197,160,48,0.15)]'
                                    : 'border border-transparent hover:bg-white/[0.04]'
                            )}
                        >
                            <Icon className={cn(
                                'w-4 h-4 shrink-0 transition-colors',
                                isActive ? 'text-amber-400' : 'text-zinc-500 group-hover:text-zinc-300'
                            )} />
                            <span className={cn(
                                'text-sm flex-1 truncate transition-colors',
                                isActive ? 'text-amber-100 font-medium' : 'text-zinc-400 group-hover:text-zinc-200'
                            )}>
                                {doc.shortTitle}
                            </span>
                            <span className={cn(
                                'text-[10px] font-mono transition-colors',
                                isActive ? 'text-amber-400/80' : 'text-zinc-600'
                            )}>
                                {doc.number}
                            </span>
                        </Link>
                    );
                })}
                        </div>
                        )}
                    </div>
                ))}
                {docs.length === 0 && (
                    <div className="px-3 py-6 text-center text-sm text-zinc-500">No results for "{query}"</div>
                )}
            </nav>
        </div>
    );
}

interface HelpSidebarProps {
    /** Mobile drawer visibility (ignored on desktop, where it's always shown) */
    mobileOpen: boolean;
    onMobileClose: () => void;
}

export default function HelpSidebar({ mobileOpen, onMobileClose }: HelpSidebarProps) {
    return (
        <>
            {/* Desktop — sticky inline column */}
            <aside className="hidden lg:block w-[224px] xl:w-[264px] shrink-0">
                <div className="sticky top-20 flex h-[calc(100vh-6rem)] min-h-0 flex-col overflow-hidden">
                    <NavList />
                </div>
            </aside>

            {/* Mobile — slide-in drawer */}
            <AnimatePresence>
                {mobileOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={onMobileClose}
                            className="fixed inset-0 bg-black/80 z-40 lg:hidden"
                        />
                        <motion.aside
                            initial={{ x: -300 }}
                            animate={{ x: 0 }}
                            exit={{ x: -300 }}
                            transition={{ type: 'tween', duration: 0.22 }}
                            className="fixed left-0 top-0 bottom-0 w-[280px] bg-[#16171d] border-r border-white/[0.08] z-50 p-4 lg:hidden"
                        >
                            <div className="flex items-center justify-between mb-4">
                                <span className="text-sm font-semibold text-zinc-200">Documentation</span>
                                <button
                                    onClick={onMobileClose}
                                    className="p-1.5 rounded-lg hover:bg-white/[0.06] text-zinc-400"
                                    aria-label="Close navigation"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="h-[calc(100%-3rem)] min-h-0 overflow-hidden">
                                <NavList onNavigate={onMobileClose} />
                            </div>
                        </motion.aside>
                    </>
                )}
            </AnimatePresence>
        </>
    );
}
