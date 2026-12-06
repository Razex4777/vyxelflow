/**
 * API Gateway Layout — Standalone layout for gateway.vyxelflow.com
 * ==============================================================
 * Visually identical to the main dashboard (same sidebar DNA, Navbar glass,
 * container block, ProfileDropdown, Lottie, Meteors) but independent at /gateway.
 */

import { useState, useEffect, useCallback } from 'react';
import { Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Key, BarChart3, Cpu, BookOpen,
  Shield, X, Menu, LogOut, ExternalLink, Bot,
  PanelLeftClose, PanelLeftOpen, Slash, Search, Bell, MessageSquare,
} from 'lucide-react';
import { Player } from '@lottiefiles/react-lottie-player';
import { cn } from '../../utils/cn';
import { supabase, authService } from '../../supabase';
import { Meteors } from '../../global/components/ui/Meteors';
import ProfileDropdown from '../dashboard/layout/ProfileDropdown';
import { NotificationPanel } from '../dashboard/Notifications';
import { useNotifications } from '../../hooks/useNotifications';
import type { ProfileWithPlan } from '../../supabase/types/profiles.types';

/* ─────────── Navigation Definition ─────────── */
interface NavItem {
  name: string;
  path: string;
  icon: typeof LayoutDashboard;
  badge?: string;
}

const API_NAV: NavItem[] = [
  { name: 'Overview',          path: '/gateway',             icon: LayoutDashboard },
  { name: 'Playground',        path: '/gateway/playground',  icon: MessageSquare, badge: 'NEW' },
  { name: 'API Keys',          path: '/gateway/keys',        icon: Key },
  { name: 'Usage & Analytics', path: '/gateway/usage',       icon: BarChart3 },
  { name: 'Models',            path: '/gateway/models',      icon: Cpu },
  { name: 'Documentation',     path: '/gateway/docs',        icon: BookOpen },
  { name: 'Security',          path: '/gateway/security',    icon: Shield },
];

/* ─────────── Constants (match main dashboard) ─────────── */
const NAVBAR_HEIGHT = 56;
const SIDEBAR_WIDTH = 260;
const SIDEBAR_MIN_WIDTH = 72;
const GAP = 12;

const ApiDashboardLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [userProfile, setUserProfile] = useState<ProfileWithPlan | null>(null);
  const [logoError, setLogoError] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const { unreadCount } = useNotifications();

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1024px)');
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  /* Fetch user profile (same as main dashboard) */
  useEffect(() => {
    let cancelled = false;
    const fetchProfile = async () => {
      try {
        const cached = localStorage.getItem('cache:vyxel_profile');
        if (cached && !cancelled) setUserProfile(JSON.parse(cached));
      } catch {}

      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;

      const { data } = await supabase
        .from('profiles')
        .select(`*, plan:plans(name, price, billing_cycle, max_active_protocols, max_active_tools, max_integrations, benefits, monthly_token_limit)`)
        .eq('id', user.id)
        .single();

      if (data && !cancelled) {
        try { localStorage.setItem('cache:vyxel_profile', JSON.stringify(data)); } catch {}
        setUserProfile(data);
      }
    };
    fetchProfile();
    return () => { cancelled = true; };
  }, []);

  const handleLogout = async () => {
    await authService.signOut();
    navigate('/login');
  };

  const handleNavigate = useCallback((path: string) => {
    navigate(path);
    setIsMobileMenuOpen(false);
  }, [navigate]);

  const currentSidebarWidth = isDesktop ? (isCollapsed ? SIDEBAR_MIN_WIDTH : SIDEBAR_WIDTH) : 0;

  /* Current page label */
  const currentPage = API_NAV.find(n =>
    n.path === '/gateway'
      ? location.pathname === '/gateway'
      : location.pathname.startsWith(n.path)
  )?.name || 'Overview';

  return (
    <div className="h-[100dvh] w-full overflow-hidden font-sans text-zinc-100 relative">
      {/* ── Immersive Dark Background (identical to main dashboard) ── */}
      <div
        className="fixed inset-0 -z-10 bg-[#050508]"
        style={{
          backgroundImage: `
            radial-gradient(circle at 15% 50%, rgba(197, 240, 74, 0.03), transparent 25%),
            radial-gradient(circle at 85% 30%, rgba(29, 30, 38, 0.4), transparent 30%)
          `
        }}
      >
        <Meteors number={15} />
      </div>

      {/* ══════════════════════════════════════════════════════════════
          NAVBAR — Same glass style as main dashboard
          ══════════════════════════════════════════════════════════════ */}
      <header
        className={cn(
          'fixed top-0 left-0 right-0 z-50 flex items-center px-2.5 sm:px-4 md:px-5 transition-all duration-300',
          'rounded-b-[1.25rem] sm:rounded-b-[2rem]',
          'bg-gradient-to-r from-[#1d1e26] via-[#15161c] to-[#0a0b0f]'
        )}
        style={{
          height: NAVBAR_HEIGHT,
          borderBottom: '1px solid rgba(255,255,255,0.04)',
          boxShadow: '0 8px 48px rgba(0,0,0,0.6)',
        }}
      >
        {/* ═══ LEFT ═══ */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          {/* Mobile menu */}
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="lg:hidden p-2 sm:p-2.5 rounded-lg sm:rounded-xl bg-white/[0.04] text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-all border border-white/[0.04] active:scale-95 shrink-0"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>

          {/* Desktop sidebar toggle */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className={cn(
              'hidden lg:flex items-center justify-center h-9 w-9 rounded-xl transition-all duration-300',
              'bg-[#202128] border border-white/[0.05]',
              !isCollapsed ? 'text-[#c5f04a] shadow-[0_0_15px_rgba(197,240,74,0.1)]' : 'text-neutral-500',
              'hover:bg-[#252630] hover:text-white hover:border-white/[0.1]'
            )}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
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

          {/* Page context breadcrumb */}
          <div className="hidden lg:flex items-center gap-2 text-sm ml-1">
            <span className="text-neutral-500 font-medium">API Gateway</span>
            <span className="text-neutral-600">/</span>
            <span className="text-white font-semibold">{currentPage}</span>
          </div>

          {/* Divider */}
          <div className="hidden sm:block h-5 w-px bg-white/[0.06] mx-0.5 sm:mx-1 shrink-0" />
        </div>

        {/* ═══ CENTER — Search ═══ */}
        <div className="hidden lg:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md px-4">
          <div className="relative w-full group">
            <div className="relative flex items-center">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 group-focus-within:text-[#c5f04a] transition-colors duration-300" />
              <input
                type="search"
                placeholder="Search features..."
                className={cn(
                  'w-full h-9 pl-10 pr-11 rounded-xl text-[13px] font-medium outline-none transition-all duration-300',
                  'bg-[#202128] border border-white/[0.05] text-white placeholder:text-neutral-600',
                  'hover:bg-[#252630] hover:border-white/[0.08]',
                  'focus:bg-[#252630] focus:border-[#c5f04a]/30 focus:shadow-[0_0_20px_rgba(197,240,74,0.05)]'
                )}
              />
              <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none">
                <kbd className="hidden sm:flex items-center justify-center w-5 h-5 rounded-md bg-white/[0.05] border border-white/[0.04] text-neutral-500">
                  <Slash className="w-3 h-3" />
                </kbd>
              </div>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT ═══ */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0 ml-auto">
          {/* Mobile Search */}
          <button
            className="lg:hidden flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl bg-white/[0.04] border border-white/[0.04] text-neutral-500 hover:text-white hover:bg-white/[0.08] transition-all active:scale-95"
            aria-label="Search"
          >
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Agent Toggle — goes to /dashboard/agent */}
          <button
            onClick={() => navigate('/dashboard/agent')}
            className={cn(
              'group relative h-8 sm:h-9 px-3 sm:px-4 rounded-lg sm:rounded-xl flex items-center gap-1.5 sm:gap-2 transition-all duration-300 active:scale-95 shrink-0 border text-[11px] sm:text-xs font-medium overflow-hidden',
              'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400 hover:border-[#c5f04a]/40 hover:bg-white/[0.08] shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
            )}
          >
            <div className="absolute inset-0 rounded-lg sm:rounded-xl bg-gradient-to-tr from-transparent via-[#c5f04a]/[0.05] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
            <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-all duration-300 relative z-10 group-hover:text-[#c5f04a] group-hover:drop-shadow-[0_0_8px_rgba(197,240,74,0.4)]" />
            <span className="hidden sm:inline relative z-10 transition-colors duration-300 tracking-wide group-hover:text-white">Agent</span>
          </button>

          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => setNotifOpen(!notifOpen)}
              className={cn(
                'group relative flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl border transition-all duration-300 active:scale-95',
                notifOpen
                  ? 'bg-white/[0.08] border-white/[0.1] text-white shadow-[0_0_20px_rgba(255,255,255,0.05)] ring-1 ring-inset ring-white/[0.05]'
                  : 'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400 hover:border-white/[0.1] hover:bg-white/[0.08] shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
              )}
              aria-label="Notifications"
            >
              <Bell className={cn(
                'w-3.5 h-3.5 sm:w-4 sm:h-4 relative z-10 transition-all duration-300',
                notifOpen ? 'drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]' : 'group-hover:text-white'
              )} />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] sm:min-w-[18px] sm:h-[18px] px-1 flex items-center justify-center rounded-full bg-gradient-to-br from-[#ff5a5f] to-[#e01e37] border-2 border-[#1a1b23] text-[9px] sm:text-[10px] font-bold text-white z-20 shadow-[0_0_14px_rgba(224,30,55,0.8)]">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            <NotificationPanel
              isOpen={notifOpen}
              onClose={() => setNotifOpen(false)}
              bellRef={{ current: null } as any}
            />
          </div>

          {/* Divider before profile */}
          <div className="hidden sm:block h-5 w-px bg-white/[0.06] mx-0.5" />

          {/* Profile Dropdown — directly from main dashboard */}
          <ProfileDropdown />
        </div>
      </header>

      {/* ── Mobile backdrop ── */}
      {!isDesktop && isMobileMenuOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-black/80"
        />
      )}

      {/* ══════════════════════════════════════════════════════════════
          SIDEBAR — Same gradient + styling as main dashboard
          ══════════════════════════════════════════════════════════════ */}
      <motion.aside
        animate={{
          left: isDesktop ? GAP : 0,
          width: isDesktop ? (isCollapsed ? SIDEBAR_MIN_WIDTH : SIDEBAR_WIDTH) : 280,
        }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className={cn(
          'fixed flex flex-col',
          isDesktop ? 'rounded-2xl' : 'inset-y-0 left-0 z-50',
          !isDesktop && !isMobileMenuOpen && '-translate-x-full',
          'transition-[opacity,transform] duration-300 ease-out',
          'bg-gradient-to-b from-[#1d1e26] via-[#15161c] to-[#0a0b0f]'
        )}
        style={{
          top: isDesktop ? NAVBAR_HEIGHT + GAP : 0,
          bottom: isDesktop ? GAP : 0,
          zIndex: 50,
          borderRight: '1px solid rgba(255,255,255,0.04)',
          boxShadow: '8px 0 48px rgba(0,0,0,0.6)',
        }}
      >
        {/* Logo Area */}
        <div className={cn(
          "h-16 flex items-center justify-center relative overflow-hidden transition-all duration-500 shrink-0",
          isCollapsed ? "px-2" : "px-5",
          'border-b border-white/[0.04]'
        )}>
          <Link
            to="/gateway"
            className={cn("flex items-center group", isCollapsed ? "justify-center" : "gap-3 w-full")}
          >
            <div className={cn(
              "relative flex items-center justify-center group-hover:scale-105 transition-all duration-300",
              isCollapsed ? "w-10 h-10" : "w-11 h-11"
            )}>
              <div className={cn(
                "relative w-full h-full rounded-full flex items-center justify-center overflow-hidden",
                "bg-gradient-to-br from-[#20212b] to-[#1a1b23] ring-2 ring-[#c5f04a]/20 shadow-[0_0_15px_rgba(197,240,74,0.1)]"
              )}>
                {logoError ? (
                  <span className="font-black font-orbitron text-lg text-blue-500" role="img" aria-label="Vyxel logo">C</span>
                ) : (
                  <img
                    src="/vyxel-logo-transparent.webp"
                    alt="Vyxel"
                    className={cn("object-contain", isCollapsed ? "w-6 h-6" : "w-7 h-7")}
                    onError={() => setLogoError(true)}
                  />
                )}
              </div>
            </div>
            {!isCollapsed && (
              <div className="flex flex-col">
                <span className="font-semibold text-[15px] tracking-tight leading-none text-white">
                  Vyxel
                </span>
                <span className="text-[10px] font-medium tracking-wide mt-0.5 text-white/60">API Gateway</span>
              </div>
            )}
          </Link>
          {!isCollapsed && (
            <button
              className="ml-auto lg:hidden transition-transform hover:rotate-90 text-zinc-500 hover:text-white"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className={cn("flex-1 min-h-0 overflow-y-auto pt-4 pb-4 space-y-1 scrollbar-custom", isCollapsed ? "px-2" : "px-3")}>
          {!isCollapsed && (
            <h3 className="text-[10px] font-bold uppercase tracking-widest mb-3 px-2 text-white/40">
              API Management
            </h3>
          )}
          {API_NAV.map((item) => {
            const isActive = item.path === '/gateway'
              ? location.pathname === '/gateway'
              : location.pathname.startsWith(item.path);

            return (
              <button
                key={item.path}
                onClick={() => handleNavigate(item.path)}
                title={isCollapsed ? item.name : undefined}
                className={cn(
                  "w-full flex items-center rounded-xl transition-all duration-200",
                  isCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2.5",
                  isActive
                    ? "bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                )}
              >
                <item.icon className={cn(
                  "w-[18px] h-[18px] shrink-0 transition-all",
                  isActive ? "text-[#c5f04a]" : "text-zinc-500"
                )} />
                {!isCollapsed && (
                  <span className={cn(
                    "text-[13px] truncate",
                    isActive ? "font-semibold" : "font-medium"
                  )}>
                    {item.name}
                  </span>
                )}
                {!isCollapsed && item.badge && (
                  <span className="ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Section */}
        <div className={cn("shrink-0 border-t border-white/[0.04]", isCollapsed ? "p-2" : "p-3")}>
          {/* Switch to Main Dashboard */}
          <button
            onClick={() => navigate('/dashboard')}
            className={cn(
              "w-full flex items-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.04] transition-all mb-1",
              isCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2.5"
            )}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span className="text-[13px] font-medium">Main Dashboard</span>}
          </button>

          {/* Logout */}
          <button
            onClick={handleLogout}
            className={cn(
              "w-full flex items-center rounded-xl text-zinc-400 hover:text-red-400 hover:bg-red-500/[0.06] transition-all mb-2",
              isCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2.5"
            )}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span className="text-[13px] font-medium">Sign Out</span>}
          </button>

          {/* User Profile Card */}
          {userProfile && (
            <div className={cn(
              "rounded-xl p-2.5 bg-white/[0.02] border border-white/[0.04]",
              isCollapsed ? "flex items-center justify-center" : "flex items-center gap-3"
            )}>
              <div className={cn(
                "rounded-xl overflow-hidden shrink-0 bg-gradient-to-br from-[#20212b] to-[#1a1b23]",
                isCollapsed ? "w-8 h-8" : "w-9 h-9"
              )}>
                {userProfile.avatar_url ? (
                  <img src={userProfile.avatar_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs font-bold text-white/60">
                    {(userProfile.full_name || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{userProfile.full_name || 'User'}</p>
                  <p className="text-[10px] text-zinc-500 truncate uppercase tracking-widest">{userProfile.email}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.aside>

      {/* ══════════════════════════════════════════════════════════════
          MAIN CONTENT — Container block like main dashboard
          ══════════════════════════════════════════════════════════════ */}
      <main
        className="h-full overflow-hidden"
        style={{
          paddingTop: NAVBAR_HEIGHT + GAP,
          paddingBottom: GAP,
          paddingLeft: isDesktop ? currentSidebarWidth + (GAP * 2) : GAP,
          paddingRight: isDesktop ? GAP : GAP,
          transition: 'padding 300ms ease-out',
          willChange: 'padding',
        }}
      >
        <div
          className={cn(
            "h-full overflow-y-auto overflow-x-hidden scrollbar-custom relative",
            isDesktop
              ? "p-5 sm:p-7 pr-4 sm:pr-8 rounded-3xl border border-white/[0.05]"
              : "p-3 sm:p-5 rounded-2xl border border-white/[0.05]",
            "bg-gradient-to-br from-[#18181b] via-[#121214] to-[#09090b] shadow-2xl"
          )}
        >
          <div className={cn(
            "w-full min-h-full flex flex-col",
            location.pathname !== '/gateway/docs' && "max-w-[1400px] mx-auto"
          )}>
            <div className="flex-1 flex flex-col min-h-0">
              <Outlet />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ApiDashboardLayout;
