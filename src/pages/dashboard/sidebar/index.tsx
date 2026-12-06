import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { authService, supabase } from '../../../supabase';
import { NAVIGATION } from './navigation';
import { useUnsavedChanges } from '../../../global';
import { ModeSwitcher, type AppMode } from './ModeSwitcher';
import { SidebarNavigation } from './SidebarNavigation';
import { SidebarBottom } from './SidebarBottom';
import type { ProfileWithPlan } from '../../../supabase/types/profiles.types';
import type { SidebarMode } from '../layout/hooks/useSidebarDrag';

const SIDEBAR_MIN_WIDTH = 72;

interface SidebarProps {
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  onUpgradeClick: () => void;
  width: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onDragStart: () => void;
  isDragging: boolean;
  mode: SidebarMode;
  setMode: (mode: SidebarMode) => void;
  topOffset?: number;
  bottomOffset?: number;
}

const Sidebar = ({
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  onUpgradeClick,
  width,
  isCollapsed: propIsCollapsed,
  onToggleCollapse,
  onDragStart,
  isDragging,
  mode,
  setMode,
  topOffset = 56,
  bottomOffset = 0
}: SidebarProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [userProfile, setUserProfile] = useState<ProfileWithPlan | null>(null);
  const [logoError, setLogoError] = useState(false);
  const [expandedItems, setExpandedItems] = useState<string[]>([]);
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);
  const [appMode, setAppMode] = useState<AppMode>(() => {
    if (typeof window === 'undefined') return 'core';
    // Deep-link to a /protocols/* or /studio/* route → flip mode immediately so
    // the right sidebar group is highlighted on first paint.
    if (window.location.pathname.startsWith('/dashboard/protocols')) return 'protocols';
    if (window.location.pathname.startsWith('/dashboard/studio')) return 'studio';
    const stored = window.localStorage.getItem('vyxel.appMode');
    if (stored === 'protocols' || stored === 'core' || stored === 'studio') {
      return stored as AppMode;
    }
    return 'core';
  });
  const [isHoverZoneHovered, setIsHoverZoneHovered] = useState(false);
  const [isEdgeHovered, setIsEdgeHovered] = useState(false);
  const isEdgeHoveredRef = useRef(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const collapseDelayRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartX = useRef<number | null>(null);
  const { checkNavigation } = useUnsavedChanges();

  // Safe navigation that checks for unsaved changes
  const safeNavigate = (path: string) => {
    if (!checkNavigation()) return; // Block navigation, warning triggered
    navigate(path);
    if (!isDesktop) {
      setIsMobileMenuOpen(false);
    }
  };

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1024px)');
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener('change', handler);
    
    return () => {
      mql.removeEventListener('change', handler);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (collapseDelayRef.current) clearTimeout(collapseDelayRef.current);
    };
  }, []);

  // Local hover state computed directly
  const isCollapsed = isDesktop && mode === 'hover' ? !isHoverZoneHovered : propIsCollapsed;

  // Edge swipe detection for mobile (replaces hover mode)
  useEffect(() => {
    if (isDesktop) return;

    const EDGE_SWIPE_THRESHOLD = 16;
    const SWIPE_COMPLETE_THRESHOLD = 60;

    const handleTouchStart = (e: TouchEvent) => {
      const x = e.touches[0].clientX;
      if (x <= EDGE_SWIPE_THRESHOLD) {
        touchStartX.current = x;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (touchStartX.current === null) return;
      
      const x = e.touches[0].clientX;
      const diff = x - touchStartX.current;
      
      if (diff > EDGE_SWIPE_THRESHOLD && diff < SWIPE_COMPLETE_THRESHOLD) {
        setIsEdgeHovered(true);
        isEdgeHoveredRef.current = true;
      } else if (diff >= SWIPE_COMPLETE_THRESHOLD && !isMobileMenuOpen) {
        setIsMobileMenuOpen(true);
        setIsEdgeHovered(false);
        isEdgeHoveredRef.current = false;
        touchStartX.current = null;
      } else if (diff <= -10) {
        setIsEdgeHovered(false);
        isEdgeHoveredRef.current = false;
      }
    };

    const handleTouchEnd = () => {
      if (touchStartX.current !== null && isEdgeHoveredRef.current) {
        setIsMobileMenuOpen(true);
      }
      setIsEdgeHovered(false);
      isEdgeHoveredRef.current = false;
      touchStartX.current = null;
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: true });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDesktop, isMobileMenuOpen, setIsMobileMenuOpen]);



  useEffect(() => {
    let cancelled = false;

    const fetchProfile = async () => {
      try {
        const cached = localStorage.getItem('cache:vyxel_profile');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (!cancelled) {
            setUserProfile(parsed);
          }
        }
      } catch { }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from('profiles')
        .select(`*, plan:plans(name, price, billing_cycle, max_active_protocols, max_active_tools, max_integrations, benefits, monthly_token_limit)`)
        .eq('id', user.id)
        .single();

      if (cancelled) return;

      if (data) {
        try {
          localStorage.setItem('cache:vyxel_profile', JSON.stringify(data));
        } catch { }
        setUserProfile(data);
      }
    };

    fetchProfile();
    return () => { cancelled = true; };
  }, []);

  // Auto-expand active groups (supports 2-level nesting)
  useEffect(() => {
    NAVIGATION.forEach(group => {
      group.items.forEach(item => {
        if (item.children && location.pathname.startsWith(item.path)) {
          setExpandedItems(prev => prev.includes(item.path) ? prev : [...prev, item.path]);
          item.children.forEach(child => {
            if (child.children && location.pathname.startsWith(child.path)) {
              setExpandedItems(prev => prev.includes(child.path) ? prev : [...prev, child.path]);
            }
          });
        }
      });
    });
  }, [location.pathname]);

  const toggleExpand = (path: string) => {
    setExpandedItems(prev =>
      prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]
    );
  };

  const handleLogout = async () => {
    try {
      await authService.signOut();
      navigate('/login');
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };


  
  // Hover mode: sidebar is fully hidden off-screen, slides in on left-edge hover
  const isHoverMode = isDesktop && mode === 'hover';
  const isHoverExpanded = isHoverMode && isHoverZoneHovered;
  const currentSidebarWidth = isDesktop
    ? (isHoverMode
        ? width  // always use full width when rendering (position controls visibility)
        : (isCollapsed ? SIDEBAR_MIN_WIDTH : width))
    : 280;

  return (
    <>
      {/* Edge swipe indicator for mobile */}
      {!isDesktop && !isMobileMenuOpen && (
        <div 
          className={cn(
            "fixed inset-y-0 left-0 z-40 transition-all duration-200 pointer-events-none",
            isEdgeHovered ? "w-2" : "w-1"
          )}
        >
          <div className={cn(
            "w-full h-full bg-gradient-to-b from-transparent to-transparent",
            isEdgeHovered ? "via-[#c5f04a]/30" : "via-[#c5f04a]/5"
          )} />
        </div>
      )}

      {/* Left-edge viewport trigger — invisible strip at the very left of the screen */}
      {isHoverMode && !isHoverExpanded && (
        <div
          className="fixed left-0 top-0 bottom-0 z-[59] pointer-events-auto"
          style={{ width: 14 }}
          onMouseEnter={() => {
            if (collapseDelayRef.current) {
              clearTimeout(collapseDelayRef.current);
              collapseDelayRef.current = null;
            }
            setIsHoverZoneHovered(true);
          }}
        />
      )}
      
      <motion.aside
        onMouseEnter={() => {
          if (isHoverMode) {
            if (collapseDelayRef.current) {
              clearTimeout(collapseDelayRef.current);
              collapseDelayRef.current = null;
            }
            setIsHoverZoneHovered(true);
          }
        }}
        onMouseLeave={() => {
          if (isHoverMode) {
            collapseDelayRef.current = setTimeout(() => {
              setIsHoverZoneHovered(false);
              collapseDelayRef.current = null;
            }, 300);
          }
        }}
        animate={{
          left: isHoverMode
            ? (isHoverExpanded ? 0 : -(currentSidebarWidth + 20))
            : (isDesktop ? 12 : 0),
          width: currentSidebarWidth,
        }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className={cn(
        'fixed flex flex-col',
        isDesktop ? (isHoverMode ? 'rounded-r-2xl' : 'rounded-2xl') : 'inset-y-0 left-0 z-50',
        !isDesktop && !isMobileMenuOpen && '-translate-x-full',
        !isDragging && 'transition-[opacity,transform] duration-300 ease-out',
        'bg-gradient-to-b from-[#1d1e26] via-[#15161c] to-[#0a0b0f]'
      )}
      style={{
        top: isDesktop ? (isHoverMode ? 0 : topOffset) : 0,
        bottom: isDesktop ? (isHoverMode ? 0 : bottomOffset) : 0,
        zIndex: isDesktop ? (isHoverExpanded ? 60 : 50) : 50,
        borderRight: '1px solid rgba(255,255,255,0.04)',
        boxShadow: isHoverExpanded
          ? '12px 0 60px rgba(0,0,0,0.8), 4px 0 20px rgba(0,0,0,0.5)'
          : '8px 0 48px rgba(0,0,0,0.6)',
      }}
    >
      {/* Drag Handle - Right edge (desktop only, not in hover mode) */}
      {
        isDesktop && !isHoverMode && (
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              onDragStart();
            }}
            className={cn(
              "absolute top-1/2 -translate-y-1/2 -right-1 w-3 h-24 cursor-col-resize z-50 group rounded-full",
              "hover:bg-[#c5f04a]/20 transition-colors",
              isDragging && "bg-[#c5f04a]/30"
            )}
          >
            {/* Visual indicator on hover */}
            <div className={cn(
              "absolute top-1/2 -translate-y-1/2 right-0.5 w-1 h-12 rounded-full",
              "bg-white/10 group-hover:bg-[#c5f04a]/50 transition-all",
              isDragging && "bg-[#c5f04a]"
            )} />
          </div>
        )
      }


      {/* Logo Area */}
      <div className={cn(
        "h-16 flex items-center justify-center relative overflow-hidden transition-all duration-500 shrink-0",
        isCollapsed ? "px-2" : "px-5",
        'border-b border-white/[0.04]'
      )}>
        <Link 
          to="/dashboard" 
          className={cn("flex items-center group", isCollapsed ? "justify-center" : "gap-3 w-full")}
          onClick={(e) => {
            // Guard the home link the same way the rest of the sidebar does.
            // Using <Link> directly bypasses safeNavigate — so on a dirty
            // calendar/protocol page the user could escape to /dashboard
            // without triggering the unsaved-changes shake.
            e.preventDefault();
            safeNavigate('/dashboard');
          }}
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
                <span
                  className="font-black font-orbitron text-lg text-blue-500"
                  role="img"
                  aria-label="Vyxel logo"
                >
                  C
                </span>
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
              <span className="text-[10px] font-medium tracking-wide mt-0.5 text-white/60">AI Dashboard</span>
            </div>
          )}
        </Link>
        {!isCollapsed && (
          <button
            className={cn(
              "ml-auto lg:hidden transition-transform hover:rotate-90",
              "text-zinc-500 hover:text-white"
            )}
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <ModeSwitcher
        currentMode={appMode}
        onChangeMode={(mode) => {
          // Mode switch routes to a new path, so guard it through
          // safeNavigate when a hub-jump is needed. Otherwise the user
          // can flip from Studio (with unsaved calendar changes) to
          // Protocols and silently lose drafts.
          //
          // Razex Xelite — `targetPath` is the *base* used for the
          // already-on-it check. The actual landing path may be more
          // specific (Studio doesn't have an index route — it lands on
          // /library by default).
          const targetPath = mode === 'protocols'
            ? '/dashboard/protocols'
            : mode === 'studio'
              ? '/dashboard/studio'
              : null;
          const willNavigate =
            targetPath !== null && !window.location.pathname.startsWith(targetPath);
          if (willNavigate && !checkNavigation()) return;

          setAppMode(mode);
          try {
            window.localStorage.setItem('vyxel.appMode', mode);
          } catch {
            // localStorage can throw in private mode / quota — non-fatal
          }
          if (willNavigate && targetPath) {
            const landing = mode === 'studio' ? '/dashboard/studio/library' : targetPath;
            navigate(landing);
          }
        }}
        isCollapsed={isCollapsed}
      />

      {/* Navigation */}
      <div className={cn("flex-1 min-h-0 overflow-x-hidden overflow-y-auto pt-2 pb-4 space-y-6 scrollbar-custom", isCollapsed ? "px-2" : "px-3")}>
        <SidebarNavigation
          appMode={appMode}
          isCollapsed={isCollapsed}
          expandedItems={expandedItems}
          toggleExpand={toggleExpand}
          onToggleCollapse={onToggleCollapse}
          safeNavigate={safeNavigate}
          timeoutRef={timeoutRef}
        />
      </div>

      {/* Bottom: Billing, Profile, Mode, Logout */}
      <SidebarBottom
        isCollapsed={isCollapsed}
        userProfile={userProfile}
        safeNavigate={safeNavigate}
        handleLogout={handleLogout}
        mode={mode}
        setMode={setMode}
      />
    </motion.aside>
    </>
  );
};

export default Sidebar;