/**
 * Privacy Policy Page
 * Redesigned to match auth/dashboard theme - cleaner, lighter, glassmorphism
 */

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Link } from 'react-router-dom';

gsap.registerPlugin(ScrollTrigger);

import {
    Shield,
    ArrowLeft,
    Eye,
    Database,
    Share2,
    Lock,
    Clock,
    UserCheck,
    Baby,
    RefreshCw,
    Mail,
} from 'lucide-react';


/* ── Main Privacy Policy Page ── */
const PrivacyPolicy = () => {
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
            <div className="legal-orb-1 absolute top-20 left-20 w-[400px] h-[400px] bg-[var(--primary)]/10 rounded-full blur-[120px] pointer-events-none" />
            <div className="legal-orb-2 absolute bottom-20 right-20 w-[350px] h-[350px] bg-[var(--secondary)]/10 rounded-full blur-[100px] pointer-events-none" />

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
                            to="/terms"
                            className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
                        >
                            Terms
                        </Link>
                        <Link
                            to="/data-deletion"
                            className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
                        >
                            Data Deletion
                        </Link>
                    </div>
                </div>
            </nav>

            {/* ── Hero Header ── */}
            <header className="relative z-10 text-center pt-16 pb-12 px-4">
                <div className="inline-flex items-center gap-2 bg-[var(--primary)]/10 border border-[var(--primary)]/20 rounded-full px-4 py-1.5 mb-6">
                    <Shield className="w-3.5 h-3.5 text-[var(--primary)]" />
                    <span className="font-mono text-[0.65rem] font-bold uppercase tracking-widest text-[var(--primary)]">
                        Legal Document
                    </span>
                </div>
                <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[var(--text-main)] tracking-tight mb-3 font-['Orbitron']">
                    Privacy <span className="text-[var(--primary)]">Policy</span>
                </h1>
                <p className="text-[var(--text-muted)] max-w-lg mx-auto text-sm sm:text-base">
                    How Vyxel Flow collects, uses, and protects your information when you use our Facebook Page automation platform.
                </p>
                <p className="mt-4 font-mono text-[0.65rem] text-[var(--text-subtle)] uppercase tracking-widest">
                    Last Updated — February 10, 2026
                </p>
            </header>

            {/* ── Content Sections ── */}
            <main className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 pb-20 space-y-5">
                {/* 01 Introduction */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--primary)]/10">
                            <Eye className="w-4.5 h-4.5 text-[var(--primary)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                01
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Introduction</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            Vyxel Flow ("we," "our," or "us") operates the Vyxel Flow platform, accessible at{' '}
                            <strong className="text-[var(--text-main)]">vyxelflow.com</strong> and{' '}
                            <strong className="text-[var(--text-main)]">vyxel-flow.vercel.app</strong>. This Privacy Policy explains how we
                            collect, use, disclose, and safeguard your information when you use our platform and connected Meta
                            services.
                        </p>
                        <p>
                            By using Vyxel Flow, you consent to the data practices described in this policy. If you do not agree,
                            please discontinue use of the platform.
                        </p>
                    </div>
                </section>

                {/* 02 Information We Collect */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--accent)]/10">
                            <Database className="w-4.5 h-4.5 text-[var(--accent)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                02
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Information We Collect</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <h3 className="text-sm font-bold text-[var(--text-main)] mt-1">2.1 Information You Provide</h3>
                        <ul className="space-y-2 mt-2">
                            {['Account registration details (name, email address)', 'Facebook Page access tokens (via Facebook Login)', 'Business configuration preferences and AI settings', 'Product catalogs and pricing information you upload'].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--primary)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>

                        <h3 className="text-sm font-bold text-[var(--text-main)] mt-5">2.2 Information from Facebook</h3>
                        <p className="mt-1">When you connect your Facebook Page, we access:</p>

                        <ul className="mt-2 p-4 rounded-xl bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] space-y-2">
                            {[
                                <><strong className="text-[var(--text-main)]">Page Information:</strong> Page name, profile picture, and metadata</>,
                                <><strong className="text-[var(--text-main)]">Comments:</strong> Text content of comments on your Page posts (to detect keywords)</>,
                                <><strong className="text-[var(--text-main)]">Messages:</strong> Messenger conversations initiated by the bot on behalf of your Page</>,
                                <><strong className="text-[var(--text-main)]">Engagement Data:</strong> Post reactions and comment counts for analytics</>
                            ].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--primary)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>

                        <p className="mt-3">
                            We <strong className="text-[var(--text-main)]">do not</strong> access personal Facebook profiles, friend lists, or any
                            data outside of Pages you explicitly connect.
                        </p>

                        <h3 className="text-sm font-bold text-[var(--text-main)] mt-5">2.3 Automatically Collected Data</h3>
                        <ul className="space-y-2 mt-2">
                            {['Device type, browser information, and operating system', 'IP address (anonymized for analytics)', 'Usage patterns within the Vyxel Flow dashboard'].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--primary)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* 03 How We Use Your Information */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--success)]/10">
                            <Eye className="w-4.5 h-4.5 text-[var(--success)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                03
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">How We Use Your Information</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <ul className="space-y-2 mt-2">
                            {[
                                <><strong className="text-[var(--text-main)]">Keyword Detection:</strong> We analyze comment text to match configured keywords and trigger automated responses</>,
                                <><strong className="text-[var(--text-main)]">Automated Replies:</strong> We post public acknowledgment comments and send private Messenger messages on behalf of your Page</>,
                                <><strong className="text-[var(--text-main)]">AI-Powered Responses:</strong> We use VyxelFlow AI to generate contextual, personalized replies in multiple languages</>,
                                <><strong className="text-[var(--text-main)]">Voice Notes:</strong> We generate AI voice messages using text-to-speech for enhanced customer communication</>,
                                <><strong className="text-[var(--text-main)]">Analytics:</strong> We provide engagement insights and conversation metrics through your dashboard</>,
                                <><strong className="text-[var(--text-main)]">Platform Improvement:</strong> We use anonymized usage data to improve our services</>
                            ].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--success)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* 04 Data Sharing */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--warning)]/10">
                            <Share2 className="w-4.5 h-4.5 text-[var(--warning)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                04
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Data Sharing & Third Parties</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            We do <strong className="text-[var(--text-main)]">not sell</strong> your personal data. We share information only with:
                        </p>
                        <ul className="space-y-2 mt-2">
                            {[
                                <><strong className="text-[var(--text-main)]">Meta (Facebook):</strong> To operate Page features via the Graph API</>,
                                <><strong className="text-[var(--text-main)]">Google Cloud:</strong> For AI processing and text-to-speech services</>,
                                <><strong className="text-[var(--text-main)]">Supabase:</strong> Our database and authentication provider</>,
                                <><strong className="text-[var(--text-main)]">Vercel:</strong> Our hosting and deployment platform</>
                            ].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--warning)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-2">
                            All third-party providers are bound by their respective privacy policies and data processing agreements.
                        </p>
                    </div>
                </section>

                {/* 05 Data Security */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--error)]/10">
                            <Lock className="w-4.5 h-4.5 text-[var(--error)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                05
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Data Security</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>We implement industry-standard security measures:</p>
                        <ul className="space-y-2 mt-2">
                            {['All data transmitted over HTTPS/TLS encryption', 'Facebook tokens encrypted at rest in our database', 'Row-Level Security (RLS) policies on all database tables', 'Regular security audits and vulnerability assessments', 'Access restricted to authorized personnel only'].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--error)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* 06 Data Retention */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--secondary)]/10">
                            <Clock className="w-4.5 h-4.5 text-[var(--secondary)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                06
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Data Retention</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>We retain your data for as long as your account is active. Upon account deletion:</p>
                        <ul className="space-y-2 mt-2">
                            {['Personal data is deleted within 30 days', 'Facebook tokens are revoked immediately', 'Conversation logs are purged within 90 days', 'Anonymized analytics data may be retained for service improvement'].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--secondary)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* 07 Your Rights */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--primary)]/10">
                            <UserCheck className="w-4.5 h-4.5 text-[var(--primary)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                07
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Your Rights</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>You have the right to:</p>
                        <ul className="space-y-2 mt-2">
                            {[
                                <><strong className="text-[var(--text-main)]">Access:</strong> Request a copy of your personal data</>,
                                <><strong className="text-[var(--text-main)]">Correction:</strong> Update or correct inaccurate information</>,
                                <><strong className="text-[var(--text-main)]">Deletion:</strong> Request deletion of your data (see our <Link to="/data-deletion" className="text-[var(--primary)] hover:underline">Data Deletion page</Link>)</>,
                                <><strong className="text-[var(--text-main)]">Portability:</strong> Receive your data in a structured, machine-readable format</>,
                                <><strong className="text-[var(--text-main)]">Revocation:</strong> Disconnect your Facebook Page at any time from the dashboard</>
                            ].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--primary)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* 08 Children's Privacy */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-pink-500/10">
                            <Baby className="w-4.5 h-4.5 text-pink-500" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                08
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Children's Privacy</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            Vyxel Flow is not intended for individuals under the age of 18. We do not knowingly collect data from
                            minors. If we become aware of such data, we will delete it immediately.
                        </p>
                    </div>
                </section>

                {/* 09 Changes */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-orange-500/10">
                            <RefreshCw className="w-4.5 h-4.5 text-orange-500" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                09
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Changes to This Policy</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            We may update this Privacy Policy periodically. Changes will be posted on this page with an updated "Last
                            Updated" date. Continued use of the platform after changes constitutes acceptance of the revised policy.
                        </p>
                    </div>
                </section>

                {/* ── Contact Box ── */}
                <div className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--primary)]/20 p-8 text-center">
                    <div className="inline-flex p-3 rounded-xl bg-[var(--primary)]/10 mb-4">
                        <Mail className="w-6 h-6 text-[var(--primary)]" />
                    </div>
                    <h3 className="text-lg font-bold text-[var(--text-main)] mb-1">Questions about your privacy?</h3>
                    <p className="text-sm text-[var(--text-muted)] mb-4">We're here to help. Reach out to our team anytime.</p>
                    <a
                        href="mailto:rex.legend13@gmail.com"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold hover:bg-[var(--primary-hover)] transition-colors shadow-lg shadow-[var(--glow-primary)]"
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
                        <Link to="/privacy" className="text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--primary)]">Privacy</Link>
                        <Link to="/terms" className="text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors">Terms</Link>
                        <Link to="/data-deletion" className="text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors">Data Deletion</Link>
                    </div>
                    <span className="font-mono text-[0.6rem] text-[var(--text-subtle)]">© 2026 VYXEL FLOW</span>
                </div>
                {/* Gradient bar */}
                <div className="mt-6 h-[2px] bg-gradient-to-r from-[var(--primary)] via-[var(--secondary)] to-[var(--accent)] rounded-full opacity-40" />
            </footer>
        </div>
    );
};

export default PrivacyPolicy;
