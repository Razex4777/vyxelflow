/**
 * API Documentation — Markdown-driven reference docs
 * =====================================================
 * Slim orchestrator importing ApiTester, CopyButton, and doc utilities
 * from ./api-docs/. Renders markdown sections with syntax highlighting,
 * TOC sidebar, scroll-spy, and navigation.
 */

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, ChevronRight, Menu, X, Link as LinkIcon } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { a11yDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { cn } from '../../utils/cn';

import {
  ApiTester,
  CopyButton,
  SECTIONS,
  fadeUp,
  makeSlug,
  extractText,
  type Heading,
} from './api-docs';

/* ═══════════════════════════════════════════════════════════════════ */

const ApiDocs = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const contentRef = useRef<HTMLDivElement>(null);

  const docParam = searchParams.get('doc');
  const activeId = SECTIONS.some(s => s.id === docParam) ? (docParam as string) : SECTIONS[0].id;
  const activeSection = SECTIONS.find((s) => s.id === activeId) || SECTIONS[0];

  /* ── Parse headings from markdown ── */
  useEffect(() => {
    if (!activeSection) return;
    const lines = activeSection.content.split('\n');
    const parsed: Heading[] = [];
    let inCode = false;
    for (const line of lines) {
      if (line.startsWith('\`\`\`')) inCode = !inCode;
      if (!inCode) {
        const match = line.match(/^(#{2,3})\s+(.+)$/);
        if (match) {
          const level = match[1].length;
          const title = match[2].replace(/[#*\`]/g, '').trim();
          parsed.push({ id: makeSlug(title), title, level });
        }
      }
    }
    setHeadings(parsed);
  }, [activeSection]);

  /* ── Scroll spy for TOC ── */
  useEffect(() => {
    if (headings.length === 0) { setActiveHeadingId(''); return; }
    const handleScroll = () => {
      const offsets = headings.map(h => {
        const el = document.getElementById(h.id);
        return { id: h.id, offset: el ? el.getBoundingClientRect().top + window.scrollY : Infinity };
      });
      const passed = offsets.filter(o => o.offset - 150 <= window.scrollY);
      setActiveHeadingId(passed.length > 0 ? passed[passed.length - 1].id : headings[0].id);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [headings]);

  /* ── Smooth scroll to hash ── */
  useEffect(() => {
    const hash = window.location.hash;
    if (hash) {
      setTimeout(() => {
        const el = document.getElementById(hash.replace('#', ''));
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [activeId]);

  const handleNavClick = (id: string) => {
    setSearchParams({ doc: id });
    setIsSidebarOpen(false);
  };

  const handleTocClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    window.location.hash = id;
    const el = document.getElementById(id);
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); setActiveHeadingId(id); }
  };

  /* ═══════════════════════════════════════════════════════════════ */
  /* ── RENDER ── */
  /* ═══════════════════════════════════════════════════════════════ */

  return (
    <div className="flex flex-col xl:flex-row gap-8 lg:gap-10 pb-20 w-full min-h-[85vh] relative pt-2">

      {/* Mobile Header */}
      <div className="xl:hidden flex items-center justify-between mb-2">
        <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#c5f04a]" />
          Documentation
        </h1>
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 rounded-xl bg-white/[0.05] border border-white/[0.1] text-white hover:bg-white/[0.1] transition-colors"
        >
          {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* ── LEFT SIDEBAR ── */}
      <motion.aside
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className={cn(
          "w-full xl:w-[280px] 2xl:w-[320px] shrink-0 flex flex-col xl:sticky xl:top-24 xl:self-start xl:max-h-[calc(100vh-8rem)] overflow-y-auto no-scrollbar pb-10",
          isSidebarOpen ? "block" : "hidden xl:flex"
        )}
      >
        <div className="hidden xl:flex items-center gap-2 mb-10 px-2 lg:mt-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#c5f04a]/20 to-[#c5f04a]/5 flex items-center justify-center border border-[#c5f04a]/20">
            <BookOpen className="w-4 h-4 text-[#c5f04a]" />
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight">API Docs</h2>
        </div>

        {/* CTA Card */}
        <Link to="/gateway/keys" className="group relative block w-full p-6 mb-12 rounded-3xl bg-gradient-to-br from-[#121626] to-[#0A0D17] border border-indigo-500/20 overflow-hidden transition-all hover:border-indigo-500/40 shadow-xl">
          <div className="absolute inset-0 bg-indigo-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
          <div className="absolute -top-12 -right-12 w-40 h-40 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none group-hover:bg-indigo-500/30 transition-all" />
          <div className="relative z-10 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 bg-indigo-500/10 px-2.5 py-1 rounded-full border border-indigo-500/20">Free Credits</span>
            </div>
            <h3 className="text-white font-bold text-xl leading-tight mb-2">Build The Future</h3>
            <p className="text-zinc-400 text-xs mb-6 leading-relaxed">Start testing premium AI models today with <strong className="text-zinc-200">$5.00</strong> in free developer credits.</p>
            <button className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition-colors shadow-[0_0_20px_rgba(79,70,229,0.2)] group-hover:shadow-[0_0_25px_rgba(79,70,229,0.4)] flex items-center justify-center gap-2">
              Get API Key <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </Link>

        {/* Section Links */}
        <div className="space-y-1">
          <div className="px-3 mb-5 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-zinc-500" />
            <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-500">API Reference</h3>
          </div>
          {SECTIONS.map((section) => {
            const isActive = activeId === section.id;
            return (
              <button
                key={section.id}
                onClick={() => handleNavClick(section.id)}
                className={cn(
                  "w-full flex items-center justify-between px-4 py-3 rounded-2xl text-[14px] font-medium transition-all duration-200 text-left mb-1.5",
                  isActive
                    ? "bg-[#18181A] text-white border border-white/[0.05] shadow-lg"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.03] border border-transparent"
                )}
              >
                {section.title}
                <AnimatePresence>
                  {isActive && (
                    <motion.div
                      layoutId="activeDocIndicator"
                      className="w-1.5 h-1.5 rounded-full bg-[#c5f04a] shadow-[0_0_8px_rgba(197,240,74,0.6)]"
                    />
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </div>
      </motion.aside>

      {/* ── CENTER: Markdown Content ── */}
      <main className="flex-1 min-w-0 xl:px-4 2xl:px-8 max-w-[100vw] overflow-x-hidden pt-[60px] xl:pt-0" ref={contentRef}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeId}
            variants={fadeUp}
            initial="initial"
            animate="animate"
            exit="exit"
            className={cn(
              "prose prose-invert prose-zinc",
              "max-w-none xl:max-w-[1000px] w-full block",
              "prose-headings:tracking-tight prose-headings:font-bold prose-headings:scroll-mt-32",
              "prose-h1:text-4xl lg:prose-h1:text-5xl prose-h1:text-white prose-h1:mb-12 prose-h1:font-extrabold prose-h1:tracking-tighter",
              "prose-h2:text-2xl lg:prose-h2:text-3xl prose-h2:text-zinc-50 prose-h2:mt-20 prose-h2:mb-8 prose-h2:pb-4 prose-h2:border-b prose-h2:border-white/[0.08] prose-h2:font-bold",
              "prose-h3:text-xl lg:prose-h3:text-2xl prose-h3:text-white prose-h3:mt-12 prose-h3:mb-6",
              "prose-p:text-zinc-400 prose-p:leading-relaxed prose-p:text-[16px]",
              "prose-a:text-[#c5f04a] prose-a:no-underline hover:prose-a:underline hover:prose-a:text-[#d4f964] transition-colors",
              "prose-strong:text-zinc-200 prose-strong:font-semibold",
              "prose-ul:text-zinc-400 prose-li:marker:text-zinc-600 prose-ul:my-6 prose-li:my-2",
              "prose-code:text-[#c5f04a] prose-code:bg-[#c5f04a]/10 prose-code:px-2 prose-code:py-0.5 prose-code:rounded-md prose-code:before:content-none prose-code:after:content-none prose-code:font-mono prose-code:text-[14px]",
              "prose-pre:bg-transparent prose-pre:p-0 prose-pre:m-0 prose-pre:border-none prose-pre:shadow-none",
              "prose-table:text-[15px] prose-td:border-white/[0.06] prose-td:py-4 prose-th:border-white/[0.1] prose-th:text-zinc-300 prose-th:bg-white/[0.02] prose-th:py-3 prose-th:px-4 prose-table:rounded-xl prose-table:overflow-hidden prose-table:border-collapse prose-table:w-full prose-table:my-8",
              "prose-hr:border-white/[0.08] prose-hr:my-16",
              "prose-blockquote:border-l-4 prose-blockquote:border-l-[#c5f04a] prose-blockquote:bg-gradient-to-r prose-blockquote:from-[#c5f04a]/[0.05] prose-blockquote:to-transparent prose-blockquote:py-4 prose-blockquote:pr-6 prose-blockquote:pl-8 prose-blockquote:rounded-r-2xl prose-blockquote:text-zinc-300 prose-blockquote:font-normal prose-blockquote:not-italic prose-blockquote:my-8"
            )}
          >
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a({ node, children, href, ...props }: any) {
                  if (href?.startsWith('#/docs/')) {
                    return (
                      <button
                        onClick={() => handleNavClick(href.replace('#/docs/', ''))}
                        className="text-[#c5f04a] hover:underline font-medium inline-flex items-center gap-1"
                        {...props}
                      >
                        {children}
                      </button>
                    );
                  }
                  if (href?.startsWith('#')) {
                    return (
                      <a href={href} onClick={(e) => handleTocClick(e, href.replace('#', ''))} className="text-[#c5f04a] hover:underline font-medium" {...props}>
                        {children}
                      </a>
                    );
                  }
                  return <a href={href} target="_blank" rel="noopener noreferrer" className="text-[#c5f04a] hover:underline font-medium" {...props}>{children}</a>;
                },
                h2: ({ node, children, ...props }: any) => {
                  const text = extractText(children);
                  const id = makeSlug(text);
                  return (
                    <h2 id={id} className="group relative flex items-center" {...props}>
                      <a href={`#${id}`} className="absolute -left-12 flex items-center justify-center p-2 rounded-xl opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-white hover:bg-white/[0.05] transition-all hidden md:flex" aria-hidden="true" onClick={(e) => handleTocClick(e, id)}>
                        <LinkIcon className="w-5 h-5" />
                      </a>
                      {children}
                    </h2>
                  );
                },
                h3: ({ node, children, ...props }: any) => {
                  const text = extractText(children);
                  const id = makeSlug(text);
                  return (
                    <h3 id={id} className="group relative flex items-center" {...props}>
                      <a href={`#${id}`} className="absolute -left-10 flex items-center justify-center p-1.5 rounded-lg opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-white hover:bg-white/[0.05] transition-all hidden md:flex" aria-hidden="true" onClick={(e) => handleTocClick(e, id)}>
                        <LinkIcon className="w-4 h-4" />
                      </a>
                      {children}
                    </h3>
                  );
                },
                pre({ node, children, className, ...props }: any) {
                  return (
                    <pre className="not-prose bg-transparent m-0 p-0 border-none shadow-none" {...props}>
                      {children}
                    </pre>
                  );
                },
                code({ node, inline, className, children, ...props }: any) {
                  const match = /language-(\w+)/.exec(className || '');
                  const codeText = String(children).replace(/\n$/, '');

                  if (!inline && match && match[1] === 'apitester') {
                    return (
                      <div className="my-10 w-full max-w-full">
                        <ApiTester />
                      </div>
                    );
                  }

                  return !inline && match ? (
                    <div className="api-code-block relative group rounded-3xl overflow-hidden mt-8 mb-12 border border-white/[0.08] bg-[#0A0D14] shadow-[0_10px_40px_rgba(0,0,0,0.6)] w-full max-w-full">
                      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.06] bg-[#121622] w-full">
                        <div className="flex items-center gap-4">
                          <div className="flex gap-2">
                            <div className="w-3 h-3 rounded-full bg-red-500/80 shadow-[0_0_10px_rgba(239,68,68,0.4)]" />
                            <div className="w-3 h-3 rounded-full bg-yellow-500/80 shadow-[0_0_10px_rgba(234,179,8,0.4)]" />
                            <div className="w-3 h-3 rounded-full bg-emerald-500/80 shadow-[0_0_10px_rgba(16,185,129,0.4)]" />
                          </div>
                          <span className="text-[11px] font-bold text-zinc-400 font-mono uppercase tracking-[0.2em]">{match[1]}</span>
                        </div>
                        <CopyButton text={codeText} />
                      </div>
                      <div className="overflow-x-auto w-full max-w-full no-scrollbar">
                        <SyntaxHighlighter
                          style={a11yDark as any}
                          language={match[1]}
                          PreTag="div"
                          unwrapLines={false}
                          customStyle={{
                            margin: 0,
                            padding: '1.75rem',
                            background: 'transparent',
                            fontSize: '0.85rem',
                            lineHeight: '1.75',
                            fontFamily: 'SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                            display: 'inline-block',
                            minWidth: '100%',
                          }}
                          {...props}
                        >
                          {codeText}
                        </SyntaxHighlighter>
                      </div>
                    </div>
                  ) : (
                    <code className={className} {...props}>{children}</code>
                  );
                },
              }}
            >
              {activeSection.content}
            </ReactMarkdown>

            {/* Pagination */}
            <div className="mt-32 pb-10 border-t border-white/10 flex justify-between items-center text-sm">
              {SECTIONS[SECTIONS.findIndex(s => s.id === activeId) - 1] ? (
                <button
                  onClick={() => handleNavClick(SECTIONS[SECTIONS.findIndex(s => s.id === activeId) - 1].id)}
                  className="flex flex-col items-start gap-1 p-4 -ml-4 rounded-2xl group text-zinc-400 hover:text-white hover:bg-white/[0.03] transition-all"
                >
                  <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-500 group-hover:text-zinc-400 transition-colors">Previous</span>
                  <span className="flex items-center gap-2 font-semibold text-lg">
                    <ChevronRight className="w-5 h-5 rotate-180 transition-transform group-hover:-translate-x-1.5" />
                    {SECTIONS[SECTIONS.findIndex(s => s.id === activeId) - 1].title}
                  </span>
                </button>
              ) : <div/>}

              {SECTIONS[SECTIONS.findIndex(s => s.id === activeId) + 1] ? (
                <button
                  onClick={() => handleNavClick(SECTIONS[SECTIONS.findIndex(s => s.id === activeId) + 1].id)}
                  className="flex flex-col items-end gap-1 p-4 -mr-4 rounded-2xl group text-zinc-400 hover:text-white hover:bg-white/[0.03] transition-all"
                >
                  <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-500 group-hover:text-zinc-400 transition-colors">Next</span>
                  <span className="flex items-center gap-2 font-semibold text-lg">
                    {SECTIONS[SECTIONS.findIndex(s => s.id === activeId) + 1].title}
                    <ChevronRight className="w-5 h-5 transition-transform group-hover:translate-x-1.5 text-[#c5f04a]" />
                  </span>
                </button>
              ) : <div/>}
            </div>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* ── RIGHT SIDEBAR: TOC ── */}
      <motion.aside
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        className="hidden xl:flex w-[260px] 2xl:w-[300px] shrink-0 flex-col sticky top-24 self-start max-h-[calc(100vh-8rem)] overflow-y-auto no-scrollbar pl-10 border-l border-white/[0.06]"
      >
        <div className="flex items-center gap-2 mb-8">
          <Menu className="w-4 h-4 text-zinc-400" />
          <h3 className="text-sm font-bold text-white tracking-tight">On this page</h3>
        </div>

        {headings.length > 0 ? (
          <ul className="space-y-3 relative">
            <div className="absolute left-[-1px] top-1 bottom-1 w-[2px] bg-white/[0.05] rounded-full" />
            {headings.map((heading, idx) => {
              const isActive = activeHeadingId === heading.id;
              return (
                <motion.li
                  key={heading.id}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.06, duration: 0.35, ease: 'easeOut' }}
                  className={cn("relative", heading.level === 3 ? "pl-5" : "")}
                >
                  <a
                    href={`#${heading.id}`}
                    onClick={(e) => handleTocClick(e, heading.id)}
                    className={cn(
                      "text-[13px] block transition-all duration-300 font-medium border-l-[2px] -ml-[41px] pl-10 leading-relaxed py-0.5",
                      isActive
                        ? "text-white border-[#c5f04a] translate-x-0.5"
                        : "text-zinc-500 hover:text-zinc-300 border-transparent"
                    )}
                  >
                    {heading.title}
                  </a>
                </motion.li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[13px] text-zinc-600 font-medium">No sections available.</p>
        )}
      </motion.aside>
    </div>
  );
};

export default ApiDocs;
