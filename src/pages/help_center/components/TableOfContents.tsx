/**
 * Help Center · TableOfContents
 * ─────────────────────────────────────────────────────────────────────────
 * "On this page" rail (desktop screens). Extracts `##` headings from the raw
 * markdown and scroll-spies the active one via IntersectionObserver.
 */

import { useEffect, useMemo, useState } from 'react';
import { List } from 'lucide-react';
import { headingId } from './DocMarkdown';
import { cn } from '@/utils/cn';

interface TocEntry {
    id: string;
    label: string;
}

/** Pull `## ` headings out of raw markdown (skips code fences). */
function extractHeadings(md: string): TocEntry[] {
    const entries: TocEntry[] = [];
    let inFence = false;
    for (const line of md.split(/\r?\n/)) {
        if (line.trimStart().startsWith('```')) { inFence = !inFence; continue; }
        if (inFence) continue;
        const m = /^##\s+(.+)$/.exec(line);
        if (!m) continue;
        const label = m[1].replace(/[#*`]/g, '').trim();
        entries.push({ id: headingId(label), label });
    }
    return entries;
}

export default function TableOfContents({ md }: { md: string }) {
    const entries = useMemo(() => extractHeadings(md), [md]);
    const [activeId, setActiveId] = useState<string>('');

    useEffect(() => {
        if (!entries.length) return;
        const observer = new IntersectionObserver(
            (observed) => {
                for (const entry of observed) {
                    if (entry.isIntersecting) { setActiveId(entry.target.id); break; }
                }
            },
            { rootMargin: '-80px 0px -70% 0px', threshold: 0 }
        );
        for (const { id } of entries) {
            const el = document.getElementById(id);
            if (el) observer.observe(el);
        }
        return () => observer.disconnect();
    }, [entries]);

    if (entries.length === 0) return null;

    return (
        <aside className="hidden lg:block w-[176px] xl:w-[220px] shrink-0">
            <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-3">
                    <List className="w-3.5 h-3.5" />
                    On this page
                </div>
                <nav className="space-y-0.5 border-l border-white/[0.08]">
                    {entries.map(({ id, label }) => (
                        <a
                            key={id}
                            href={`#${id}`}
                            onClick={(e) => {
                                e.preventDefault();
                                document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className={cn(
                                'block pl-3.5 -ml-px py-1.5 text-[12.5px] leading-5 border-l transition-colors truncate',
                                activeId === id
                                    ? 'border-amber-400 text-amber-300 font-medium'
                                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                            )}
                            title={label}
                        >
                            {label}
                        </a>
                    ))}
                </nav>
            </div>
        </aside>
    );
}
