/**
 * PreviewSidebar — Pixel-perfect replica of the real dashboard sidebar
 * 
 * Real sidebar reference:
 * - Logo: rounded-full, ring-2 ring-[#c5f04a]/20, actual Vyxel logo image
 * - ModeSwitcher: gradient orb pill with ChevronsUpDown
 * - Navigation: group headers (10px bold uppercase tracking-widest text-white/40)
 * - Items: rounded-xl, px-3 py-2.5, 13px font, gap-3.5, ChevronDown
 * - Children: border-dashed ml-2.5 pl-2 nesting
 * - Billing: amber-500 themed (NOT lime), Crown icon
 * - User: rounded-xl avatar, font-black name, uppercase tracking-widest email
 */

import {
  LayoutGrid, Plug, Facebook, Instagram, Send,
  Bot, FileText, Workflow, Brain, Shield,
  Crown, ChevronsUpDown, ChevronDown, LogOut
} from 'lucide-react';
import { cn } from '../../../../utils/cn';

/* ─── Nav Item — matches exact real sidebar styles ─── */
const NavItem = ({
  icon: Icon, label, active = false, badge, hasChevron = false
}: {
  icon: React.ElementType; label: string; active?: boolean;
  badge?: string; hasChevron?: boolean;
}) => (
  <div className={cn(
    'w-full flex items-center justify-between rounded-xl transition-all duration-300 border',
    'px-3 py-2',
    active
      ? 'bg-white/[0.08] border-white/[0.05] text-white shadow-sm'
      : 'text-neutral-400 border-transparent'
  )}>
    <div className="flex items-center gap-3">
      <Icon className={cn(
        'w-[14px] h-[14px] transition-all',
        active && 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]'
      )} />
      <span className={cn(
        'text-[11px] transition-all',
        active ? 'font-semibold tracking-wide' : 'font-medium'
      )}>
        {label}
      </span>
    </div>
    <div className="flex items-center gap-1.5">
      {badge && (
        <span className={cn(
          'text-[7px] font-bold px-1.5 py-0.5 rounded shadow-sm',
          badge === 'New' ? 'bg-emerald-500/10 text-emerald-400' :
          'bg-white/5 text-white/30'
        )}>
          {badge}
        </span>
      )}
      {hasChevron && <ChevronDown className="w-3 h-3 text-white/50" />}
    </div>
  </div>
);

/* ─── Group Label — matches real: 10px bold uppercase tracking-widest text-white/40 ─── */
const GroupLabel = ({ label }: { label: string }) => (
  <h3 className="text-[8px] font-bold uppercase tracking-widest mb-2 mt-3 px-2 text-white/40">
    {label}
  </h3>
);

const PreviewSidebar = () => (
  <div className="hidden sm:flex flex-col w-40 lg:w-48 bg-gradient-to-b from-[#1d1e26] via-[#15161c] to-[#0a0b0f] border-r border-white/[0.04] overflow-hidden">

    {/* ── Logo Area — matches real: h-16, rounded-full, ring-2 ring-[#c5f04a]/20 ── */}
    <div className="h-12 flex items-center px-4 gap-2.5 border-b border-white/[0.04] shrink-0">
      <div className="relative w-7 h-7 rounded-full flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#20212b] to-[#1a1b23] ring-2 ring-[#c5f04a]/20 shadow-[0_0_15px_rgba(197,240,74,0.1)]">
        <img
          src="/vyxel-logo-transparent.webp"
          alt="Vyxel"
          className="w-4 h-4 object-contain"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
      </div>
      <div className="flex flex-col">
        <span className="font-semibold text-[11px] tracking-tight leading-none text-white">
          Vyxel
        </span>
        <span className="text-[8px] font-medium tracking-wide mt-0.5 text-white/60">AI Dashboard</span>
      </div>
    </div>

    {/* ── ModeSwitcher — gradient orb + ChevronsUpDown ── */}
    <div className="px-3 py-2.5 border-b border-white/[0.04]">
      <div className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-gradient-to-br from-[#1d1e26] to-[#0a0f16] border border-white/[0.08] shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 overflow-hidden bg-[#111] shadow-[inset_0px_1px_1px_rgba(0,0,0,0.5)] border border-white/[0.05]">
            <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] shadow-[inset_0px_1px_1px_rgba(255,255,255,0.4)]" />
          </div>
          <span className="text-[10px] font-semibold text-[#E9E9EB] truncate tracking-tight">
            Vyxel Flow
          </span>
        </div>
        <ChevronsUpDown className="w-3 h-3 text-[#8E8E93]" />
      </div>
    </div>

    {/* ── Navigation ── */}
    <div className="flex-1 min-h-0 overflow-hidden pt-1 pb-3 space-y-0.5 px-2.5">
      <GroupLabel label="Main" />
      <NavItem icon={LayoutGrid} label="Dashboard" active />
      <NavItem icon={Plug} label="Integrations" hasChevron />

      <GroupLabel label="Insights" />
      <NavItem icon={Facebook} label="Facebook" hasChevron />
      <NavItem icon={Instagram} label="Instagram" badge="Soon" hasChevron />
      <NavItem icon={Send} label="WhatsApp" badge="Soon" hasChevron />
      <NavItem icon={Send} label="Telegram" badge="Soon" hasChevron />

      <GroupLabel label="System" />
      <NavItem icon={Bot} label="AI Settings" hasChevron />
      <NavItem icon={FileText} label="Protocols" />
      <NavItem icon={Workflow} label="Tools" badge="New" />
      <NavItem icon={Brain} label="Skills" badge="New" />
      <NavItem icon={Shield} label="AI Agent" badge="New" />
    </div>

    {/* ── Bottom: Billing (amber themed) + User ── */}
    <div className="flex flex-col gap-1 mt-auto shrink-0 border-t border-white/[0.04] pt-1.5">
      {/* Billing — amber-500 themed like real sidebar */}
      <div className="px-2.5 pb-1">
        <div className={cn(
          'w-full flex items-center gap-2.5 transition-all rounded-xl p-2.5 relative overflow-hidden',
          'bg-amber-500/[0.08] border border-amber-500/20 text-amber-100'
        )}>
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_0%_0%,rgba(251,191,36,0.15),transparent_60%)]" />
          <Crown className="w-3.5 h-3.5 text-amber-400 relative z-10 fill-amber-400/20" />
          <div className="flex flex-col text-left relative z-10">
            <span className="text-[9px] font-semibold tracking-wide text-amber-100/90">
              Billing & Plans
            </span>
            <span className="text-[7px] text-amber-500/80 font-medium">
              Manage your subscription
            </span>
          </div>
        </div>
      </div>

      {/* User profile — matches real: rounded-xl avatar, font-black, uppercase email */}
      <div className="px-2.5 pb-2">
        <div className="flex items-center gap-2.5">
          <div className="relative w-7 h-7 shrink-0">
            <img
              src="https://storage.vyxelflow.com/object/public/Defaults/new_users_avatar_banners/default_avatar.png"
              alt="User"
              className="rounded-xl object-cover bg-black w-full h-full ring-1 ring-white/10"
            />
            <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[#0d0e14]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[9px] font-black truncate text-white tracking-tight">
              Gasmi M.AbdEl...
            </p>
            <p className="text-[7px] truncate text-white/40 font-bold uppercase tracking-widest">
              RAZEXLOTEET@GMA...
            </p>
          </div>
          <div className="p-1 rounded-lg text-white/30">
            <LogOut className="w-3 h-3" />
          </div>
        </div>
      </div>
    </div>
  </div>
);

export default PreviewSidebar;
