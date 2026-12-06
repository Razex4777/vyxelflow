/**
 * Terms of Service Page
 * Redesigned to match auth/dashboard theme - cleaner, lighter, glassmorphism
 */

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { Link } from 'react-router-dom';

import {
    FileText,
    ArrowLeft,
    CheckCircle2,
    Layers,
    UserPlus,
    Globe,
    ShieldAlert,
    Scale,
    AlertTriangle,
    XCircle,
    RefreshCw,
    Gavel,
    Mail,
} from 'lucide-react';

/* ── Main Terms of Service Page ── */
const TermsOfService = () => {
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
            <div className="legal-orb-1 absolute top-20 right-20 w-[400px] h-[400px] bg-[var(--primary)]/10 rounded-full blur-[120px] pointer-events-none" />
            <div className="legal-orb-2 absolute bottom-20 left-20 w-[350px] h-[350px] bg-[var(--accent)]/10 rounded-full blur-[100px] pointer-events-none" />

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
                <div className="inline-flex items-center gap-2 bg-[var(--accent)]/10 border border-[var(--accent)]/20 rounded-full px-4 py-1.5 mb-6">
                    <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span className="font-mono text-[0.65rem] font-bold uppercase tracking-widest text-[var(--accent)]">
                        Legal Document
                    </span>
                </div>
                <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[var(--text-main)] tracking-tight mb-3 font-['Orbitron']">
                    Terms of <span className="text-[var(--accent)]">Service</span>
                </h1>
                <p className="text-[var(--text-muted)] max-w-lg mx-auto text-sm sm:text-base">
                    The terms and conditions governing your use of the Vyxel Flow platform and all connected services.
                </p>
                <p className="mt-4 font-mono text-[0.65rem] text-[var(--text-subtle)] uppercase tracking-widest">
                    Last Updated — February 10, 2026
                </p>
            </header>

            {/* ── Content Sections ── */}
            <main className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 pb-20 space-y-5">
                {/* 01 Acceptance */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--success)]/10">
                            <CheckCircle2 className="w-4.5 h-4.5 text-[var(--success)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                01
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Acceptance of Terms</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            By accessing or using Vyxel Flow ("the Service"), you agree to be bound by these Terms of Service. If
                            you do not agree, you may not use the Service. These terms apply to all users, including Page
                            administrators who connect their Facebook Pages.
                        </p>
                    </div>
                </section>

                {/* 02 Description */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--primary)]/10">
                            <Layers className="w-4.5 h-4.5 text-[var(--primary)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                02
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Description of Service</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>Vyxel Flow is an AI-powered automation platform for Facebook Page owners. The Service provides:</p>
                        <ul className="space-y-2 mt-2">
                            {[
                                <><strong className="text-[var(--text-main)]">Comment Keyword Detection:</strong> Monitors comments on connected Facebook Page posts for configured trigger keywords</>,
                                <><strong className="text-[var(--text-main)]">Automated Public Replies:</strong> Posts acknowledgment comments on behalf of your Page</>,
                                <><strong className="text-[var(--text-main)]">Private Messenger Conversations:</strong> Initiates and manages automated Messenger conversations with users who comment</>,
                                <><strong className="text-[var(--text-main)]">AI Voice Notes:</strong> Generates personalized voice messages in multiple languages</>,
                                <><strong className="text-[var(--text-main)]">Analytics Dashboard:</strong> Provides engagement metrics and conversation insights</>
                            ].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--primary)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* 03 Account */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--accent)]/10">
                            <UserPlus className="w-4.5 h-4.5 text-[var(--accent)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                03
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Account Registration</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>To use the Service, you must:</p>
                        <ul className="space-y-2 mt-2">
                            {['Be at least 18 years of age', 'Provide accurate and complete registration information', 'Maintain the security of your account credentials', 'Be the authorized administrator of any Facebook Page you connect', 'Accept responsibility for all activities under your account'].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-2">
                            We reserve the right to suspend or terminate accounts that violate these terms or Meta's Platform Policies.
                        </p>
                    </div>
                </section>

                {/* 04 Facebook Compliance */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--secondary)]/10">
                            <Globe className="w-4.5 h-4.5 text-[var(--secondary)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                04
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Facebook Platform Compliance</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>By using Vyxel Flow, you acknowledge and agree that:</p>
                        <div className="mt-2 p-4 rounded-xl bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)]">
                            <ul className="space-y-2">
                                {[
                                    "The Service operates under Meta's Platform Terms and Developer Policies",
                                    <>You authorize us to access your Facebook Page data as described in our <Link to="/privacy" className="text-[var(--primary)] hover:underline">Privacy Policy</Link></>,
                                    'You will not use the Service to send spam, unsolicited messages, or harassing content',
                                    'Automated messages comply with Meta\'s 24-hour messaging window policies',
                                    'You may revoke access at any time through your Facebook Settings or our dashboard'
                                ].map((item, i) => (
                                    <li key={i} className="flex items-start gap-2.5">
                                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--secondary)]/60 shrink-0" />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </section>

                {/* 05 Acceptable Use */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--error)]/10">
                            <ShieldAlert className="w-4.5 h-4.5 text-[var(--error)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                05
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Acceptable Use</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            You agree <strong className="text-[var(--text-main)]">not</strong> to use the Service to:
                        </p>
                        <ul className="space-y-2 mt-2">
                            {['Violate any applicable laws or regulations', 'Send deceptive, misleading, or fraudulent messages', 'Impersonate another person or entity', 'Distribute malware, viruses, or harmful content', 'Attempt to reverse-engineer, decompile, or hack the platform', 'Overwhelm the Service with excessive automated requests', 'Collect or harvest user data beyond the scope of your Page management'].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--error)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* 06 Intellectual Property */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--warning)]/10">
                            <Scale className="w-4.5 h-4.5 text-[var(--warning)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                06
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Intellectual Property</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            All content, features, and functionality of the Vyxel Flow platform — including design, code, AI models,
                            logos, and documentation — are owned by Vyxel Flow and protected by intellectual property laws.
                        </p>
                        <p>
                            You retain ownership of all content you upload (product catalogs, images, business information). By
                            uploading content, you grant us a limited license to use it solely for providing the Service.
                        </p>
                    </div>
                </section>

                {/* 07 Disclaimers */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-orange-500/10">
                            <AlertTriangle className="w-4.5 h-4.5 text-orange-500" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                07
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Service Availability & Disclaimers</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            The Service is provided <strong className="text-[var(--text-main)]">"as is"</strong> and{' '}
                            <strong className="text-[var(--text-main)]">"as available"</strong> without warranties of any kind. We do not guarantee:
                        </p>
                        <ul className="space-y-2 mt-2">
                            {['Uninterrupted or error-free operation', 'That AI-generated responses will be 100% accurate', 'Compatibility with all Facebook Page configurations', 'Specific conversion rates or business outcomes'].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-orange-500/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-2">
                            We are not responsible for changes to the Facebook/Meta Platform that may affect Service functionality. We
                            will make reasonable efforts to adapt to platform changes.
                        </p>
                    </div>
                </section>

                {/* 08 Liability */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-rose-500/10">
                            <XCircle className="w-4.5 h-4.5 text-rose-500" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                08
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Limitation of Liability</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            To the maximum extent permitted by law, Vyxel Flow shall not be liable for any indirect, incidental,
                            special, consequential, or punitive damages, including but not limited to loss of revenue, data, or business
                            opportunities, arising from your use of the Service.
                        </p>
                        <p>
                            Our total liability for any claim shall not exceed the amount you paid for the Service in the 12 months
                            preceding the claim.
                        </p>
                    </div>
                </section>

                {/* 09 Termination */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--text-muted)]/10">
                            <XCircle className="w-4.5 h-4.5 text-[var(--text-muted)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                09
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Termination</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>Either party may terminate this agreement at any time:</p>
                        <ul className="space-y-2 mt-2">
                            {[
                                <><strong className="text-[var(--text-main)]">By You:</strong> Delete your account from the Settings page or contact us via email</>,
                                <><strong className="text-[var(--text-main)]">By Us:</strong> We may suspend or terminate accounts that violate these terms, with notice when possible</>
                            ].map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--text-muted)]/60 shrink-0" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-2">
                            Upon termination, your right to use the Service ceases immediately. Data deletion follows the timeline
                            described in our{' '}
                            <Link to="/privacy" className="text-[var(--primary)] hover:underline">
                                Privacy Policy
                            </Link>.
                        </p>
                    </div>
                </section>

                {/* 10 Changes */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--secondary)]/10">
                            <RefreshCw className="w-4.5 h-4.5 text-[var(--secondary)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                10
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Changes to Terms</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            We may revise these Terms at any time by posting an updated version on this page. Material changes will be
                            communicated via email or dashboard notification. Continued use after changes constitutes acceptance of the
                            revised terms.
                        </p>
                    </div>
                </section>

                {/* 11 Governing Law */}
                <section className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--border-color)] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 pt-6 pb-4 border-b border-[var(--border-subtle)]">
                        <div className="p-2 rounded-xl bg-[var(--accent)]/10">
                            <Gavel className="w-4.5 h-4.5 text-[var(--accent)]" />
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[0.65rem] font-bold text-[var(--text-muted)] bg-[var(--bg-hover)] px-2 py-0.5 rounded">
                                11
                            </span>
                            <h2 className="text-lg font-bold text-[var(--text-main)] tracking-tight">Governing Law</h2>
                        </div>
                    </div>
                    <div className="px-6 py-5 space-y-3 text-sm text-[var(--text-muted)] leading-relaxed">
                        <p>
                            These Terms shall be governed by and construed in accordance with applicable laws. Any disputes shall be
                            resolved through good-faith negotiation first, and if necessary, through binding arbitration.
                        </p>
                    </div>
                </section>

                {/* ── Contact Box ── */}
                <div className="legal-section rounded-2xl bg-[var(--bg-surface)]/50 backdrop-blur-xl border border-[var(--accent)]/20 p-8 text-center">
                    <div className="inline-flex p-3 rounded-xl bg-[var(--accent)]/10 mb-4">
                        <Mail className="w-6 h-6 text-[var(--accent)]" />
                    </div>
                    <h3 className="text-lg font-bold text-[var(--text-main)] mb-1">Have questions about these terms?</h3>
                    <p className="text-sm text-[var(--text-muted)] mb-4">We're transparent and here to help.</p>
                    <a
                        href="mailto:rex.legend13@gmail.com"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold hover:bg-[var(--accent-hover)] transition-colors shadow-lg shadow-[var(--glow-primary)]"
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
                        <Link to="/terms" className="text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--accent)]">Terms</Link>
                        <Link to="/data-deletion" className="text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors">Data Deletion</Link>
                    </div>
                    <span className="font-mono text-[0.6rem] text-[var(--text-subtle)]">© 2026 VYXEL FLOW</span>
                </div>
                <div className="mt-6 h-[2px] bg-gradient-to-r from-[var(--primary)] via-[var(--secondary)] to-[var(--accent)] rounded-full opacity-40" />
            </footer>
        </div>
    );
};

export default TermsOfService;
