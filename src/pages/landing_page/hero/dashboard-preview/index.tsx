/**
 * DashboardPreview — Faithful visual replica of the real Vyxel Flow dashboard
 * Split into subcomponents: PreviewNavbar, PreviewSidebar, PreviewContent
 */

import { motion } from 'motion/react';
import PreviewNavbar from './PreviewNavbar';
import PreviewSidebar from './PreviewSidebar';
import PreviewContent from './PreviewContent';

const DashboardPreview = () => (
  <motion.div
    initial={{ y: 60, opacity: 0, scale: 0.96 }}
    animate={{ y: 0, opacity: 1, scale: 1 }}
    transition={{ delay: 0.8, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
    className="relative w-full max-w-[1400px] mx-auto"
  >
    {/* Browser Chrome */}
    <div className="relative rounded-xl sm:rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0a0b0f] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">

      {/* ── macOS Title Bar ── */}
      <div className="flex items-center justify-between h-8 sm:h-10 px-3 sm:px-4 bg-[#12131a] border-b border-white/[0.04]">
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
          <div className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
          <div className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/[0.04] border border-white/[0.04]">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span className="text-[9px] text-neutral-500 font-mono">app.vyxelflow.com/dashboard</span>
        </div>
        <div className="w-16" />
      </div>

      {/* ── Dashboard Body ── */}
      <div className="flex min-h-[300px] sm:min-h-[380px] lg:min-h-[420px]">
        {/* Sidebar */}
        <PreviewSidebar />

        {/* Main content area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <PreviewNavbar />
          <PreviewContent />
        </div>
      </div>
    </div>

    {/* ── Bottom Blur / Fade Mask ── */}
    <div className="absolute bottom-0 left-0 right-0 h-36 sm:h-44 bg-gradient-to-t from-[#0a0f1d] via-[#0a0f1d]/80 to-transparent pointer-events-none z-10" />
    <div className="absolute -bottom-4 left-[10%] right-[10%] h-20 rounded-[50%] bg-[#0a0f1d] blur-2xl pointer-events-none z-[5]" />
  </motion.div>
);

export default DashboardPreview;
