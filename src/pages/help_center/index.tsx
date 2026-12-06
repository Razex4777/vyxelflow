/**
 * Help Center — public documentation site (help.vyxelflow.com → /help/:slug)
 * ─────────────────────────────────────────────────────────────────────────
 * Three-column docs layout on the dashboard design language:
 * fixed golden-accent top bar · section sidebar · markdown content ·
 * "on this page" rail. Content is bundled from src/documents/*.md.
 */

import { useEffect, useState } from 'react';
import { useParams, Link, Navigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Hourglass } from 'lucide-react';
import { getDocBySlug, AVAILABLE_DOCS } from '@/documents/registry';
import HelpTopBar from './components/HelpTopBar';
import HelpSidebar from './components/HelpSidebar';
import DocMarkdown from './components/DocMarkdown';
import TableOfContents from './components/TableOfContents';

/** Shown for registered-but-unwritten sections. */
function ComingSoonDoc({ title }: { title: string }) {
    return (
        <div className="flex flex-col items-center justify-center text-center py-24">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center mb-5">
                <Hourglass className="w-6 h-6 text-amber-400" />
            </div>
            <h1 className="text-xl font-bold text-zinc-100 mb-2">{title}</h1>
            <p className="text-sm text-zinc-400 max-w-sm mb-8">
                This section of the documentation is being written and will be published soon.
            </p>
            <Link
                to="/help"
                className="text-sm font-medium text-amber-400 hover:text-amber-300 transition-colors"
            >
                ← Back to Documentation Home
            </Link>
        </div>
    );
}

/** Previous / next doc footer navigation. */
function PrevNextNav({ slug }: { slug: string }) {
    const idx = AVAILABLE_DOCS.findIndex(d => d.slug === slug);
    if (idx === -1) return null;
    const prev = AVAILABLE_DOCS[idx - 1];
    const next = AVAILABLE_DOCS[idx + 1];

    return (
        <div className="mt-14 pt-8 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3">
            {prev ? (
                <Link
                    to={`/help/${prev.slug}`}
                    className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#202128] hover:border-amber-500/30 px-4 py-3.5 transition-all"
                >
                    <ArrowLeft className="w-4 h-4 text-zinc-500 group-hover:text-amber-400 transition-colors shrink-0" />
                    <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-0.5">Previous</div>
                        <div className="text-sm font-medium text-zinc-200 truncate">{prev.title}</div>
                    </div>
                </Link>
            ) : <div />}
            {next && (
                <Link
                    to={`/help/${next.slug}`}
                    className="group flex items-center justify-end gap-3 rounded-xl border border-white/[0.08] bg-[#202128] hover:border-amber-500/30 px-4 py-3.5 transition-all text-right"
                >
                    <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-0.5">Next</div>
                        <div className="text-sm font-medium text-zinc-200 truncate">{next.title}</div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-amber-400 transition-colors shrink-0" />
                </Link>
            )}
        </div>
    );
}

export default function HelpCenter() {
    const { slug } = useParams<{ slug: string }>();
    const legacyProtocolSlug = slug === 'protocols-deep-dive';
    const activeSlug = legacyProtocolSlug ? 'urgence-protocol' : slug || 'index';
    const doc = getDocBySlug(activeSlug);
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    // New doc → start from the top.
    useEffect(() => { window.scrollTo({ top: 0 }); }, [activeSlug]);

    if (legacyProtocolSlug) return <Navigate to="/help/urgence-protocol" replace />;
    if (!doc) return <Navigate to="/help" replace />;

    const Icon = doc.icon;

    return (
        <div className="min-h-screen bg-[#1a1b23] text-zinc-100">
            <HelpTopBar onMenuClick={() => setMobileNavOpen(true)} />

            <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-24 pb-16 flex gap-6 xl:gap-10">
                <HelpSidebar mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} />

                <main className="flex-1 min-w-0 max-w-[780px]">
                    {doc.status === 'planned' ? (
                        <ComingSoonDoc title={doc.title} />
                    ) : (
                        <motion.article
                            key={doc.slug}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.25 }}
                        >
                            {/* Doc header */}
                            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-4">
                                <Icon className="w-3.5 h-3.5 text-amber-400" />
                                <span>Section {doc.number}</span>
                                <span className="text-zinc-700">/</span>
                                <span className="text-amber-300/80">{doc.shortTitle}</span>
                            </div>

                            <DocMarkdown md={doc.md} />
                            <PrevNextNav slug={doc.slug} />
                        </motion.article>
                    )}

                    {/* Footer */}
                    <footer className="mt-12 pt-6 border-t border-white/[0.06] flex items-center justify-between text-[12px] text-zinc-600">
                        <span>© {new Date().getFullYear()} VyxelFlow — Help Center</span>
                        <a href="https://vyxelflow.com" className="hover:text-zinc-400 transition-colors">vyxelflow.com</a>
                    </footer>
                </main>

                <TableOfContents md={doc.status === 'available' ? doc.md : ''} />
            </div>
        </div>
    );
}
