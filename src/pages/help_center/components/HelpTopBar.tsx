/**
 * Help Center · HelpTopBar
 * ─────────────────────────────────────────────────────────────────────────
 * Fixed top bar: brand (logo + "Help Center" golden badge), mobile menu
 * trigger, and the "Open Dashboard" CTA. Solid dark surface — no blur.
 */

import { Menu, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function HelpTopBar({ onMenuClick }: { onMenuClick: () => void }) {
    return (
        <header className="fixed top-0 inset-x-0 z-30 h-16 bg-[#16171d] border-b border-white/[0.08]">
            <div className="max-w-[1400px] mx-auto h-full px-4 sm:px-6 flex items-center gap-3">
                {/* Mobile nav trigger */}
                <button
                    onClick={onMenuClick}
                    className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-white/[0.06] text-zinc-300"
                    aria-label="Open navigation"
                >
                    <Menu className="w-5 h-5" />
                </button>

                {/* Brand */}
                <Link to="/help" className="flex items-center gap-2.5 group">
                    <img src="/vyxel-logo.png" alt="VyxelFlow" className="w-8 h-8 rounded-lg object-contain" />
                    <span className="text-[15px] font-bold text-zinc-100 tracking-tight hidden sm:inline">
                        VyxelFlow
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-full px-2.5 py-1">
                        Help Center
                    </span>
                </Link>

                <div className="flex-1" />

                {/* CTA */}
                <a
                    href="https://app.vyxelflow.com/dashboard"
                    className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0a0a0e] bg-gradient-to-r from-[#fbbf24] to-[#c5a030] hover:from-[#fcd34d] hover:to-[#d4af37] rounded-lg px-3.5 py-2 transition-all shadow-[0_2px_20px_-4px_rgba(197,160,48,0.4)]"
                >
                    Open Dashboard
                    <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
            </div>
        </header>
    );
}
