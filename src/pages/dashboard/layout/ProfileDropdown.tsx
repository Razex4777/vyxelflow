/**
 * ProfileDropdown.tsx
 * Dashboard navbar profile dropdown with plan badge and
 * half-circle speedometer gauge showing remaining subscription days.
 */

import { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  CreditCard,
  Settings,
  LogOut,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../utils/cn';
import { useBillingState } from '../../../services/billing';
import { supabase, authService, getAvatarUrl } from '../../../supabase';
import { useUnsavedChanges } from '../../../global';
import { DEFAULT_AVATAR_URL } from '../../../utils/constants';
import type { Profile } from '../../../supabase/types';
import { resolveTheme, Speedometer, PlanBadge } from './PlanGauge';
import { PlanMonitor } from './PlanMonitor';

/* ------------------------------------------------------------------ */
/*  Dropdown Item                                                      */
/* ------------------------------------------------------------------ */

const DropdownItem = ({
  icon,
  label,
  sub,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  sub: string;
  onClick: () => void;
}) => (
  <button
    onClick={onClick}
    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/[0.04] transition-all duration-200 group"
  >
    <div className="w-8 h-8 rounded-lg bg-white/[0.04] flex items-center justify-center text-neutral-500 group-hover:text-white group-hover:bg-white/[0.08] transition-colors">
      {icon}
    </div>
    <div className="flex-1 min-w-0">
      <span className="text-[13px] font-semibold text-neutral-300 group-hover:text-white transition-colors block">
        {label}
      </span>
      <span className="text-[10px] text-neutral-600 font-medium">{sub}</span>
    </div>
    <ExternalLink className="w-3 h-3 text-neutral-700 group-hover:text-neutral-400 transition-colors" />
  </button>
);

/* ------------------------------------------------------------------ */
/*  Module-level profile cache                                         */
/* ------------------------------------------------------------------ */

let cachedProfile: Profile | null = null;
let profileFetched = false;

export const clearProfileCache = () => {
  cachedProfile = null;
  profileFetched = false;
};

/* ------------------------------------------------------------------ */
/*  ProfileDropdown                                                    */
/* ------------------------------------------------------------------ */

const ProfileDropdown = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(cachedProfile);
  const [isProfileLoading, setIsProfileLoading] = useState(!profileFetched);
  const [profileError, setProfileError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { checkNavigation } = useUnsavedChanges();
  const { currentPlan, remainingDays, isFreePlan, subscription } = useBillingState();

  /** Guarded navigate — shakes the unsaved-changes banner instead of routing
   *  away when the current page has dirty state. */
  const safeGo = (path: string) => {
    if (!checkNavigation()) return;
    setIsOpen(false);
    navigate(path);
  };

  useEffect(() => {
    let cancelled = false;
    const fetchProfile = async () => {
      if (!profileFetched) {
        setIsProfileLoading(true);
      }
      setProfileError(null);
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) {
          console.error('[ProfileDropdown] Auth error:', authError);
          if (!cancelled) setProfileError(authError.message);
          return;
        }
        if (!user) {
          console.warn('[ProfileDropdown] No user found');
          return;
        }

        console.log('[ProfileDropdown] Fetching profile for user:', user.id);

        const { data, error: fetchErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

        if (fetchErr) {
          console.error('[ProfileDropdown] Profile fetch error:', fetchErr);
          if (!cancelled) setProfileError(fetchErr.message);
          return;
        }

        console.log('[ProfileDropdown] Profile data:', data);
        if (data && !cancelled) {
          cachedProfile = data as Profile;
          profileFetched = true;
          setProfile(data as Profile);
        }
      } catch (err) {
        console.error('[ProfileDropdown] Profile fetch exception:', err);
        if (!cancelled) setProfileError(err instanceof Error ? err.message : 'Failed to fetch profile');
      } finally {
        if (!cancelled) setIsProfileLoading(false);
      }
    };
    fetchProfile();
    return () => { cancelled = true; };
  }, []);

  /* Close on outside click */
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen]);

  const handleLogout = async () => {
    try {
      clearProfileCache();
      await authService.signOut();
      navigate('/login');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  /* Derived values */
  const avatarSrc = useMemo(() => {
    if (isProfileLoading) return '';
    const url = getAvatarUrl(profile?.avatar_url ?? null) || DEFAULT_AVATAR_URL;
    console.log('[ProfileDropdown] Avatar URL:', {
      raw: profile?.avatar_url,
      resolved: url,
      default: DEFAULT_AVATAR_URL
    });
    return url;
  }, [isProfileLoading, profile?.avatar_url]);
  
  const fullName = isProfileLoading ? '' : (profileError ? 'Error' : (profile?.full_name || 'User'));
  const email = profile?.email || '';
  const planName = currentPlan?.name || 'Starter';
  const displayName = planName.replace(/\s*Annual$/i, '');
  const theme = resolveTheme(planName);

  /* Speedometer ratio: remaining / total subscription duration */
  const gaugeRatio = useMemo(() => {
    if (isFreePlan) return 1;
    if (remainingDays === null || !subscription) return 1;
    const isAnnual = /annual/i.test(planName);
    const totalDays = isAnnual ? 365 : 30;
    return Math.max(0, Math.min(1, remainingDays / totalDays));
  }, [isFreePlan, remainingDays, subscription, planName]);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        onClick={() => setIsOpen((v) => !v)}
        className={cn(
          'group relative flex items-center gap-1.5 sm:gap-2 p-0.5 sm:p-1 pr-1.5 sm:pr-2.5 rounded-full transition-all duration-300 active:scale-95 border overflow-hidden',
          isOpen
            ? 'bg-white/[0.08] border-white/[0.1] text-white shadow-[0_0_20px_rgba(255,255,255,0.05)] ring-1 ring-inset ring-white/[0.05]'
            : 'bg-gradient-to-b from-white/[0.04] to-transparent border-white/[0.05] text-neutral-400 hover:border-white/[0.1] hover:bg-white/[0.08] shadow-[0_4px_12px_rgba(0,0,0,0.1)]'
        )}
      >
        {/* Subtle inner glare for glass effect on hover */}
        {!isOpen && (
          <div className="absolute inset-0 rounded-lg sm:rounded-xl bg-gradient-to-tr from-transparent via-white/[0.05] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
        )}

        <div className="relative z-10 w-6 h-6 sm:w-7 sm:h-7 rounded-full overflow-hidden bg-[#1a1b23] border border-white/[0.08] flex-shrink-0">
          {isProfileLoading ? (
            <div className="w-full h-full flex items-center justify-center">
              <div className="w-4 h-4 border-2 border-neutral-600 border-t-lime-400 rounded-full animate-spin" />
            </div>
          ) : (
            <img
              src={avatarSrc}
              alt=""
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).src = DEFAULT_AVATAR_URL;
              }}
            />
          )}
        </div>
        {!isProfileLoading && (
          <ChevronDown
            className={cn(
              'w-3.5 h-3.5 transition-all duration-300 relative z-10',
              isOpen 
                ? 'rotate-180 text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]'
                : 'group-hover:text-white group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.2)]'
            )}
          />
        )}
      </button>

      {/* Dropdown Panel */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Mobile backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 z-[9998] bg-black/60"
              onClick={() => setIsOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                'fixed lg:absolute z-[9999] overflow-hidden',
                'top-[54px] right-2 left-2 lg:top-[calc(100%+8px)] lg:right-0 lg:left-auto',
                'lg:w-[320px] rounded-2xl border',
                'bg-[#1a1b23] border-white/[0.08]',
                'shadow-[0_16px_60px_rgba(0,0,0,0.6)]'
              )}
            >
              {/* ── Profile Header ── */}
              <div className="p-4 pb-2">
                <div className="flex items-center gap-3">
                  <div className="relative w-11 h-11 rounded-full overflow-hidden bg-[#202128] border border-white/[0.08] flex-shrink-0">
                    <img
                      src={avatarSrc}
                      alt=""
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = DEFAULT_AVATAR_URL;
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-white font-bold text-[15px] tracking-tight truncate">
                        {fullName}
                      </span>
                    </div>
                    <span className="text-neutral-400 text-[11px] font-medium truncate block">
                      {email}
                    </span>
                  </div>
                </div>
              </div>

              {/* ── Plan Section with Gauge ── */}
              <div className="mx-3 mb-2 p-3 rounded-xl bg-[#202128]/80 border border-white/[0.05]">
                {/* Plan badge + price row */}
                <div className="flex items-center justify-between mb-2">
                  <PlanBadge
                    theme={theme}
                    displayName={displayName}
                    isFree={isFreePlan}
                  />
                  {currentPlan && (
                    <span className="text-[11px] font-bold text-neutral-400">
                      {currentPlan.price > 0
                        ? `${currentPlan.price.toLocaleString()} DZD`
                        : 'Free'}
                    </span>
                  )}
                </div>

                {/* Speedometer gauge */}
                <Speedometer
                  ratio={gaugeRatio}
                  days={remainingDays ?? 0}
                  theme={theme}
                  isFree={isFreePlan}
                />

                {/* Plan Monitor — token/protocol/tool usage + upgrade CTA */}
                <PlanMonitor
                  planName={planName}
                  theme={theme}
                  onClose={() => setIsOpen(false)}
                />
              </div>

              {/* ── Divider ── */}
              <div className="mx-4 border-t border-white/[0.04]" />

              {/* ── Menu Items ── */}
              <div className="p-2 space-y-0.5">
                <DropdownItem
                  icon={<User className="w-[18px] h-[18px]" />}
                  label="My Profile"
                  sub="View and edit your profile"
                  onClick={() => safeGo('/dashboard/settings/profile')}
                />
                <DropdownItem
                  icon={<CreditCard className="w-[18px] h-[18px]" />}
                  label="Billing"
                  sub="Manage subscription & invoices"
                  onClick={() => safeGo('/dashboard/settings/billing')}
                />
                <DropdownItem
                  icon={<Settings className="w-[18px] h-[18px]" />}
                  label="Settings"
                  sub="Account preferences"
                  onClick={() => safeGo('/dashboard/settings')}
                />
              </div>

              {/* ── Divider ── */}
              <div className="mx-4 border-t border-white/[0.04]" />

              {/* ── Logout ── */}
              <div className="p-2">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/[0.04] transition-all duration-200 group"
                >
                  <div className="w-9 h-9 rounded-lg bg-red-500/[0.08] flex items-center justify-center group-hover:bg-red-500/[0.12] transition-colors">
                    <LogOut className="w-4 h-4 text-red-400" />
                  </div>
                  <div>
                    <span className="text-[13px] font-bold text-neutral-200 group-hover:text-red-400 transition-colors block">
                      Log out
                    </span>
                    <span className="text-[11px] text-neutral-500 font-medium">End your session</span>
                  </div>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ProfileDropdown;
