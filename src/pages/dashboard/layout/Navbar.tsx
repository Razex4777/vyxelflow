/**
 * Dashboard Navbar Component
 * Deep dark design with profile dropdown (extracted to ProfileDropdown.tsx)
 */

import { useRef, useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Menu,
  Search,
  Bot,
  PanelLeftClose,
  PanelLeftOpen,
  MousePointer2,
  Bell,
  BrainCircuit,
} from 'lucide-react';
import { Player } from '@lottiefiles/react-lottie-player';
import { cn } from '../../../utils/cn';
import type { SidebarMode } from './hooks/useSidebarDrag';
import { AccountPageSwitcher } from '../components/AccountPageSwitcher';
import { NotificationPanel } from '../Notifications';
import { useNotifications } from '../../../hooks/useNotifications';
import { useOwnerInboxBadge } from '../../../hooks/useOwnerInboxBadge';
import { useUrgenceBadge } from '../../../hooks/useUrgenceBadge';
import { usePage } from '../../../global/contexts/PageContext';
import { useDirectorStatus } from '../dashboard_agent/director';
import { useAgentIsBusy } from '../dashboard_agent/AgentChatContext';
import ProfileDropdown from './ProfileDropdown';
import { VersionUpdater } from './VersionUpdater';
import { SearchCommandPalette } from './search';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface NavbarProps {
  navbarHeight: number;
  isDesktop: boolean;
  isCollapsed: boolean;
  mode: SidebarMode;
  isAgentOpen: boolean;
  onMobileMenuOpen: () => void;
  onToggleCollapse: () => void;
  onToggleAgent: () => void;
}

/* ------------------------------------------------------------------ */
/*  Navbar                                                             */
/* ------------------------------------------------------------------ */

export const Navbar = ({
  navbarHeight,
  isDesktop,
  isCollapsed,
  mode,
  isAgentOpen,
  onMobileMenuOpen,
  onToggleCollapse,
  onToggleAgent,
}: NavbarProps) => {
  const bellRef = useRef<HTMLButtonElement>(null);
  const { unreadCount, isOpen: notifOpen, setIsOpen: setNotifOpen } = useNotifications();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { selectedPageId } = usePage();
  const pendingGapCount = useOwnerInboxBadge(selectedPageId);
  const urgenceCount = useUrgenceBadge(selectedPageId);
  const agentBusy = useAgentIsBusy();
  const director = useDirectorStatus(selectedPageId, undefined, agentBusy);
  const isOwnerInboxActive = pathname.startsWith('/dashboard/owner-inbox');

  // Global keyboard shortcut: / or Ctrl/Cmd+K to open search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      // Bail out if the user is typing in an editable field
      if (
        target.isContentEditable ||
        target.closest('[contenteditable="true"]') ||
        target.matches('input, textarea, select, [role="textbox"]')
      ) {
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        setIsSearchOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  // Browser Tab Notification Ping
  useEffect(() => {
    const baseTitle = 'Vyxel Flow Dashboard';
    if (unreadCount > 0) {
      document.title = `(${unreadCount}) ${baseTitle}`;
    } else {
      document.title = baseTitle;
    }
    
    return () => { document.title = baseTitle; };
  }, [unreadCount]);

  return (
    <header
      className={cn(
        'fixed top-0 left-0 right-0 z-[75] flex items-center px-2.5 sm:px-4 md:px-5 transition-all duration-300',
        'rounded-b-[1.25rem] sm:rounded-b-[2rem]',
        'bg-gradient-to-r from-[#1d1e26] via-[#15161c] to-[#0a0b0f]'
      )}
      style={{
        height: navbarHeight,
        borderBottom: '1px solid rgba(255,255,255,0.04)',
        boxShadow: '0 8px 48px rgba(0,0,0,0.6)',
      }}
    >
      {/* ═══ LEFT ═══ */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        {/* Mobile menu */}
        <button
          onClick={onMobileMenuOpen}
          className="lg:hidden p-2 sm:p-2.5 rounded-lg sm:rounded-xl bg-white/[0.04] text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-all border border-white/[0.04] active:scale-95 shrink-0"
          aria-label="Open menu"
        >
          <Menu className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </button>

        {/* Desktop sidebar toggle */}
        <button
          onClick={onToggleCollapse}
          aria-label={mode === 'expanded' ? 'Collapse sidebar' : mode === 'collapsed' ? 'Expand sidebar on hover' : 'Pin sidebar'}
          className={cn(
            'group relative hidden lg:flex items-center justify-center h-9 w-9 rounded-xl transition-all duration-300',
            'bg-[#202128] border border-white/[0.05]',
            mode === 'expanded' ? 'text-[#c5f04a] shadow-[0_0_15px_rgba(197,240,74,0.1)]' : 'text-neutral-500',
            'hover:bg-[#252630] hover:text-white hover:border-white/[0.1]',
            isCollapsed && mode !== 'expanded' && 'bg-[#16171d] text-neutral-400'
          )}
        >
          {mode === 'expanded' && <PanelLeftClose className="w-[18px] h-[18px] transition-transform duration-500" />}
          {mode === 'collapsed' && <PanelLeftOpen className="w-[18px] h-[18px] transition-transform duration-500" />}
          {mode === 'hover' && <MousePointer2 className="w-[18px] h-[18px] transition-transform duration-500" />}
          {/* Custom tooltip */}
          <span className="kb-tooltip kb-tooltip-bottom">
            {mode === 'expanded' ? 'Collapse sidebar' : mode === 'collapsed' ? 'Expand on hover' : 'Pin sidebar'}
          </span>
        </button>

        {/* Lottie Logo */}
        <div className="hidden lg:flex items-center justify-center w-9 h-9 rounded-xl bg-[#202128] border border-white/[0.05] shrink-0 overflow-hidden">
          <Player
            autoplay
            loop
            src="https://assets-v2.lottiefiles.com/a/1869325c-1171-11ee-a3d3-e7002b76b3ed/7tGVS7GbX9.json"
            className="w-6 h-6"
          />
        </div>

        {/* Account Switcher */}
        <div className="flex items-center ml-0 sm:ml-0.5 min-w-0">
          <AccountPageSwitcher compact={!isDesktop} />
        </div>

        {/* Divider */}
        <div className="hidden sm:block h-5 w-px bg-white/[0.06] mx-0.5 sm:mx-1 shrink-0" />
      </div>

      {/* ═══ CENTER — Search ═══ */}
      <div className="hidden lg:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md px-4">
        <button
          onClick={() => setIsSearchOpen(true)}
          className="relative w-full group cursor-text"
        >
          <div className="relative flex items-center">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 group-hover:text-[#c5f04a] transition-colors duration-300" />
            <div
              className={cn(
                'w-full h-9 pl-10 pr-11 rounded-xl text-[13px] font-medium transition-all duration-300 flex items-center',
                'bg-[#202128] border border-white/[0.05] text-neutral-600',
                'hover:bg-[#252630] hover:border-white/[0.08] hover:text-neutral-400'
              )}
            >
              Search pages, skills, protocols...
            </div>
            <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none">
              <kbd className="hidden sm:flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.04] text-[10px] text-neutral-500 font-mono">
                <span>⌘</span>K
              </kbd>
            </div>
          </div>
        </button>
      </div>

      {/* ═══ RIGHT ═══ */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0 ml-auto">
        {/* Mobile Search */}
        <button
          onClick={() => setIsSearchOpen(true)}
          className="lg:hidden flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl bg-white/[0.04] border border-white/[0.04] text-neutral-500 hover:text-white hover:bg-white/[0.08] transition-all active:scale-95"
          aria-label="Search"
        >
          <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        {/* Vercel Update Delivery Pulse */}
        <VersionUpdater />

        {/* Owner Inbox — unified inbox for questions, urgence & safety */}
        {(() => {
          const totalCount = pendingGapCount + urgenceCount;
          const hasUrgence = urgenceCount > 0;
          return (
            <button
              onClick={() => navigate('/dashboard/owner-inbox')}
              className={cn(
                'group relative flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl border transition-all duration-300 active:scale-95',
                isOwnerInboxActive
                  ? 'bg-[#c5f04a]/[0.12] border-[#c5f04a]/30 text-[#c5f04a] shadow-[0_0_20px_rgba(197,240,74,0.15)] ring-1 ring-inset ring-[#c5f04a]/20'
                  : 'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400 hover:border-[#c5f04a]/40 hover:bg-white/[0.08] shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
              )}
              aria-label="Owner Inbox"
            >
              {!isOwnerInboxActive && (
                <div className="absolute inset-0 rounded-lg sm:rounded-xl bg-gradient-to-tr from-transparent via-[#c5f04a]/[0.05] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
              )}

              <BrainCircuit className={cn(
                'w-3.5 h-3.5 sm:w-4 sm:h-4 relative z-10 transition-all duration-300',
                isOwnerInboxActive
                  ? 'drop-shadow-[0_0_8px_rgba(197,240,74,0.6)]'
                  : 'group-hover:text-[#c5f04a] group-hover:drop-shadow-[0_0_8px_rgba(197,240,74,0.4)]'
              )} />

              {totalCount > 0 && (
                <span className={cn(
                  'absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] sm:min-w-[18px] sm:h-[18px] px-1 flex items-center justify-center rounded-full border-2 border-[#1a1b23] text-[9px] sm:text-[10px] font-bold z-20',
                  hasUrgence
                    ? 'bg-gradient-to-br from-[#ff5a5f] to-[#e01e37] text-white shadow-[0_0_14px_rgba(224,30,55,0.8)] animate-pulse'
                    : 'bg-gradient-to-br from-[#c5f04a] to-[#9bc534] text-[#0a0b0d] shadow-[0_0_14px_rgba(197,240,74,0.6)]'
                )}>
                  {totalCount > 99 ? '99+' : totalCount}
                </span>
              )}
              {/* Custom tooltip */}
              <span className="kb-tooltip kb-tooltip-bottom">
                Owner Inbox — questions, urgence & safety
              </span>
            </button>
          );
        })()}

        {/* AI Agent Toggle */}
        <button
          onClick={onToggleAgent}
          className={cn(
            'group relative h-8 sm:h-9 px-3 sm:px-4 rounded-lg sm:rounded-xl flex items-center gap-1.5 sm:gap-2 transition-all duration-300 active:scale-95 shrink-0 border text-[11px] sm:text-xs font-medium',
            isAgentOpen
              ? 'bg-[#c5f04a]/[0.12] border-[#c5f04a]/30 text-[#c5f04a] shadow-[0_0_20px_rgba(197,240,74,0.15)] ring-1 ring-inset ring-[#c5f04a]/20'
              : 'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400 hover:border-[#c5f04a]/40 hover:bg-white/[0.08] shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
          )}
        >
          {/* Subtle inner glare for glass effect on hover */}
          {!isAgentOpen && (
            <div className="absolute inset-0 rounded-lg sm:rounded-xl bg-gradient-to-tr from-transparent via-[#c5f04a]/[0.05] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
          )}

          <Bot
            className={cn(
              'w-3.5 h-3.5 sm:w-4 sm:h-4 transition-all duration-300 relative z-10',
              isAgentOpen
                ? 'drop-shadow-[0_0_8px_rgba(197,240,74,0.6)]'
                : 'group-hover:text-[#c5f04a] group-hover:drop-shadow-[0_0_8px_rgba(197,240,74,0.4)]'
            )}
          />
          <span className={cn(
            "hidden sm:inline relative z-10 transition-colors duration-300 tracking-wide",
            !isAgentOpen && "group-hover:text-white"
          )}>Agent</span>

          {/* Director status dot — golden pulse while reviewing, solid gold when scheduled */}
          {director.enabled && (
            <span className="absolute top-1 right-1 flex h-2 w-2 z-20">
              {director.running && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c5f04a] opacity-70" />}
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#c5f04a] ring-2 ring-[#0a0b0d]" />
            </span>
          )}
          {/* Director tooltip — anchored to the Agent button, not the dot */}
          {director.enabled && (
            <span className="kb-tooltip kb-tooltip-bottom">
              {/* director.label already covers all states (Reviewing… / Paused · agent
                  busy / Next in 3h) — nextRunLabel is null in the pending+busy held
                  state and would render "next review null". */}
              {director.running ? 'Director is reviewing…' : `Director on · ${director.label}`}
            </span>
          )}
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            ref={bellRef}
            onClick={() => setNotifOpen(!notifOpen)}
            className={cn(
              'group relative flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl border transition-all duration-300 active:scale-95',
              notifOpen
                ? 'bg-white/[0.08] border-white/[0.1] text-white shadow-[0_0_20px_rgba(255,255,255,0.05)] ring-1 ring-inset ring-white/[0.05]'
                : 'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400 hover:border-white/[0.1] hover:bg-white/[0.08] shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
            )}
            aria-label="Notifications"
          >
            {/* Subtle inner glare for glass effect on hover */}
            {!notifOpen && (
              <div className="absolute inset-0 rounded-lg sm:rounded-xl bg-gradient-to-tr from-transparent via-white/[0.05] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
            )}
            
            <Bell className={cn(
              'w-3.5 h-3.5 sm:w-4 sm:h-4 relative z-10 transition-all duration-300',
              notifOpen 
                ? 'drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]' 
                : 'group-hover:text-white group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.2)]'
            )} />
            
            {/* Redesigned Notification Ping */}
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] sm:min-w-[18px] sm:h-[18px] px-1 flex items-center justify-center rounded-full bg-gradient-to-br from-[#ff5a5f] to-[#e01e37] border-2 border-[#1a1b23] text-[9px] sm:text-[10px] font-bold text-white z-20 shadow-[0_0_14px_rgba(224,30,55,0.8)]">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <NotificationPanel
            isOpen={notifOpen}
            onClose={() => setNotifOpen(false)}
            bellRef={bellRef}
          />
        </div>

        {/* Divider before profile */}
        <div className="hidden sm:block h-5 w-px bg-white/[0.06] mx-0.5" />

        {/* Profile Dropdown */}
        <ProfileDropdown />
      </div>

      {/* Search Command Palette */}
      <SearchCommandPalette
        open={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
      />
    </header>
  );
};
