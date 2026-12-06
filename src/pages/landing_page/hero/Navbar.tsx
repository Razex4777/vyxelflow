import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ArrowUpRight, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../../utils/cn';
import { supabase } from '../../../supabase';
import { Session } from '@supabase/supabase-js';
import { isPrelaunchMode } from '../../../utils/prelaunch';

/* ─── Section Config ─── */
const LEFT_NAV = [
  { id: 'about', label: 'About Us' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'features', label: 'Features' },
];

const RIGHT_NAV = [
  { id: 'benefits', label: 'Benefits' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'testimonials', label: 'Testimonials' },
  { id: 'faq', label: 'FAQs' },
];

const ALL_NAV = [...LEFT_NAV, ...RIGHT_NAV];
const IS_PRELAUNCH_MODE = isPrelaunchMode();

const GetStartedButton = ({ className }: { className?: string }) => (
  <a
    href={IS_PRELAUNCH_MODE ? '/waitlist' : '/register'}
    className={cn(
      "group relative flex items-center justify-center gap-2.5 px-6 py-2 h-[38px] w-full sm:w-auto bg-gradient-to-b from-[#E2FF66] to-[#C4F500] text-black rounded-full font-extrabold text-[12px] tracking-wide transition-all duration-300 shadow-[0_8px_25px_-5px_rgba(196,245,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.5)] ring-1 ring-[#C4F500]/50 hover:shadow-[0_15px_35px_-5px_rgba(196,245,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.6)] hover:-translate-y-0.5 active:scale-[0.98] active:translate-y-0 overflow-hidden hover:pe-5",
      className
    )}
  >
    <span className="relative z-10 transition-all duration-500 truncate whitespace-nowrap drop-shadow-sm">
      {IS_PRELAUNCH_MODE ? 'Join Waitlist' : 'Get Started'}
    </span>
    <span className={cn(
      "absolute right-1.5 w-6 h-6 top-1/2 -translate-y-1/2 bg-black/10 text-black",
      "rounded-full flex items-center justify-center",
      "transition-all duration-500 group-hover:right-[calc(100%-28px)] group-hover:rotate-45 opacity-0 group-hover:opacity-100"
    )}>
      <ArrowUpRight size={14} />
    </span>
  </a>
);

/* ─── Nav Link ─── */
const NavLink = ({ item, isActive }: { item: typeof ALL_NAV[0]; isActive: boolean }) => (
  <motion.a
    href={`#${item.id}`}
    whileHover={{ y: -2 }}
    whileTap={{ scale: 0.95 }}
    className={cn(
      "relative px-4 py-2 text-[10px] font-bold tracking-[0.15em] uppercase transition-colors duration-300 select-none group flex items-center justify-center",
      isActive ? "text-[#D4AF37]" : "text-neutral-400 hover:text-white"
    )}
  >
    <span className="relative z-10">{item.label}</span>

    {/* Magnetic Underline indicator */}
    <span className={cn(
      "absolute -bottom-1 left-1/2 -translate-x-1/2 h-[2px] transition-all duration-300 rounded-full",
      isActive
        ? "w-full bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent shadow-[0_0_8px_rgba(212,175,55,0.6)]"
        : "w-0 bg-white/50 group-hover:w-3/4"
    )} />
  </motion.a>
);

/* ═══════════════════════════════════════════════════ */
/*                    NAVBAR                          */
/* ═══════════════════════════════════════════════════ */
const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const sectionElemsRef = useRef<(HTMLElement | null)[]>([]);

  /* ── Auth ── */
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    }).finally(() => setSessionChecked(true));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  /* ── Cache section elements ── */
  useEffect(() => {
    sectionElemsRef.current = ALL_NAV.map(n => document.getElementById(n.id));
  }, []);

  /* ── Scroll tracking ── */
  useEffect(() => {
    const handleScroll = () => {
      // Toggle the pill state slightly after beginning to scroll
      setIsScrolled(window.scrollY > 80);
      
      const y = window.scrollY + 200;
      let active: string | null = null;
      for (let i = sectionElemsRef.current.length - 1; i >= 0; i--) {
        const el = sectionElemsRef.current[i];
        if (el && el.offsetTop <= y) { active = ALL_NAV[i].id; break; }
      }
      setActiveSection(active);
    };
    
    // Throttle via requestAnimationFrame
    let raf = 0;
    const throttledScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(handleScroll);
    };

    window.addEventListener('scroll', throttledScroll, { passive: true });
    handleScroll();
    return () => { 
      cancelAnimationFrame(raf); 
      window.removeEventListener('scroll', throttledScroll); 
    };
  }, []);

  /* ── GSAP Aesthetics removed — border glow now uses pure CSS animation for zero JS overhead ── */

  const closeMobileMenu = useCallback(() => setIsMobileNavOpen(false), []);

  return (
    <motion.nav
      ref={navRef}
      initial={{ y: -50, opacity: 0, scale: 0.95 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={{ duration: 1.2, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="fixed top-6 left-0 right-0 z-[100] flex items-center justify-center px-4 md:px-6 pointer-events-none"
    >
      {/* ═══════════════════ DESKTOP UNIFIED PILL (lg+) ═══════════════════ */}
      <motion.div 
        className="hidden lg:flex pointer-events-auto relative desktop-nav-pill"
      >
        
        {/* Animated Gradient Border Layer */}
        <div className={cn(
          "nav-border-glow absolute -inset-[1px] pointer-events-none blur-[0.5px] transition-all duration-700 bg-[linear-gradient(90deg,transparent_20%,rgba(212,175,55,0.4)_50%,transparent_80%)] bg-[length:200%_100%] mix-blend-screen animate-[shimmer_6s_linear_infinite]",
          isScrolled ? "opacity-40 rounded-[32px]" : "opacity-0 rounded-[40px]"
        )} />
        
        {/* Shadow Drop Glow */}
        <div className={cn(
          "absolute inset-0 pointer-events-none transition-all duration-700",
          isScrolled ? "shadow-[0_20px_50px_-15px_rgba(0,0,0,0.8)] rounded-[32px]" : "shadow-[0_10px_30px_-10px_rgba(0,0,0,0.5)] rounded-[40px]"
        )} />

        {/* ── Main Unified Pill Background ── */}
        <motion.div 
          className={cn(
            "relative flex items-center justify-between border transition-all duration-500 overflow-hidden nav-inner-pill",
            "backdrop-blur-md backdrop-saturate-[1.2]",
            isScrolled 
              ? "py-1.5 px-2 bg-[#0a0a0a]/80 border-white/10 rounded-[32px] gap-4" 
              : "py-3 px-6 bg-[#050505]/40 border-white/5 rounded-[40px] gap-10"
          )}
        >
          
          {/* Subtle noise/texture overlay for premium look */}
          <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')] mix-blend-overlay" />

          {/* Left Wing */}
          <div className="relative z-10 flex items-center pl-2 pr-6 border-r border-white/5 mx-2">
            {LEFT_NAV.map((item) => (
              <NavLink key={item.id} item={item} isActive={activeSection === item.id} />
            ))}
          </div>

          {/* ── Unified Logo Center ── */}
          <Link
            to="/"
            className="relative z-20 flex items-center justify-center mx-4 group"
          >
            {/* Ambient center glow inside the pill behind the logo */}
            <div className="absolute inset-0 scale-[3] bg-[#D4AF37]/10 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" />
            
            <motion.div
              whileHover={{ rotate: 180 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
              className="relative flex items-center justify-center w-[42px] h-[42px] rounded-full bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a] border border-[#D4AF37]/20 shadow-[0_0_15px_rgba(212,175,55,0.1)] group-hover:border-[#D4AF37]/60 group-hover:shadow-[0_0_25px_rgba(212,175,55,0.3)] transition-all duration-500"
            >
              <img
                src="/vyxel-logo-transparent.webp"
                alt="Vyxel"
                className="h-5 w-5 object-contain"
              />
            </motion.div>
          </Link>

          {/* Right Wing */}
          <div className="relative z-10 flex items-center pl-6 pr-2 border-l border-white/5 mx-2">
            {RIGHT_NAV.map((item) => (
              <NavLink key={item.id} item={item} isActive={activeSection === item.id} />
            ))}

            {/* CTA Section */}
            <div className="pl-4 ml-2">
              {!IS_PRELAUNCH_MODE && sessionChecked && session ? (
                <Link
                  to="/dashboard"
                  className="group relative flex items-center justify-center gap-2.5 px-6 py-2 h-[38px] rounded-full font-bold text-[12px] tracking-wide text-white bg-gradient-to-b from-zinc-800 to-zinc-900 border border-white/5 transition-all duration-300 shadow-[0_8px_20px_rgba(0,0,0,0.3),inset_0_2px_4px_rgba(255,255,255,0.05)] ring-1 ring-inset ring-white/5 hover:shadow-[0_12px_25px_rgba(0,0,0,0.4),inset_0_2px_4px_rgba(255,255,255,0.1)] hover:-translate-y-0.5 active:scale-[0.98] active:translate-y-0"
                >
                  Dashboard
                </Link>
              ) : (
                <GetStartedButton />
              )}
            </div>
          </div>

        </motion.div>
      </motion.div>

      {/* ═══════════════════ MOBILE/TABLET COMPACT (below lg) ═══════════════════ */}
      <div className={cn(
        "flex w-full lg:hidden items-center justify-between px-2 py-2 rounded-[24px] pointer-events-auto transition-all duration-500 border border-white/10 mobile-nav",
        "bg-[#050505]/80 backdrop-blur-md",
        isScrolled ? "shadow-[0_15px_40px_-10px_rgba(0,0,0,0.8)]" : "shadow-[0_10px_30px_-10px_rgba(0,0,0,0.5)]"
      )}>
        <Link to="/" className="flex items-center pl-3">
          <motion.div
            whileTap={{ scale: 0.9 }}
            className="flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a] border border-[#D4AF37]/30"
          >
            <img src="/vyxel-logo-transparent.webp" alt="Vyxel" className="h-4 w-4" />
          </motion.div>
        </Link>

        <div className="flex items-center gap-2 pr-1">
          <div className="hidden sm:block">
            {(IS_PRELAUNCH_MODE || (sessionChecked && !session)) && <GetStartedButton className="h-[34px] text-[9px] pe-9 ps-3.5" />}
          </div>
          <motion.button
            whileTap={{ scale: 0.9 }}
            className="w-[34px] h-[34px] rounded-full bg-white/5 border border-white/10 text-white flex items-center justify-center"
            onClick={() => setIsMobileNavOpen(true)}
          >
            <Menu className="w-4 h-4" />
          </motion.button>
        </div>
      </div>

      {/* ═══════════════════ MOBILE FULLSCREEN MENU ═══════════════════ */}
      <AnimatePresence>
        {isMobileNavOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20, filter: 'blur(10px)' }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-xl flex flex-col pointer-events-auto overflow-y-auto"
          >
            {/* Ambient gold glow map */}
            <div className="absolute top-[20%] right-[10%] w-[70vw] h-[70vw] bg-gradient-to-br from-[#D4AF37]/10 to-transparent rounded-full blur-[100px] pointer-events-none" />

            <div className="flex items-center justify-between px-6 py-6 relative z-10">
              <Link to="/" onClick={closeMobileMenu} className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a] border border-[#D4AF37]/30 shadow-[0_0_20px_rgba(212,175,55,0.15)]">
                  <img src="/vyxel-logo-transparent.webp" alt="Vyxel" className="h-4 w-4" />
                </div>
                <span className="text-white font-['Orbitron'] font-bold tracking-widest text-lg">VYXEL</span>
              </Link>
              <motion.button
                onClick={closeMobileMenu}
                whileHover={{ rotate: 90 }}
                whileTap={{ scale: 0.9 }}
                className="w-10 h-10 rounded-full bg-white/10 border border-white/20 text-white flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            <div className="flex flex-col gap-2 px-8 py-8 relative z-10 flex-1 justify-center">
              {ALL_NAV.map((item, i) => (
                <motion.a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={closeMobileMenu}
                  initial={{ x: -20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.1 + i * 0.05, duration: 0.5, ease: 'easeOut' }}
                  className="group flex items-center justify-between py-4 border-b border-white/5 last:border-b-0"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] font-mono text-[#D4AF37]/50">
                      0{i + 1}
                    </span>
                    <span className="text-2xl sm:text-3xl font-bold tracking-wider text-neutral-400 group-hover:text-white transition-all duration-300">
                      {item.label}
                    </span>
                  </div>
                  <motion.div
                    whileHover={{ scale: 1.2, rotate: 45 }}
                    className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center group-hover:border-[#D4AF37]/50 group-hover:bg-[#D4AF37]/10 transition-colors"
                  >
                    <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-[#D4AF37]" />
                  </motion.div>
                </motion.a>
              ))}
            </div>

            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.5 }}
              className="px-8 pb-12 flex flex-col gap-3 relative z-10"
            >
              {(IS_PRELAUNCH_MODE || sessionChecked) && (
                !IS_PRELAUNCH_MODE && session ? (
                  <Link
                    to="/dashboard"
                    onClick={closeMobileMenu}
                    className="w-full text-center bg-white text-black px-6 py-4 text-sm font-black uppercase tracking-widest rounded-full"
                  >
                    Go to Dashboard
                  </Link>
                ) : (
                  <>
                    {!IS_PRELAUNCH_MODE ? <Link
                      to="/login"
                      onClick={closeMobileMenu}
                      className="group flex items-center justify-center gap-2.5 px-10 py-4 w-full rounded-full font-bold text-[15px] tracking-wide text-white bg-gradient-to-b from-zinc-800 to-zinc-900 border border-white/5 transition-all duration-300"
                    >
                      Log In
                    </Link> : null}
                    <a
                      href="/waitlist"
                      onClick={closeMobileMenu}
                      className="group relative flex items-center justify-center gap-2.5 px-10 py-4 w-full bg-gradient-to-b from-[#E2FF66] to-[#C4F500] text-black rounded-full font-extrabold text-[15px] tracking-wide transition-all duration-300 shadow-[0_8px_25px_-5px_rgba(196,245,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.5)] ring-1 ring-[#C4F500]/50 hover:-translate-y-1 active:scale-[0.98]"
                    >
                      <Sparkles className="relative z-10 w-4 h-4" />
                      <span className="relative z-10">Join Waitlist</span>
                    </a>
                  </>
                )
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        @keyframes shimmer {
          0%, 100% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
        }
      `}</style>
    </motion.nav>
  );
};

export default Navbar;
