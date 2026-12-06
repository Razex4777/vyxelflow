import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Settings,
  Wallet,
  Calendar,
  Edit3,
  Share2,
  Crown,
} from 'lucide-react';
import { motion } from 'framer-motion';
import CrystalLoader from '@/global/components/ui/CrystalLoader';
import { getAvatarUrl, getCloudflareProxiedUrl, supabase } from '../../../../../supabase';
import { DEFAULT_AVATAR_URL, DEFAULT_BANNER_URL } from '../../../../../utils/constants';
import type { ProfileWithPlan } from '../../../../../supabase/types';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface WelcomeBannerProps {
  profile: ProfileWithPlan | null;
  loading: boolean;
}

/* ------------------------------------------------------------------ */
/*  Bokeh particles — floating light orbs over the banner              */
/* ------------------------------------------------------------------ */

const BOKEH = Array.from({ length: 8 }, (_, i) => ({
  id: i,
  size: Math.random() * 60 + 20,
  x: Math.random() * 100,
  y: Math.random() * 55,
  delay: Math.random() * 3,
  dur: Math.random() * 4 + 6,
  opacity: Math.random() * 0.07 + 0.02,
}));

/* ------------------------------------------------------------------ */
/*  Cinematic gradient — mimics the "Lora Piterson" portrait fade      */
/* ------------------------------------------------------------------ */

const CINEMATIC_GRADIENT = [
  'linear-gradient(to top,',
  '#1a1b23 0%,',
  'rgba(26,27,35,0.97) 12%,',
  'rgba(26,27,35,0.75) 32%,',
  'rgba(26,27,35,0.35) 55%,',
  'rgba(26,27,35,0.12) 75%,',
  'transparent 100%)',
].join(' ');

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export const WelcomeBanner = ({ profile, loading }: WelcomeBannerProps) => {
  const [imageRetried, setImageRetried] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  /* ---------- derived profile data ---------- */
  const avatarSrc = getAvatarUrl(profile?.avatar_url || null) || DEFAULT_AVATAR_URL;
  let bannerSrc = DEFAULT_BANNER_URL;
  if (profile?.banner_url) {
    if (profile.banner_url.startsWith('http')) {
      bannerSrc = getCloudflareProxiedUrl(profile.banner_url) || profile.banner_url;
    } else {
      const { data } = supabase.storage.from('banners').getPublicUrl(profile.banner_url);
      bannerSrc = getCloudflareProxiedUrl(data.publicUrl) || data.publicUrl;
    }
  }
  const fullName = profile?.full_name || 'Loading...';
  const firstName = fullName.split(' ')[0] || 'User';
  const username = profile?.full_name
    ? profile.full_name.replace(/\s+/g, '_').toLowerCase()
    : 'user';
  const planName = profile?.plan?.name || 'Free';
  const isPro = planName !== 'Free' && planName !== 'Starter';

  /* ---------- time-based greeting ---------- */
  const hour = currentTime.getHours();
  const greeting =
    hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening';
  const dayName = currentTime.toLocaleDateString('en-US', { weekday: 'long' });
  const dateStr = currentTime.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeStr = currentTime.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  /* ---------- share handler ---------- */
  const handleShare = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + '/@' + username);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy to clipboard:', err);
    }
  }, [username]);

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="relative rounded-2xl overflow-hidden bg-[#1a1b23] border border-white/[0.04] shadow-[0_4px_30px_-4px_rgba(197,240,74,0.04)] group/banner"
    >
      {/* ═══ L1 — Banner image (Ken Burns slow zoom) ═══ */}
      <motion.div
        className="absolute inset-0"
        animate={{ scale: [1, 1.06, 1] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
      >
        <img
          src={bannerSrc}
          alt=""
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover/banner:scale-[1.03]"
          onError={(e) => {
            (e.target as HTMLImageElement).src = DEFAULT_BANNER_URL;
          }}
        />
      </motion.div>

      {/* ═══ L2 — Cinematic gradient overlays ═══ */}
      {/* Top veil — readability for date pill */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/10 to-transparent pointer-events-none" />
      {/* Main bottom fade — Lora Piterson style */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: CINEMATIC_GRADIENT }}
      />
      {/* Side vignette */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/25 via-transparent to-black/25 pointer-events-none" />

      {/* ═══ L3 — Bokeh light particles ═══ */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {BOKEH.map((p) => (
          <motion.div
            key={p.id}
            className="absolute rounded-full"
            style={{
              width: p.size,
              height: p.size,
              left: `${p.x}%`,
              top: `${p.y}%`,
              background: `radial-gradient(circle, rgba(197,240,74,${p.opacity}) 0%, transparent 70%)`,
            }}
            animate={{
              y: [0, -25, 0],
              x: [0, 12, -8, 0],
              opacity: [p.opacity, p.opacity * 1.6, p.opacity],
            }}
            transition={{
              duration: p.dur,
              delay: p.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>



      {/* ═══ CONTENT ═══ */}
      <div className="relative z-10 flex flex-col min-h-[220px] sm:min-h-[260px] md:min-h-[270px]">
        {/* ---- Top row: date pill ---- */}
        <div className="flex items-start p-4 md:p-5">
          <motion.div
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.25, type: 'spring', stiffness: 280 }}
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#1a1b23]/90 border border-white/[0.1] text-xs font-semibold text-neutral-200 shadow-lg"
          >
            <Calendar className="w-3.5 h-3.5 text-[#c5f04a]" />
            <span>{dateStr}</span>
            <span className="text-white/20">|</span>
            <span>{timeStr}</span>
          </motion.div>
        </div>

        {/* ---- Flexible spacer (reveals more banner image) ---- */}
        <div className="flex-1 min-h-[40px]" />

        {/* ---- Bottom content: greeting + profile (NO divider) ---- */}
        <div className="px-4 md:px-5 pb-4 md:pb-5">
          {/* Greeting */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35, duration: 0.55 }}
            className="mb-5"
          >
            <h1 className="text-xl sm:text-2xl md:text-3xl lg:text-[2.5rem] font-extrabold text-white mb-1.5 tracking-tight drop-shadow-lg leading-tight">
              {greeting},{' '}
              <span className="bg-gradient-to-r from-white via-white to-[#c5f04a]/80 bg-clip-text text-transparent">
                {firstName}!
              </span>
            </h1>
            <p className="text-neutral-300/80 text-sm md:text-[0.95rem] font-medium max-w-xl drop-shadow-sm leading-relaxed">
              Have a stellar {dayName}. Here's a quick glance at what's
              happening with your AI ecosystems today.
            </p>
          </motion.div>

          {/* Profile row — completely seamless */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.48, duration: 0.5 }}
            className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4"
          >
            {/* Left: Avatar + info */}
            <div className="flex items-center gap-3.5">
              {/* Avatar with spinning conic-gradient ring */}
              <div className="relative flex-shrink-0">
                <motion.div
                  className="absolute -inset-[3px] rounded-full"
                  style={{
                    background:
                      'conic-gradient(from 0deg, #c5f04a, transparent 40%, #34d399, transparent 80%, #c5f04a)',
                    filter: 'blur(1.5px)',
                    opacity: 0.55,
                  }}
                  animate={{ rotate: 360 }}
                  transition={{
                    duration: 5,
                    repeat: Infinity,
                    ease: 'linear',
                  }}
                />
                <motion.div
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.95 }}
                  className="relative w-14 h-14 md:w-16 md:h-16 rounded-full overflow-hidden bg-[#22232b] border-[3px] border-[#1a1b23] shadow-xl cursor-pointer"
                >
                  {loading ? (
                    <div className="w-full h-full flex items-center justify-center">
                      <CrystalLoader size={18} />
                    </div>
                  ) : (
                    <img
                      src={avatarSrc}
                      alt="Profile"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const img = e.target as HTMLImageElement;
                        if (!imageRetried) {
                          setImageRetried(true);
                          // First failure: try the default Supabase avatar
                          img.src = DEFAULT_AVATAR_URL;
                        } else {
                          // Second failure: DiceBear always works (SVG, no network issues)
                          img.onerror = null;
                          img.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(profile?.full_name || 'U')}&backgroundColor=1a1b23&textColor=c5f04a`;
                        }
                      }}
                    />
                  )}
                </motion.div>
                {/* Online pulse */}
                <span className="absolute bottom-0.5 right-0.5 flex h-4 w-4 z-10">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-40" />
                  <span
                    className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-[2.5px] border-[#1a1b23]"
                    style={{ boxShadow: '0 0 8px rgba(52,211,153,0.5)' }}
                  />
                </span>
              </div>

              {/* Name + username */}
              <div className="flex flex-col">
                <div className="flex items-center gap-2.5">
                  <span className="text-white font-bold text-base md:text-lg tracking-wide drop-shadow-sm">
                    {fullName}
                  </span>
                  {isPro && (
                    <motion.span
                      initial={{ scale: 0, rotate: -20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{
                        delay: 0.6,
                        type: 'spring',
                        stiffness: 500,
                        damping: 15,
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-widest border bg-[#c5f04a]/15 text-[#c5f04a] border-[#c5f04a]/25"
                      style={{ boxShadow: '0 0 12px rgba(197,240,74,0.12)' }}
                    >
                      <Crown className="w-3 h-3" />
                      PRO
                    </motion.span>
                  )}
                </div>
                <span className="text-neutral-400/70 text-sm font-medium">
                  @{username}
                </span>
              </div>
            </div>

            {/* Right: Action buttons */}
            <div className="flex items-center gap-2 w-full xl:w-auto overflow-x-auto">
              <Link
                to="/dashboard/settings/profile"
                className="flex-shrink-0 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#202128] hover:bg-[#2a2b35] text-neutral-200 font-semibold text-sm border border-white/[0.08] transition-all duration-200 hover:border-white/[0.18] hover:text-white active:scale-95 hover:shadow-lg"
              >
                <Edit3 className="w-4 h-4 text-neutral-400" />
                Edit Profile
              </Link>

              <button
                onClick={handleShare}
                className="flex-shrink-0 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#202128] hover:bg-[#2a2b35] text-neutral-200 font-semibold text-sm border border-white/[0.08] transition-all duration-200 hover:border-white/[0.18] hover:text-white active:scale-95 hover:shadow-lg"
              >
                <Share2 className="w-4 h-4 text-neutral-400" />
                {copied ? 'Copied!' : 'Share Profile'}
              </button>

              <Link
                to="/dashboard/settings/billing"
                className="flex-shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#c5f04a] text-[#0a0b0d] font-bold text-sm hover:bg-[#d4ff5a] transition-all duration-200 active:scale-95"
                style={{
                  boxShadow:
                    '0 0 20px rgba(197,240,74,0.18), 0 0 60px rgba(197,240,74,0.06)',
                }}
              >
                <Wallet className="w-4 h-4" />
                Billing
              </Link>

              {/* Separator + icon buttons */}
              <div className="flex items-center gap-2 ml-1 border-l border-white/[0.1] pl-3">
                <button className="flex-shrink-0 p-2.5 rounded-xl bg-[#202128] hover:bg-[#2a2b35] text-neutral-400 hover:text-white transition-all duration-200 active:scale-95 relative border border-white/[0.08]">
                  <Bell className="w-4 h-4" />
                  <span className="absolute top-2 right-2.5 w-2 h-2 bg-[#c5f04a] rounded-full ring-2 ring-[#1a1b23] animate-pulse" />
                </button>

                <Link
                  to="/dashboard/settings/profile"
                  className="flex-shrink-0 p-2.5 rounded-xl bg-[#202128] hover:bg-[#2a2b35] text-neutral-400 hover:text-white transition-all duration-200 active:scale-95 border border-white/[0.08]"
                >
                  <Settings className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* ═══ Hover glow border ═══ */}
      <div className="absolute inset-0 rounded-2xl border border-[#c5f04a]/0 group-hover/banner:border-[#c5f04a]/[0.12] transition-colors duration-500 pointer-events-none z-20" />
    </motion.div>
  );
};
