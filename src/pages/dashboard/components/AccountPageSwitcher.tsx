import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, RefreshCw, Check, User as UserIcon, Plus, Facebook, Instagram, Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../../../supabase';
import type { Profile, FacebookPage } from '../../../supabase/types';
import { usePage } from '../../../global/contexts/PageContext';
import { cn } from '../../../utils/cn';
import CrystalLoader from '../../../global/components/ui/CrystalLoader';
import { WhatsAppIcon } from '../sidebar/WhatsAppIcon';

/**
 * Social platform switch shown at the top of the Integrations Switcher.
 * Facebook is the only live channel today; Instagram/WhatsApp are marked
 * "Soon" (display-only — no integration code behind them yet).
 */
type SocialPlatform = 'facebook' | 'instagram' | 'whatsapp';

const PLATFORMS: Array<{
  id: SocialPlatform;
  name: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  color: string;
  soon?: boolean;
}> = [
  { id: 'facebook', name: 'Facebook', icon: Facebook, color: '#1877F2' },
  { id: 'instagram', name: 'Instagram', icon: Instagram, color: '#E1306C', soon: true },
  { id: 'whatsapp', name: 'WhatsApp', icon: WhatsAppIcon, color: '#25D366', soon: true },
];

/** Where "Add More" should land per selected platform. */
const PLATFORM_CONNECT_ROUTES: Record<SocialPlatform, string> = {
  facebook: '/dashboard/integration/facebook',
  instagram: '/dashboard/integration',
  whatsapp: '/dashboard/integration',
};

function getInitials(input: string | null | undefined): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return 'U';

  const parts = trimmed.split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] || '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] || '') : '';
  return (first + last).toUpperCase() || 'U';
}

function getSafeImageSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  return trimmed;
}

function useOutsideClick(options: {
  enabled: boolean;
  containerRef: React.RefObject<HTMLElement>;
  panelId?: string;
  onOutsideClick: () => void;
}) {
  const { enabled, containerRef, panelId, onOutsideClick } = options;

  useEffect(() => {
    if (!enabled) return;

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const el = containerRef.current;
      if (!el) return;
      if (e.target instanceof Node) {
        if (el.contains(e.target)) return;
        if (panelId) {
          const panelEl = document.getElementById(panelId);
          if (panelEl && panelEl.contains(e.target)) return;
        }
      }
      onOutsideClick();
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [enabled, containerRef, panelId, onOutsideClick]);
}

export const AccountPageSwitcher = ({ compact = false }: { compact?: boolean }) => {
  const isDark = true;
  const navigate = useNavigate();
  const panelId = useId();

  const { pages, selectedPageId, selectedPage, setSelectedPageId, refreshPages, isLoading } = usePage();
  const [unreadPerPage, setUnreadPerPage] = useState<Map<string, number>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  // Fetch unread notification counts for all pages directly from Supabase
  // (bypasses NotificationContext page isolation so every page shows its true count)
  const fetchAllUnreadCounts = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('notifications')
        .select('page_id')
        .eq('user_id', user.id)
        .eq('is_read', false)
        .eq('is_dismissed', false);

      if (error) {
        console.error('[AccountPageSwitcher] Error fetching unread counts:', error);
        return;
      }

      const counts = new Map<string, number>();
      for (const n of (data || [])) {
        if (n.page_id) {
          counts.set(n.page_id, (counts.get(n.page_id) || 0) + 1);
        }
      }
      setUnreadPerPage(counts);
    } catch (err) {
      console.error('[AccountPageSwitcher] Error:', err);
    }
  }, []);

  useEffect(() => {
    fetchAllUnreadCounts();
  }, [isOpen, selectedPageId, fetchAllUnreadCounts]);
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  // Only Facebook is live; WhatsApp is non-selectable ("Soon").
  const [platform, setPlatform] = useState<SocialPlatform>('facebook');

  useOutsideClick({
    enabled: isOpen,
    containerRef,
    panelId,
    onOutsideClick: () => setIsOpen(false)
  });

  /* Keep dropdown position in sync with trigger location */
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!isOpen || !containerRef.current) {
      setDropdownPos(null);
      return;
    }
    const updatePos = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect && window.innerWidth >= 1024) {
        setDropdownPos({ top: rect.bottom + 8, left: rect.left });
      } else {
        setDropdownPos(null);
      }
    };
    updatePos();
    // Recalculate on scroll/resize (sidebar animation can shift things)
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    const fetchProfile = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      try {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

        if (data) setUserProfile(data as Profile);
      } catch (err) {
        console.warn('[AccountPageSwitcher] Profile fetch error:', err);
      }
    };

    fetchProfile();
  }, []);

  const currentPage: FacebookPage | null = selectedPage || pages.find(p => p.page_id === selectedPageId) || null;

  const triggerLabel = useMemo(() => {
    const pageName = currentPage?.page_name || 'Select Page';
    const userName = userProfile?.full_name || 'Account';
    return { pageName, userName };
  }, [currentPage?.page_name, userProfile?.full_name]);

  const onSelectPage = (pageId: string) => {
    setSelectedPageId(pageId);
    setIsOpen(false);
  };

  const userAvatar = getSafeImageSrc(userProfile?.avatar_url);
  const userInitials = getInitials(userProfile?.full_name || userProfile?.email);

  const pageAvatar = getSafeImageSrc(currentPage?.picture_url);
  const pageInitials = getInitials(currentPage?.page_name);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen(v => !v)}
        className={cn(
          'group flex items-center transition-all duration-200',
          compact ? 'h-8 sm:h-10 px-1.5 sm:px-2 gap-1.5 sm:gap-2 rounded-lg sm:rounded-xl' : 'h-11 px-3.5 gap-3 rounded-xl border',
          'hover:scale-[1.01] active:scale-[0.99]',
          isDark
            ? (compact ? 'bg-white/[0.04] border border-white/[0.08]' : 'bg-zinc-900/40 border-white/[0.06] hover:bg-zinc-900/65 shadow-inner shadow-white/[0.02]')
            : 'bg-white border-slate-200 hover:bg-slate-50 shadow-sm'
        )}
      >
        <div className="flex items-center gap-2.5">
          <div className={cn(
            'relative overflow-hidden rounded-lg sm:rounded-xl ring-1',
            compact ? 'h-6 w-6 sm:h-8 sm:w-8' : 'h-9 w-9',
            isDark ? 'bg-white/[0.03] ring-white/[0.08]' : 'bg-slate-100 ring-slate-200'
          )}>
            {pageAvatar ? (
              <img
                src={pageAvatar}
                alt={triggerLabel.pageName}
                className="h-full w-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(triggerLabel.pageName)}`;
                }}
              />
            ) : (
              <div className={cn(
                'flex h-full w-full items-center justify-center text-xs font-black',
                isDark ? 'text-zinc-300' : 'text-slate-700'
              )}>
                {pageInitials}
              </div>
            )}

            <div className={cn(
              'absolute -bottom-1 -right-1 overflow-hidden rounded-lg ring-2',
              compact ? 'h-3.5 w-3.5 sm:h-4 sm:w-4' : 'h-5 w-5',
              isDark ? 'ring-[#0f0f11]' : 'ring-white'
            )}>
              {userAvatar ? (
                <img
                  src={userAvatar}
                  alt={triggerLabel.userName}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(triggerLabel.userName)}`;
                  }}
                />
              ) : (
                <div className={cn(
                  'flex h-full w-full items-center justify-center text-[10px] font-black',
                  isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-slate-200 text-slate-700'
                )}>
                  {userInitials}
                </div>
              )}
            </div>
          </div>

          {!compact && (
            <div className="hidden lg:flex flex-col min-w-[140px] max-w-[200px]">
              <div className="flex items-center gap-1.5">
                <span className={cn('truncate text-[13px] font-black tracking-tight', isDark ? 'text-zinc-100' : 'text-slate-900')}>
                  {triggerLabel.pageName}
                </span>
                {currentPage?.is_verified && (
                  <span className={cn(
                    'rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase tracking-widest shrink-0',
                    isDark ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                  )}>
                    Verified
                  </span>
                )}
              </div>
              <span className={cn('truncate text-[10px] font-bold uppercase tracking-widest opacity-60', isDark ? 'text-zinc-400' : 'text-slate-500')}>
                Integrations Switcher
              </span>
            </div>
          )}

          {compact && (
            <div className="flex flex-col lg:hidden min-w-0 max-w-[70px] sm:max-w-[120px] justify-center text-left">
              <span className={cn('truncate text-[10px] sm:text-[12px] font-bold tracking-tight leading-tight', isDark ? 'text-zinc-100' : 'text-slate-900')}>
                {triggerLabel.pageName}
              </span>
              <span className={cn('truncate text-[7px] sm:text-[9px] font-medium uppercase tracking-wide opacity-50 leading-none mt-0.5', isDark ? 'text-zinc-400' : 'text-slate-500')}>
                Integrations
              </span>
            </div>
          )}
        </div>

        <ChevronDown className={cn(
          'h-3.5 w-3.5 sm:h-4 sm:w-4 transition-all duration-200 shrink-0',
          isDark ? 'text-zinc-500 group-hover:text-zinc-300' : 'text-slate-400 group-hover:text-slate-700',
          isOpen && 'rotate-180'
        )} />
      </button>

      {createPortal(
        <AnimatePresence mode="wait">
          {isOpen && (
            <>
            {/* Mobile Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="lg:hidden fixed inset-0 z-[9998] bg-black/80"
            />
            <motion.div
              id={panelId}
              role="menu"
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              style={dropdownPos ? { top: dropdownPos.top, left: dropdownPos.left } : undefined}
              className={cn(
                'fixed z-[9999] flex flex-col overflow-hidden',
                'top-[54px] left-2 right-2 lg:right-auto',
                'max-h-[70vh] lg:max-h-[500px] lg:w-[380px]',
                'rounded-2xl border',
                isDark
                  ? 'bg-gradient-to-b from-[#1a1b23] via-[#17181f] to-[#13141b] border-white/[0.08] shadow-[0_8px_40px_rgba(0,0,0,0.6)]'
                  : 'bg-white border-slate-200 shadow-xl'
              )}
            >
              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto scrollbar-hide">

                {/* ── Header: Active Page ── */}
                <div className={cn('px-5 pt-4 pb-3', isDark ? 'border-b border-white/[0.06]' : 'border-b border-slate-100')}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className={cn('text-[10px] font-semibold uppercase tracking-widest', isDark ? 'text-slate-500' : 'text-slate-400')}>
                        Active Page
                      </p>
                      <p className={cn('truncate text-[14px] font-bold tracking-tight mt-0.5', isDark ? 'text-white' : 'text-slate-900')}>
                        {triggerLabel.pageName}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        refreshPages();
                      }}
                      disabled={isLoading}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-all duration-200',
                        isDark
                          ? 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white border border-white/[0.08] hover:border-white/[0.14]'
                          : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200',
                        isLoading && 'opacity-50 cursor-not-allowed pointer-events-none'
                      )}
                    >
                      {isLoading ? (
                        <CrystalLoader size={14} />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      {isLoading ? 'Refreshing...' : 'Refresh'}
                    </button>
                  </div>
                </div>

                {/* ── Social Platform Switch ── */}
                <div className="px-2 pt-3 pb-1">
                  <div className={cn('px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest', isDark ? 'text-slate-500' : 'text-slate-400')}>
                    Platform
                  </div>
                  <div className={cn(
                    'mx-1 grid grid-cols-3 gap-1 rounded-2xl p-1',
                    isDark ? 'bg-white/[0.03] border border-white/[0.06]' : 'bg-slate-100 border border-slate-200'
                  )}>
                    {PLATFORMS.map((pf) => {
                      const active = pf.id === platform;
                      const isSoon = pf.soon === true;
                      return (
                        <button
                          key={pf.id}
                          type="button"
                          disabled={isSoon}
                          onClick={() => { if (!isSoon) setPlatform(pf.id); }}
                          className={cn(
                            'group relative flex flex-col items-center justify-center gap-1 rounded-xl py-2.5 transition-all duration-200',
                            active
                              ? isDark
                                ? 'bg-white/[0.08] shadow-sm ring-1 ring-white/[0.1]'
                                : 'bg-white shadow-sm ring-1 ring-slate-200'
                              : isSoon
                                ? 'opacity-40 cursor-default'
                                : isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-white/60'
                          )}
                        >
                          <pf.icon
                            className="h-4 w-4"
                            {...(active ? { style: { color: pf.color } } : {})}
                          />
                          <span className={cn(
                            'text-[10px] font-bold tracking-tight',
                            active ? (isDark ? 'text-white' : 'text-slate-900') : (isDark ? 'text-slate-400' : 'text-slate-500')
                          )}>
                            {pf.name}
                          </span>
                          {isSoon && (
                            <span className={cn(
                              'absolute -top-1 right-1 rounded px-1 py-px text-[7px] font-bold uppercase tracking-widest',
                              isDark ? 'bg-white/10 text-white/50' : 'bg-slate-200 text-slate-500'
                            )}>
                              Soon
                            </span>
                          )}
                          <span className="kb-tooltip kb-tooltip-bottom">{isSoon ? `${pf.name} — coming soon` : pf.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ── Page List ── */}
                <div className="px-2 pt-2 pb-1">
                  <div className={cn('px-3 py-2 text-[10px] font-semibold uppercase tracking-widest', isDark ? 'text-slate-500' : 'text-slate-400')}>
                    Switch Integration
                  </div>

                  <div className="max-h-[240px] overflow-y-auto scrollbar-hide space-y-0.5">
                    {pages.map((p) => {
                      const active = p.page_id === selectedPageId;
                      const avatar = getSafeImageSrc(p.picture_url);
                      const initials = getInitials(p.page_name);
                      const pageUnread = unreadPerPage.get(p.page_id) || 0;

                      return (
                        <button
                          key={p.page_id}
                          type="button"
                          role="menuitem"
                          onClick={() => onSelectPage(p.page_id)}
                          className={cn(
                            'w-full rounded-xl px-3 py-2.5 text-left transition-all duration-200 flex items-center gap-3',
                            active
                              ? isDark
                                ? 'bg-[#c5f04a]/10 text-[#c5f04a]'
                                : 'bg-lime-50 text-lime-700'
                              : isDark
                                ? 'hover:bg-white/[0.04] text-neutral-200'
                                : 'hover:bg-slate-50 text-slate-800'
                          )}
                        >
                          <div className={cn(
                            'h-9 w-9 shrink-0 overflow-hidden rounded-xl ring-1',
                            active
                              ? isDark ? 'ring-[#c5f04a]/30 bg-[#c5f04a]/10' : 'ring-lime-300 bg-lime-50'
                              : isDark ? 'ring-white/[0.08] bg-white/[0.03]' : 'ring-slate-200 bg-slate-100'
                          )}>
                            {avatar ? (
                              <img
                                src={avatar}
                                alt={p.page_name || 'Facebook Page'}
                                className="h-full w-full object-cover"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(p.page_name || 'Page')}`;
                                }}
                              />
                            ) : (
                              <div className={cn(
                                'flex h-full w-full items-center justify-center text-xs font-bold',
                                active
                                  ? isDark ? 'text-[#c5f04a]' : 'text-lime-600'
                                  : isDark ? 'text-neutral-400' : 'text-slate-600'
                              )}>
                                {initials}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className={cn(
                                'truncate text-[13px] font-semibold tracking-tight',
                                active && isDark && 'text-[#c5f04a]'
                              )}>
                                {p.page_name || 'Untitled Page'}
                              </span>
                              {p.is_verified && (
                                <span className={cn(
                                  'rounded-full px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider',
                                  isDark ? 'bg-teal-500/10 text-teal-400 border border-teal-500/20' : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                                )}>
                                  Verified
                                </span>
                              )}
                            </div>
                            <div className={cn('truncate text-[10px] font-medium tracking-wide mt-0.5 opacity-50', isDark ? 'text-slate-400' : 'text-slate-500')}>
                              {p.page_id}
                            </div>
                          </div>

                          {/* Notification count badge — only for unselected pages */}
                          {!active && pageUnread > 0 && (
                            <div className={cn(
                              'flex items-center gap-1 shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums',
                              isDark
                                ? 'bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/20'
                                : 'bg-lime-50 text-lime-600 border border-lime-200'
                            )}>
                              <Bell className="h-2.5 w-2.5" />
                              {pageUnread > 99 ? '99+' : pageUnread}
                            </div>
                          )}

                          {/* Active page always shows the checkmark */}
                          {active && (
                            <div className={cn(
                              'h-5 w-5 rounded-full flex items-center justify-center shrink-0',
                              isDark ? 'bg-[#c5f04a]/15' : 'bg-lime-100'
                            )}>
                              <Check className={cn("h-3 w-3", isDark ? "text-[#c5f04a]" : "text-lime-600")} />
                            </div>
                          )}
                        </button>
                      );
                    })}

                    {pages.length === 0 && !isLoading && (
                      <div className={cn('px-3 py-8 text-center text-[12px] font-medium', isDark ? 'text-slate-500' : 'text-slate-400')}>
                        No pages connected yet.
                      </div>
                    )}
                  </div>
                </div>

                {/* ── Divider ── */}
                <div className={cn('mx-4 border-t', isDark ? 'border-white/[0.06]' : 'border-slate-100')} />

                {/* ── Actions ── */}
                <div className="px-2 py-2 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsOpen(false);
                      navigate(PLATFORM_CONNECT_ROUTES[platform]);
                    }}
                    className={cn(
                      'w-full rounded-xl px-3 py-2.5 text-left transition-all duration-200 flex items-center gap-3 group',
                      isDark ? 'hover:bg-white/[0.04] text-slate-300' : 'hover:bg-slate-50 text-slate-700'
                    )}
                  >
                    <div className={cn(
                      'h-8 w-8 rounded-xl flex items-center justify-center transition-colors',
                      isDark ? 'bg-white/[0.04] text-slate-400 group-hover:text-white group-hover:bg-white/[0.08]' : 'bg-slate-100 text-slate-500 group-hover:text-slate-700'
                    )}>
                      <Plus className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <div className={cn('text-[13px] font-semibold tracking-tight', isDark ? 'group-hover:text-white' : '')}>Add More</div>
                      <div className={cn('text-[10px] font-medium tracking-wide opacity-50 mt-0.5', isDark ? 'text-slate-400' : 'text-slate-500')}>
                        Connect Facebook, Instagram, WhatsApp...
                      </div>
                    </div>
                  </button>
                </div>

                {/* ── User Profile Footer ── */}
                <div className={cn(
                  'mx-3 mb-3 rounded-xl px-3 py-3 flex items-center gap-3',
                  isDark ? 'bg-white/[0.03] border border-white/[0.06]' : 'bg-slate-50 border border-slate-100'
                )}>
                  <div className={cn(
                    'h-9 w-9 shrink-0 overflow-hidden rounded-xl ring-1',
                    isDark ? 'ring-white/[0.1] bg-white/[0.04]' : 'ring-slate-200 bg-white'
                  )}>
                    {userAvatar ? (
                      <img
                        src={userAvatar}
                        alt={userProfile?.full_name || 'Profile'}
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(userProfile?.full_name || 'Profile')}`;
                        }}
                      />
                    ) : (
                      <div className={cn(
                        'flex h-full w-full items-center justify-center',
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      )}>
                        <UserIcon className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className={cn('truncate text-[12px] font-semibold tracking-tight', isDark ? 'text-slate-200' : 'text-slate-900')}>
                      {userProfile?.full_name || 'Loading...'}
                    </div>
                    <div className={cn('truncate text-[10px] font-medium tracking-wide mt-0.5 opacity-50', isDark ? 'text-slate-400' : 'text-slate-500')}>
                      {userProfile?.email || ''}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};
