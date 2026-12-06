/**
 * PreviewNavbar — Exact replica of production Navbar.tsx
 *
 * Real structure (from Navbar.tsx lines 71-243):
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ LEFT                        CENTER                        RIGHT     │
 * │ [SbToggle][Lottie][AcctSwitcher][÷]  [SearchBar]  [Agent][Bell][÷][Profile]│
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * Each element matched from source code:
 *
 * SbToggle:  h-9 w-9 rounded-xl bg-[#202128] border-white/[0.05]
 *            PanelLeftClose icon, text-[#c5f04a] shadow-[0_0_15px_rgba(197,240,74,0.1)]
 *
 * Lottie:    h-9 w-9 rounded-xl bg-[#202128] border-white/[0.05]
 *            Inner animated logo square
 *
 * AcctSwitcher (compact=true, lines 166-261):
 *   Trigger: h-8 px-2 gap-2 rounded-xl bg-white/[0.04] border-white/[0.08]
 *     PageAvatar: h-6 w-6 rounded-lg ring-1 ring-white/[0.08] bg-white/[0.03]
 *       UserOverlay: absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-lg ring-2 ring-[#0f0f11]
 *     PageLabel: text-[10px] font-bold tracking-tight text-zinc-100 (compact mobile)
 *     ChevronDown: h-3.5 w-3.5 text-zinc-500
 *
 * Divider:   h-5 w-px bg-white/[0.06] mx-1
 *
 * Search:    max-w-md centered, h-9 rounded-xl bg-[#202128] border-white/[0.05]
 *            Search icon left, "Search features..." placeholder, Slash kbd right
 *
 * Agent:     h-9 px-4 rounded-xl, gradient bg, Bot icon + "Agent" text
 *
 * Bell:      h-9 w-9 rounded-xl, gradient bg, Bell icon
 *   Badge:   absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px]
 *            bg-gradient-to-br from-[#ff5a5f] to-[#e01e37]
 *            border-2 border-[#1a1b23] text-[10px] font-bold
 *
 * ProfileDropdown trigger (lines 185-225):
 *   Button:  rounded-full p-1 pr-2.5, gradient bg, border-white/[0.05]
 *     Avatar: w-7 h-7 rounded-full bg-[#1a1b23] border-white/[0.08]
 *     ChevronDown: w-3.5 h-3.5 text-neutral-400
 */

import {
  Search, Bell, Bot, Slash, PanelLeftClose, ChevronDown
} from 'lucide-react';
import { cn } from '../../../../utils/cn';

const DEFAULT_AVATAR = 'https://storage.vyxelflow.com/object/public/Defaults/new_users_avatar_banners/default_avatar.png';

const PreviewNavbar = () => (
  <div
    className={cn(
      'flex items-center h-10 sm:h-11 px-2.5 sm:px-4',
      'rounded-b-[1rem] sm:rounded-b-[1.5rem]',
      'bg-gradient-to-r from-[#1d1e26] via-[#15161c] to-[#0a0b0f]'
    )}
    style={{
      borderBottom: '1px solid rgba(255,255,255,0.04)',
      boxShadow: '0 8px 48px rgba(0,0,0,0.6)',
    }}
  >
    {/* ═══ LEFT ═══ */}
    <div className="flex items-center gap-1.5 min-w-0">
      {/* Sidebar toggle — Navbar.tsx line 96-110 */}
      <div className="hidden sm:flex items-center justify-center h-7 w-7 rounded-xl bg-[#202128] border border-white/[0.05] text-[#c5f04a] shadow-[0_0_15px_rgba(197,240,74,0.1)] shrink-0">
        <PanelLeftClose className="w-3.5 h-3.5" />
      </div>

      {/* Lottie Logo — Navbar.tsx line 113-120 */}
      <div className="hidden sm:flex items-center justify-center w-7 h-7 rounded-xl bg-[#202128] border border-white/[0.05] shrink-0 overflow-hidden">
        <div className="w-4 h-4 rounded bg-gradient-to-br from-[#c5f04a] to-[#9bc023]" />
      </div>

      {/* AccountPageSwitcher (compact) — AccountPageSwitcher.tsx lines 160-262 */}
      <div className={cn(
        'flex items-center gap-1.5 sm:gap-2 h-7 sm:h-8 px-1.5 sm:px-2 rounded-lg sm:rounded-xl',
        'bg-white/[0.04] border border-white/[0.08]'
      )}>
        {/* Page avatar with user overlay — lines 176-222 */}
        <div className="relative rounded-lg sm:rounded-xl ring-1 ring-white/[0.08] bg-white/[0.03] h-5 w-5 sm:h-6 sm:w-6 overflow-hidden shrink-0">
          {/* Page initials */}
          <div className="flex h-full w-full items-center justify-center text-[7px] sm:text-[9px] font-black text-zinc-300 bg-gradient-to-br from-[#C4F500] to-[#9ABF00]">
            G
          </div>
          {/* User avatar overlay — lines 199-221 */}
          <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 sm:h-3.5 sm:w-3.5 overflow-hidden rounded-lg ring-[1.5px] sm:ring-2 ring-[#0f0f11]">
            <img
              src={DEFAULT_AVATAR}
              alt="User"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* Page name — lines 245-254 (compact mobile) */}
        <div className="flex flex-col min-w-0 max-w-[50px] sm:max-w-[80px]">
          <span className="truncate text-[8px] sm:text-[10px] font-bold tracking-tight text-zinc-100 leading-tight">
            Gasmi Page
          </span>
          <span className="truncate text-[6px] sm:text-[7px] font-medium uppercase tracking-wide text-zinc-400/50 leading-none">
            Account
          </span>
        </div>

        {/* ChevronDown */}
        <ChevronDown className="h-3 w-3 text-zinc-500 shrink-0" />
      </div>

      {/* Divider — Navbar.tsx line 128 */}
      <div className="hidden sm:block h-4 w-px bg-white/[0.06] mx-0.5 sm:mx-1 shrink-0" />
    </div>

    {/* ═══ CENTER — Search — Navbar.tsx lines 132-153 ═══ */}
    <div className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-[180px] lg:max-w-[220px] px-2">
      <div className="relative w-full flex items-center">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-neutral-500" />
        <div className={cn(
          'w-full h-7 pl-7 pr-8 rounded-xl text-[9px] sm:text-[10px] font-medium',
          'bg-[#202128] border border-white/[0.05] text-neutral-600',
          'flex items-center'
        )}>
          Search features...
        </div>
        <div className="absolute inset-y-0 right-0 pr-2 flex items-center pointer-events-none">
          <kbd className="flex items-center justify-center w-4 h-4 rounded-md bg-white/[0.05] border border-white/[0.04] text-neutral-500">
            <Slash className="w-2 h-2" />
          </kbd>
        </div>
      </div>
    </div>

    {/* ═══ RIGHT — Navbar.tsx lines 156-241 ═══ */}
    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
      {/* Agent button — lines 169-195 */}
      <div className={cn(
        'group relative h-7 px-2 sm:px-3 rounded-lg sm:rounded-xl flex items-center gap-1.5 border text-[9px] sm:text-[10px] font-medium overflow-hidden',
        'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400',
        'shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
      )}>
        <div className="absolute inset-0 rounded-lg sm:rounded-xl bg-gradient-to-tr from-transparent via-[#c5f04a]/[0.05] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
        <Bot className="w-3 h-3 sm:w-3.5 sm:h-3.5 relative z-10" />
        <span className="hidden sm:inline relative z-10 tracking-wide">Agent</span>
      </div>

      {/* Bell — lines 198-228 */}
      <div className={cn(
        'group relative flex items-center justify-center h-7 w-7 rounded-lg sm:rounded-xl border',
        'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400',
        'shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
      )}>
        <div className="absolute inset-0 rounded-lg sm:rounded-xl bg-gradient-to-tr from-transparent via-white/[0.05] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
        <Bell className="w-3 h-3 sm:w-3.5 sm:h-3.5 relative z-10" />
        {/* Notification badge — lines 223-227 */}
        <span className="absolute -top-1 -right-1 min-w-[13px] h-[13px] sm:min-w-[15px] sm:h-[15px] px-0.5 flex items-center justify-center rounded-full bg-gradient-to-br from-[#ff5a5f] to-[#e01e37] border-[1.5px] sm:border-2 border-[#15161c] text-[6px] sm:text-[7px] font-bold text-white z-20 shadow-[0_0_14px_rgba(224,30,55,0.8)]">
          5
        </span>
      </div>

      {/* Divider — line 238 */}
      <div className="hidden sm:block h-4 w-px bg-white/[0.06] mx-0.5" />

      {/* ProfileDropdown trigger — ProfileDropdown.tsx lines 185-225 */}
      {/* Real: rounded-full, p-1 pr-2.5, gradient-to-b bg, avatar + ChevronDown */}
      <div className={cn(
        'flex items-center gap-1.5 p-0.5 sm:p-1 pr-1 sm:pr-2 rounded-full border overflow-hidden',
        'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400',
        'shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
      )}>
        <div className="relative z-10 w-5 h-5 sm:w-6 sm:h-6 rounded-full overflow-hidden bg-[#1a1b23] border border-white/[0.08] flex-shrink-0">
          <img
            src={DEFAULT_AVATAR}
            alt="Profile"
            className="w-full h-full object-cover"
          />
        </div>
        <ChevronDown className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-neutral-400 relative z-10" />
      </div>
    </div>
  </div>
);

export default PreviewNavbar;
