/**
 * SidebarBottom — Billing button, user profile, mode switcher, logout
 *
 * The entire "sticky bottom" area of the sidebar,
 * extracted to keep the main Sidebar under 500 lines.
 */

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LogOut, Crown } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { DEFAULT_AVATAR_URL } from '../../../utils/constants';
import { getAvatarUrl } from '../../../supabase';
import type { ProfileWithPlan } from '../../../supabase/types/profiles.types';
import type { SidebarMode } from '../layout/hooks/useSidebarDrag';

interface SidebarBottomProps {
  isCollapsed: boolean;
  userProfile: ProfileWithPlan | null;
  safeNavigate: (path: string) => void;
  handleLogout: () => void;
  mode: SidebarMode;
  setMode: (mode: SidebarMode) => void;
}

export function SidebarBottom({
  isCollapsed,
  userProfile,
  safeNavigate,
  handleLogout,
  mode,
  setMode,
}: SidebarBottomProps) {
  const [isBillingHovered, setIsBillingHovered] = useState(false);
  const [avatarRetried, setAvatarRetried] = useState(false);

  // Plan info
  const currentPlanName = userProfile?.plan?.name || 'Starter';
  const nextPlan = getNextPlanInfo(currentPlanName);

  return (
    <div className="flex flex-col gap-1 mt-auto shrink-0 border-t border-white/[0.04] pt-2">
      {/* Upgrade Button */}
      <div 
        className={cn("px-3 pb-2 relative", isCollapsed && "px-2")}
        onMouseEnter={() => setIsBillingHovered(true)}
        onMouseLeave={() => setIsBillingHovered(false)}
      >
        <button
          onClick={() => safeNavigate('/dashboard/billing')}
          className={cn(
            "w-full flex items-center justify-start gap-3 transition-all duration-300 relative overflow-hidden group rounded-xl",
            "bg-amber-500/[0.08] hover:bg-amber-500/[0.12] border border-amber-500/20 hover:border-amber-500/30",
            "text-amber-100 shadow-sm",
            isCollapsed ? "p-3 justify-center" : "p-3"
          )}
          title="Billing & Plans"
        >
          {/* Soft gold gradient background */}
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent opacity-100" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_0%_0%,rgba(251,191,36,0.15),transparent_60%)]" />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-500/[0.1] to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
          
          <Crown className="w-[18px] h-[18px] text-amber-400 group-hover:scale-110 transition-transform duration-300 fill-amber-400/20 relative z-10" />
          {!isCollapsed && (
            <div className="flex flex-col text-left relative z-10">
              <span className="text-[13px] font-semibold tracking-wide text-amber-100/90 group-hover:text-white transition-colors">
                Billing & Plans
              </span>
              <span className="text-[10px] text-amber-500/80 font-medium group-hover:text-amber-400/90 transition-colors">
                Manage your subscription
              </span>
            </div>
          )}
        </button>

        {/* Hover Card */}
        <AnimatePresence>
          {isBillingHovered && (
            <motion.div
              initial={{ opacity: 0, x: -10, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -10, scale: 0.95 }}
              transition={{ duration: 0.2, ease: [0.25, 1, 0.5, 1] }}
              className="absolute left-[calc(100%+16px)] bottom-0 w-72 rounded-2xl bg-gradient-to-br from-[#1d1e26] via-[#15161c] to-[#0a0f16] p-5 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9),0_0_0_1px_rgba(251,191,36,0.1)] z-[200]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Clean connecting arrow without border */}
              <div className="absolute -left-[6px] bottom-[26px] w-[12px] h-[12px] bg-[#1d1e26] rotate-45 rounded-sm shadow-[-2px_2px_4px_rgba(0,0,0,0.2)]" />
              
              {/* Header Icon & Title */}
              <div className="flex items-center gap-2.5 mb-5 relative z-10">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-yellow-600 flex items-center justify-center shadow-[0_4px_12px_rgba(245,158,11,0.3)]">
                  <Crown className="w-4 h-4 text-black fill-black/20" />
                </div>
                <span className="text-[11px] font-black uppercase tracking-widest text-amber-500">
                  Plan Overview
                </span>
              </div>

              {/* Plan Info area */}
              <div className="flex items-center gap-3.5 mb-5 relative z-10">
                <div className="flex flex-col">
                  <h4 className="text-[16px] font-black text-white tracking-tight leading-none mb-1.5 drop-shadow-sm">
                    {currentPlanName} Plan
                  </h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[11px] font-medium text-neutral-400">Next Step:</span>
                    <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded shadow-sm bg-gradient-to-r from-amber-500 to-yellow-500 text-black">
                      {nextPlan.name}
                    </span>
                  </div>
                </div>
              </div>

              {/* Call to action */}
              <div className="pt-3 border-t border-white/[0.03] mt-2 relative z-10">
                <p className="text-[12px] text-amber-100/70 leading-relaxed font-semibold">
                  {nextPlan.desc}. Learn how to unlock advanced capabilities and <strong className="text-amber-400 drop-shadow-sm">Absolute Power</strong>.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* User Profile */}
      <div className="p-3">
        <div className={cn("flex", isCollapsed ? "flex-col items-center justify-center gap-3" : "flex-row items-center gap-3")}>
          <div className={cn("relative flex items-center justify-center shrink-0", isCollapsed ? "w-8 h-8" : "w-10 h-10")}>
            <img
              src={getAvatarUrl(userProfile?.avatar_url || null) || DEFAULT_AVATAR_URL}
              alt="User"
              className="rounded-xl object-cover bg-black w-full h-full ring-1 ring-white/10"
              onError={(e) => {
                const img = e.currentTarget;
                if (!avatarRetried) {
                  setAvatarRetried(true);
                  img.src = DEFAULT_AVATAR_URL;
                } else {
                  img.onerror = null;
                  img.src = '/vyxel-logo-transparent.webp';
                }
              }}
            />
            <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#030919]" />
          </div>
          {!isCollapsed && (
            <>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-black truncate text-white tracking-tight">
                  {userProfile?.full_name || 'Loading...'}
                </p>
                <p className="text-[10px] truncate text-white/40 font-bold uppercase tracking-widest mt-0.5">
                  {userProfile?.email || '...'}
                </p>
              </div>
            </>
          )}
          

          {!isCollapsed && (
            <button
              onClick={handleLogout}
              className="p-1.5 rounded-lg transition-all duration-300 text-white/30 hover:text-red-400 hover:bg-red-500/10"
              title="Log out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Helper ───

function getNextPlanInfo(planName: string) {
  const name = planName.toLowerCase().replace(' annual', '');
  switch (name) {
    case 'starter':
      return { name: 'LITE PLAN', desc: 'Unlock more agents & integrations' };
    case 'lite':
      return { name: 'PRO PLAN', desc: 'Get increased limits & tools' };
    case 'pro':
      return { name: 'BUSINESS', desc: 'Experience absolute power' };
    default:
      return { name: 'MAXED OUT', desc: 'You have the ultimate plan' };
  }
}
