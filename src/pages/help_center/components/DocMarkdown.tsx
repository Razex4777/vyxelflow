/**
 * Help Center · DocMarkdown
 * ─────────────────────────────────────────────────────────────────────────
 * Renders a help document's markdown with the dashboard design language:
 * dark solid surfaces (#1a1b23 family), golden-amber accents, zinc text.
 * Headings receive stable ids so the TableOfContents can scroll-spy them.
 */

import { ReactNode, isValidElement, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useNavigate, useLocation } from 'react-router-dom';
import { getSlugByFile } from '@/documents/registry';

/** Flatten a React children tree into plain text (for heading ids). */
function childrenToText(children: ReactNode): string {
    if (children == null) return '';
    if (typeof children === 'string' || typeof children === 'number') return String(children);
    if (Array.isArray(children)) return children.map(childrenToText).join('');
    if (isValidElement(children)) return childrenToText(children.props.children);
    return '';
}

/** Turn a heading's text into a stable anchor id (emoji/punctuation stripped). */
export function headingId(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .trim()
        .replace(/\s+/g, '-');
}

/**
 * Returns a deduplicating wrapper around headingId.
 * First occurrence keeps the base slug; subsequent ones get -1, -2, etc.
 * The collision map is scoped to the wrapper instance (one per render).
 */
function createHeadingIdTracker() {
    const counts = new Map<string, number>();
    return (text: string): string => {
        const base = headingId(text);
        const prev = counts.get(base) ?? 0;
        counts.set(base, prev + 1);
        return prev === 0 ? base : `${base}-${prev}`;
    };
}

/** Golden inline emphasis for `code`-style tokens inside prose. */
const InlineCode = ({ children }: { children?: ReactNode }) => (
    <code className="px-1.5 py-0.5 rounded-md bg-[#26272f] border border-white/[0.08] text-amber-300 text-[0.85em] font-mono">
        {children}
    </code>
);

export default function DocMarkdown({ md }: { md: string }) {
    const navigate = useNavigate();
    const location = useLocation();
    // Reset collision tracker each render so heading ids stay stable per document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const uniqueHeadingId = useMemo(() => createHeadingIdTracker(), [md]);

    return (
        <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
                h1: ({ children }) => (
                    <h1
                        id={uniqueHeadingId(childrenToText(children))}
                        className="text-2xl sm:text-3xl font-bold text-zinc-100 tracking-tight mb-2"
                    >
                        {children}
                    </h1>
                ),
                h2: ({ children }) => (
                    <h2
                        id={uniqueHeadingId(childrenToText(children))}
                        className="flex items-center gap-3 text-lg sm:text-xl font-semibold text-zinc-100 mt-12 mb-4 scroll-mt-24"
                    >
                        <span className="w-1 h-5 rounded-full bg-gradient-to-b from-[#fbbf24] to-[#c5a030] shrink-0" />
                        {children}
                    </h2>
                ),
                h3: ({ children }) => (
                    <h3
                        id={uniqueHeadingId(childrenToText(children))}
                        className="text-base sm:text-lg font-semibold text-amber-200/90 mt-8 mb-3 scroll-mt-24"
                    >
                        {children}
                    </h3>
                ),
                p: ({ children }) => (
                    <p className="text-sm sm:text-[15px] leading-7 text-zinc-400 mb-4">{children}</p>
                ),
                strong: ({ children }) => (
                    <strong className="text-zinc-200 font-semibold">{children}</strong>
                ),
                em: ({ children }) => <em className="text-zinc-300">{children}</em>,
                a: ({ href, children }) => {
                    const raw = href || '';

                    // In-page hash links (#section) — scroll without navigation.
                    if (raw.startsWith('#')) {
                        return (
                            <a
                                href={raw}
                                onClick={(e) => {
                                    e.preventDefault();
                                    const el = document.getElementById(raw.slice(1));
                                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                                    else navigate(`${location.pathname}${raw}`);
                                }}
                                className="text-amber-400 hover:text-amber-300 font-medium underline-offset-4 hover:underline transition-colors"
                            >
                                {children}
                            </a>
                        );
                    }

                    // Inter-doc markdown links ("02-getting-started.md") stay in-app.
                    const file = raw.split('#')[0];
                    const hash = raw.includes('#') ? `#${raw.split('#')[1]}` : '';
                    const slug = file.endsWith('.md') ? getSlugByFile(file) : undefined;
                    if (slug) {
                        return (
                            <a
                                href={`/help/${slug}${hash}`}
                                onClick={(e) => { e.preventDefault(); navigate(`/help/${slug}${hash}`); }}
                                className="text-amber-400 hover:text-amber-300 font-medium underline-offset-4 hover:underline transition-colors"
                            >
                                {children}
                            </a>
                        );
                    }

                    // External links open in a new tab.
                    return (
                        <a
                            href={raw}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-amber-400 hover:text-amber-300 font-medium underline-offset-4 hover:underline transition-colors"
                        >
                            {children}
                        </a>
                    );
                },
                blockquote: ({ children }) => (
                    <blockquote className="my-6 rounded-xl border border-amber-500/20 bg-gradient-to-r from-amber-500/[0.07] to-transparent px-5 py-1.5 [&_p]:text-amber-100/80 [&_p]:mb-0 [&_p]:py-2.5">
                        {children}
                    </blockquote>
                ),
                ul: ({ children }) => (
                    <ul className="mb-4 space-y-2 pl-1">{children}</ul>
                ),
                ol: ({ children }) => (
                    <ol className="mb-4 space-y-2 pl-5 list-decimal marker:text-amber-400/80 marker:font-semibold">
                        {children}
                    </ol>
                ),
                li: ({ children }) => (
                    <li className="text-sm sm:text-[15px] leading-7 text-zinc-400 [&>ul]:mt-2 relative pl-4 [ol_&]:pl-0 before:content-[''] before:absolute before:left-0 before:top-[11px] before:w-1.5 before:h-1.5 before:rounded-full before:bg-amber-400/60 [ol_&]:before:hidden">
                        {children}
                    </li>
                ),
                table: ({ children }) => (
                    <div className="my-6 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#202128] shadow-[0_2px_20px_-4px_rgba(197,160,48,0.08)]">
                        <table className="w-full text-sm border-collapse">{children}</table>
                    </div>
                ),
                thead: ({ children }) => (
                    <thead className="bg-[#26272f]">{children}</thead>
                ),
                th: ({ children }) => (
                    <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-amber-300/90 border-b border-white/[0.08] whitespace-nowrap">
                        {children}
                    </th>
                ),
                td: ({ children }) => (
                    <td className="px-4 py-3 text-[13px] leading-6 text-zinc-400 border-b border-white/[0.05] align-top [&_strong]:text-zinc-200">
                        {children}
                    </td>
                ),
                tr: ({ children }) => (
                    <tr className="last:[&>td]:border-b-0 hover:bg-white/[0.02] transition-colors">{children}</tr>
                ),
                hr: () => (
                    <div className="my-10 h-px bg-gradient-to-r from-transparent via-white/[0.10] to-transparent" />
                ),
                code: ({ className, children }) => {
                    const hasLang = /language-/.test(className || '');
                    const hasNewline = typeof children === 'string' && children.includes('\n');
                    if (!hasLang && !hasNewline) return <InlineCode>{children}</InlineCode>;
                    return (
                        <pre className="my-6 rounded-xl border border-white/[0.08] bg-[#0a0a0e] p-4 overflow-x-auto">
                            <code className="text-[13px] leading-6 text-zinc-300 font-mono">{children}</code>
                        </pre>
                    );
                },
                img: ({ src, alt }) => (
                    <figure className="my-8">
                        <img
                            src={src}
                            alt={alt || ''}
                            loading="lazy"
                            className="w-full rounded-xl border border-white/[0.08] shadow-[0_4px_30px_-6px_rgba(197,160,48,0.12)]"
                        />
                        {alt && (
                            <figcaption className="mt-2.5 text-center text-[11px] text-zinc-500 uppercase tracking-wider">
                                {alt}
                            </figcaption>
                        )}
                    </figure>
                ),
            }}
        >
            {md}
        </ReactMarkdown>
    );
}
