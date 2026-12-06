/**
 * Data Deletion Instructions Page
 * Redesigned to match auth/dashboard theme - cleaner, lighter, glassmorphism
 * Required by Meta App Review for Facebook Login compliance
 */

import { useState, useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Link } from 'react-router-dom';

gsap.registerPlugin(ScrollTrigger);

import {
    Trash2,
    ArrowLeft,
    AlertCircle,
    CheckCircle2,
    Clock,
    Settings,
    Globe,
    Database,
    Shield,
    Mail,
    ChevronDown,
} from 'lucide-react';

/* ── FAQ Accordion ── */
interface FAQItemProps {
    question: string;
    answer: string;
}

const FAQItem = ({ question, answer }: FAQItemProps) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className="border-b border-[var(--border-subtle)] last:border-0">
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex items-center justify-between py-4 text-left group"
            >
                <span className="text-sm font-semibold text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors pr-4">
                    {question}
                </span>
                <ChevronDown
                    className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-300 shrink-0 ${isOpen ? 'rotate-180 text-[var(--primary)]' : ''}`}
                />
            </button>
            <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}
            >
                <p className="text-sm text-[var(--text-muted)] leading-relaxed pb-4">{answer}</p>
            </div>
        </div>
    );
};

/* ── Main Data Deletion Page ── */
const DataDeletion = () => {
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const ctx = gsap.context(() => {
            // Animate background orbs
            gsap.to('.legal-orb-1', {
                x: 30, y: -20, duration: 6, repeat: -1, yoyo: true, ease: 'sine.inOut'
            });
            gsap.to('.legal-orb-2', {
                x: -25, y: 30, duration: 8, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 1
            });

            // Staggered section animations
            gsap.fromTo('.legal-section',
                { y: 40, opacity: 0 },
                {
                    y: 0, opacity: 1, duration: 0.6, stagger: 0.1, ease: 'power3.out',
                    scrollTrigger: { trigger: '.legal-section', start: 'top 85%' }
                }
            );
        }, containerRef);

        return () => ctx.revert();
    }, []);

    return (
        <div ref={containerRef} className="min-h-screen bg-[var(--bg-main)] text-[var(--text-main)] relative overflow-hidden">
            {/* ── Animated Background Orbs ── */}
            <div className="legal-orb-1 absolute top-20 left-20 w-[400px] h-[400px] bg-[var(--error)]/10 rounded-full blur-[120px] pointer-events-none" />
            <div className="legal-orb-2 absolute bottom-20 right-20 w-[350px] h-[350px] bg-[var(--accent)]/10 rounded-full blur-[100px] pointer-events-none" />

            {/* Grid Background */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none">
                <div className="absolute inset-0" style={{
                    backgroundImage: `linear-gradient(to right, var(--text-main) 1px, transparent 1px), linear-gradient(to bottom, var(--text-main) 1px, transparent 1px)`,
                    backgroundSize: '60px 60px',
                }} />
            </div>

            {/* ── Sticky Top Bar ── */}
            <nav className="sticky top-0 z-50 backdrop-blur-xl bg-[var(--bg-surface)]/80 border-b border-[var(--border-color)]">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
                    <Link
                        to="/"
                        className="flex items-center gap-2 text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors text-sm font-medium"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span className="hidden sm:inline">Back to Home</span>
                    </Link>

                    <Link to="/" className="flex items-center gap-3 group">
                        <span className="font-bold text-lg tracking-tight text-[var(--text-main)] font-['Orbitron']">
                            VYXEL<span className="text-[var(--primary)]">.AI</span>
                        </span>
                    </Link>

                    <div className="flex items-center gap-4">
                        <Link
                            to="/privacy"
                            className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
                        >
                            Privacy
                        </Link>
                        <Link
                            to="/terms"
                            className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
                        >
                            Terms
                        </Link>
                    </div>
                </div>
            </nav>

            {/* ── Hero Header ── */}
            <header className="relative z-10 text-center pt-16 pb-12 px-4">
                <div className="inline-flex items-center gap-2 bg-[var(--error)]/10 border border-[var(--error)]/20 rounded-full px-4 py-1.5 mb-6">
                    <Trash2 className="w-3.5 h-3.5 text-[var(--error)]" />
                    <span className="font-mono text-[0.65rem] font-bold uppercase tracking-widest text-[var(--error)]">
                        Data Management
                    </span>
                </div>
                <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[var(--text-main)] tracking-tight mb-3 font-['Orbitron']">
                    Data <span className="text-[var(--error)]">Deletion</span>
                </h1>
                <p className="text-[var(--text-muted)] max-w-lg mx-auto text-sm sm:text-base">
                    How to request the deletion of your personal data from Vyxel Flow. We respect your right to control your information.
                </p>
                <p className="mt-4 font-mono text-[0.65rem] text-[var(--text-subtle)] uppercase tracking-widest">
                    Last Updated — February 10, 2026
                </p>
            </header>

            {/* ── Content ── */}
            <main className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
                {/* ── Important Notice ── */}
                <div className="legal-section rounded-2xl bg-[var(--error)]/5 border border-[var(--error)]/15 p-5 flex items-start gap-4">
                    <div className="p-2 rounded-xl bg-[var(--error)]/10 shrink-0">
                        <AlertCircle className="w-5 h-5 text-[var(--error)]" />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-[var(--error)] mb-1">Important Notice</h3>
                        <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                            Data deletion is <strong className="text-[var(--text-main)]">permanent and irreversible</strong>. Once deleted, your account, connected Pages, conversation history, and all settings will be permanently removed from our systems.
                        </p>
                    </div>
                </div>

                {/* ── How to Delete Your Data ── */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--primary)]/10 shrink-0">
                            <Settings className="w-4.5 h-4.5 text-[var(--primary)]" />
                        </div>
                        <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">How to Delete Your Data</h2>
                    </div>
                    <div className="px-6 py-6 space-y-0">
                        {[
                            {
                                step: 1,
                                title: "Log into your Vyxel Flow account",
                                description: "Navigate to vyxelflow.com and sign in with your existing credentials.",
                                icon: Globe,
                                color: "var(--primary)"
                            },
                            {
                                step: 2,
                                title: "Go to Settings → Privacy",
                                description: "Navigate to Dashboard → Settings → Privacy tab to find your data management options.",
                                icon: Shield,
                                color: "var(--accent)"
                            },
                            {
                                step: 3,
                                title: "Click 'Delete My Account & Data'",
                                description: "Confirm the deletion by typing your email address. This will immediately revoke all connected Facebook Page tokens.",
                                icon: Trash2,
                                color: "var(--error)"
                            },
                            {
                                step: 4,
                                title: "Data is purged according to our retention schedule",
                                description: "Personal data deleted within 30 days. Conversation logs purged within 90 days. A confirmation email will be sent.",
                                icon: CheckCircle2,
                                color: "var(--success)"
                            }
                        ].map((item, i) => (
                            <div key={i} className="flex gap-4 items-start">
                                <div className="flex flex-col items-center shrink-0">
                                    <div 
                                        className="w-10 h-10 rounded-xl flex items-center justify-center"
                                        style={{ backgroundColor: `${item.color}15` }}
                                    >
                                        <item.icon className="w-5 h-5" style={{ color: item.color }} />
                                    </div>
                                    {i < 3 && <div className="w-px h-8 bg-[var(--border-color)] mt-2" />}
                                </div>
                                <div className="pb-6">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="font-mono text-[0.6rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-1.5 py-0.5 rounded">
                                            STEP {item.step}
                                        </span>
                                        <h3 className="text-sm font-bold text-[var(--text-main)]">{item.title}</h3>
                                    </div>
                                    <p className="text-sm text-[var(--text-muted)] leading-relaxed">{item.description}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* ── Alternative: Email Request ── */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--warning)]/10 shrink-0">
                            <Mail className="w-4.5 h-4.5 text-[var(--warning)]" />
                        </div>
                        <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Alternative: Email Request</h2>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            If you cannot access your account, you can request data deletion by emailing us directly:
                        </p>
                        <div className="p-4 rounded-xl bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] space-y-3">
                            <div className="flex items-center gap-2">
                                <Mail className="w-4 h-4 text-[var(--warning)]" />
                                <a href="mailto:rex.legend13@gmail.com" className="text-[var(--warning)] font-semibold hover:underline">
                                    rex.legend13@gmail.com
                                </a>
                            </div>
                            <p className="text-[var(--text-subtle)] text-xs">
                                Please include your registered email address and the Facebook Page name(s) associated with your account. We will process your request within <strong className="text-[var(--text-main)]">30 days</strong>.
                            </p>
                        </div>
                    </div>
                </section>

                {/* ── Deletion Timeline ── */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--secondary)]/10 shrink-0">
                            <Clock className="w-4.5 h-4.5 text-[var(--secondary)]" />
                        </div>
                        <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Deletion Timeline</h2>
                    </div>
                    <div className="px-6 py-5">
                        <div className="grid gap-3">
                            {[
                                { label: 'Facebook tokens revoked', time: 'Immediately', color: 'var(--success)' },
                                { label: 'Account & profile data deleted', time: 'Within 30 days', color: 'var(--primary)' },
                                { label: 'Conversation history purged', time: 'Within 90 days', color: 'var(--accent)' },
                                { label: 'AI model training data (anonymized)', time: 'May be retained', color: 'var(--warning)' },
                            ].map((item, i) => (
                                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-[var(--bg-elevated)]/40 border border-[var(--border-subtle)]">
                                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                    <span className="text-sm text-[var(--text-secondary)] flex-1">{item.label}</span>
                                    <span className="text-xs font-mono font-bold text-[var(--text-muted)]">{item.time}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* ── Facebook Login Data Removal ── */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--accent)]/10 shrink-0">
                            <Database className="w-4.5 h-4.5 text-[var(--accent)]" />
                        </div>
                        <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Facebook Login Data Removal</h2>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            In addition to deleting data from Vyxel Flow, you can remove our app's access to your Facebook account:
                        </p>
                        <div className="space-y-2 mt-2">
                            {[
                                'Go to Facebook → Settings → Apps and Websites',
                                'Find "Vyxel Flow" in the list of active apps',
                                'Click "Remove" to revoke all permissions',
                                'This will immediately stop all access to your Page data',
                            ].map((step, i) => (
                                <div key={i} className="flex items-start gap-2.5">
                                    <span className="mt-0.5 font-mono text-[0.6rem] font-bold text-[var(--accent)] bg-[var(--accent)]/10 px-1.5 py-0.5 rounded shrink-0">
                                        {i + 1}
                                    </span>
                                    <span className="text-sm text-[var(--text-muted)]">{step}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* ── FAQ ── */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--text-muted)]/10 shrink-0">
                            <AlertCircle className="w-4.5 h-4.5 text-[var(--text-muted)]" />
                        </div>
                        <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Frequently Asked Questions</h2>
                    </div>
                    <div className="px-6 py-2">
                        <FAQItem
                            question="Can I recover my data after deletion?"
                            answer="No. Once the deletion process is complete, all your data is permanently removed and cannot be recovered. We recommend exporting any data you need before requesting deletion."
                        />
                        <FAQItem
                            question="Will deleting my data affect my Facebook Page?"
                            answer="No. Deleting your Vyxel Flow data only removes our access and stored data. Your Facebook Page, posts, and comments will remain untouched."
                        />
                        <FAQItem
                            question="What happens to conversations the bot already sent?"
                            answer="Messages already sent via Messenger will remain in the users' inboxes. We cannot delete messages from other users' Messenger conversations. Only our records of those conversations are deleted."
                        />
                        <FAQItem
                            question="How do I know my data has been deleted?"
                            answer="You will receive a confirmation email at your registered address once the deletion process is complete. The email will specify what data was removed and when."
                        />
                    </div>
                </section>

                {/* ── Contact Box ── */}
                <div className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--error)]/15 p-8 text-center">
                    <div className="inline-flex p-3 rounded-xl bg-[var(--error)]/10 mb-4">
                        <Mail className="w-6 h-6 text-[var(--error)]" />
                    </div>
                    <h3 className="text-lg font-bold text-[var(--text-main)] mb-1">Need help with data deletion?</h3>
                    <p className="text-sm text-[var(--text-muted)] mb-4">Our team will respond within 48 hours.</p>
                    <a
                        href="mailto:rex.legend13@gmail.com"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--error)] text-white text-sm font-semibold hover:bg-red-400 transition-colors shadow-lg"
                    >
                        <Mail className="w-4 h-4" />
                        rex.legend13@gmail.com
                    </a>
                </div>
            </main>

            {/* ── Footer ── */}
            <footer className="relative z-10 border-t border-[var(--border-color)] py-6 px-4 text-center">
                <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
                    <span className="font-['Orbitron'] text-xs font-bold text-[var(--text-muted)]">
                        VYXEL<span className="text-[var(--primary)]">.AI</span>
                    </span>
                    <div className="flex gap-4">
                        <Link to="/privacy" className="text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors">Privacy</Link>
                        <Link to="/terms" className="text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors">Terms</Link>
                        <Link to="/data-deletion" className="text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--error)]">Data Deletion</Link>
                    </div>
                    <span className="font-mono text-[0.6rem] text-[var(--text-subtle)]">© 2026 VYXEL FLOW</span>
                </div>
                <div className="mt-6 h-[2px] bg-gradient-to-r from-[var(--error)] via-[var(--secondary)] to-[var(--accent)] rounded-full opacity-40" />
            </footer>
        </div>
    );
};

export default DataDeletion;
