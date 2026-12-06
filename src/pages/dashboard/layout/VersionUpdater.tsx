import { useState, useEffect, useRef, useCallback } from 'react';
import { Zap, RefreshCw, X, ChevronRight, Crown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../../../utils/cn';

export const VersionUpdater = () => {
    const [updateAvailable, setUpdateAvailable] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [dismissed, setDismissed] = useState(false);
    const hasDetectedRef = useRef(false);
    const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Helper to compare version numbers properly (e.g., 1.10.0 > 1.9.0-beta)
    const compareVersions = (v1: string | number, v2: string | number) => {
        if (typeof v1 === 'number' && typeof v2 === 'number') return v1 - v2;
        
        const s1 = String(v1);
        const s2 = String(v2);
        
        const [main1, pre1] = s1.split(/-(.+)/);
        const [main2, pre2] = s2.split(/-(.+)/);
        
        const p1 = main1.split('.').map(s => parseInt(s, 10) || 0);
        const p2 = main2.split('.').map(s => parseInt(s, 10) || 0);
        
        for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
            const num1 = p1[i] || 0;
            const num2 = p2[i] || 0;
            if (num1 > num2) return 1;
            if (num1 < num2) return -1;
        }
        
        // Handle pre-release suffixes (stable version > pre-release)
        if (pre1 && !pre2) return -1;
        if (!pre1 && pre2) return 1;
        if (pre1 && pre2) return pre1.localeCompare(pre2);
        
        return 0;
    };

    /**
     * Delayed close — gives user 150ms grace period to cross the gap
     * between the trigger button and the popover. If they re-enter
     * (handleOpen), the timer is cancelled and the popover stays open.
     */
    const handleOpen = useCallback(() => {
        if (closeTimerRef.current) {
            clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
        if (window.innerWidth >= 640) setIsOpen(true);
    }, []);

    const handleClose = useCallback(() => {
        if (window.innerWidth >= 640) {
            closeTimerRef.current = setTimeout(() => setIsOpen(false), 150);
        }
    }, []);

    // Cleanup close timer on unmount
    useEffect(() => {
        return () => {
            if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        };
    }, []);

    useEffect(() => {
        let initialTimeout: ReturnType<typeof setTimeout>;
        let autoDismissTimeout: ReturnType<typeof setTimeout>;
        
        const checkVersion = async () => {
            if (hasDetectedRef.current) return;
            try {
                const response = await fetch(`/version.json?t=${Date.now()}`);
                if (!response.ok) return;
                const data = await response.json();
                
                // @ts-ignore: __APP_VERSION__ is passed by Vite define plugin
                if (data.version && typeof __APP_VERSION__ !== 'undefined' && compareVersions(data.version, __APP_VERSION__) > 0) {
                    setUpdateAvailable(true);
                    hasDetectedRef.current = true;
                    // Auto-open briefly to grab attention
                    setIsOpen(true);
                    autoDismissTimeout = setTimeout(() => setIsOpen(false), 5000);
                }
            } catch (e) {
                // Silently ignore network fetch errors
            }
        };

        const interval = setInterval(checkVersion, 60000);
        window.addEventListener('focus', checkVersion);
        initialTimeout = setTimeout(checkVersion, 5000);

        return () => {
            clearInterval(interval);
            clearTimeout(initialTimeout);
            clearTimeout(autoDismissTimeout);
            window.removeEventListener('focus', checkVersion);
        };
    }, []);

    if (!updateAvailable || dismissed) return null;

    // ─── Shared panel content (used in both popover & bottom sheet) ────────
    const panelContent = (
        <div className="relative p-4 sm:p-5">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <div className="w-6 h-6 flex items-center justify-center rounded-md bg-gradient-to-br from-[#ffce33] to-[#f59e0b] shadow-[0_0_10px_rgba(255,188,0,0.3)]">
                        <Crown className="w-3.5 h-3.5 text-[#16171d] fill-current" />
                    </div>
                    <span className="text-[10px] sm:text-[11px] font-black tracking-widest text-[#ffbc00] uppercase pt-0.5">
                        System Update
                    </span>
                </div>
                <button 
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDismissed(true);
                        setIsOpen(false);
                    }}
                    className="p-1 rounded-md text-white/40 hover:text-white/80 hover:bg-white/5 transition-colors"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>

            {/* Content */}
            <h3 className="text-lg sm:text-sidebar font-bold text-white mb-2 tracking-tight">
                Vercel Delivery
            </h3>
            
            <div className="flex items-center gap-2 mb-3">
                <span className="text-[11px] font-medium text-neutral-400">Next Step:</span>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold text-[#1a1b23] bg-gradient-to-r from-[#ffce33] to-[#ffbc00] uppercase tracking-wider">
                    Refresh Now
                </span>
            </div>

            <p className="text-xs text-neutral-400 leading-relaxed mb-1">
                A new version of the app has just been deployed with advanced capabilities.
            </p>
            <p className="text-xs font-semibold text-[#ffbc00] mb-4">
                Upgrade instantly.
            </p>

            {/* CTA button */}
            <button
                onClick={() => window.location.reload()}
                className="w-full relative group/btn flex items-center justify-center gap-2 py-2.5 rounded-lg bg-gradient-to-r from-[#ffce33] via-[#ffbc00] to-[#f59e0b] text-[#1a1b23] font-bold text-xs sm:text-sm shadow-[0_4px_16px_rgba(255,188,0,0.2)] hover:shadow-[0_8px_24px_rgba(255,188,0,0.4)] transition-all duration-300 active:scale-95 overflow-hidden"
            >
                <div className="absolute inset-0 bg-white/30 translate-x-[-100%] group-hover/btn:translate-x-[100%] transition-transform duration-700 ease-in-out skew-x-12" />
                <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                <span className="pt-0.5 tracking-wide">Reload Application</span>
                <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5] opacity-60 -ml-1 group-hover/btn:translate-x-1 transition-transform" />
            </button>
        </div>
    );

    return (
        <>
            {/* ═══ Badge Button + Popover wrapper ═══ */}
            {/* Both trigger and popover share the same hover parent so
                the mouse can travel between them without triggering close */}
            <div
                className="relative flex items-center z-50 mr-0 sm:mr-1"
                onMouseEnter={handleOpen}
                onMouseLeave={handleClose}
            >
                <motion.button
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    onClick={() => {
                        // Mobile: toggle bottom sheet. Desktop: reload directly.
                        if (window.innerWidth < 640) {
                            setIsOpen(prev => !prev);
                        } else {
                            window.location.reload();
                        }
                    }}
                    className={cn(
                        "relative flex items-center justify-center gap-1.5 h-8 sm:h-9 px-3 sm:px-4 rounded-lg sm:rounded-xl",
                        "bg-[#ffbc00]/10 text-[#ffbc00] border border-[#ffbc00]/30",
                        "shadow-[0_0_15px_rgba(255,188,0,0.15)] transition-all duration-300",
                        "hover:bg-[#ffbc00]/20 hover:border-[#ffbc00]/50 hover:shadow-[0_0_25px_rgba(255,188,0,0.3)]",
                        "active:scale-95 group font-bold overflow-hidden"
                    )}
                >
                    {/* Glare effect */}
                    <div className="absolute inset-0 bg-white/10 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 ease-in-out skew-x-12" />

                    <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-[#ffbc00] drop-shadow-[0_0_8px_rgba(255,188,0,0.6)] animate-pulse" />
                    <span className="text-[11px] sm:text-xs tracking-wide">NEW UPDATE</span>
                </motion.button>

                {/* ═══ Desktop Popover (hidden on mobile) ═══ */}
                <AnimatePresence>
                    {isOpen && (
                        <motion.div
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 8, scale: 0.95 }}
                            transition={{ duration: 0.2, ease: "easeOut" }}
                            className="hidden sm:block absolute top-[calc(100%+6px)] right-[-10px] w-[280px] rounded-2xl bg-[#16171d] border border-white/[0.08] shadow-2xl backdrop-blur-xl overflow-hidden cursor-default z-[100]"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Golden accent top line */}
                            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#ffbc00] to-transparent opacity-60" />
                            {/* Inner top gradient */}
                            <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-[#ffbc00]/10 to-transparent pointer-events-none" />
                            {panelContent}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* ═══ Mobile Bottom Sheet (only < sm) ═══ */}
            <AnimatePresence>
                {isOpen && (
                    <>
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="sm:hidden fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm"
                            onClick={() => setIsOpen(false)}
                        />

                        {/* Sheet */}
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 32, stiffness: 400 }}
                            className="sm:hidden fixed bottom-0 left-0 right-0 z-[201] rounded-t-3xl bg-[#16171d] border-t border-white/[0.08] shadow-[0_-8px_40px_rgba(0,0,0,0.6)] overflow-hidden"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Golden accent top line */}
                            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#ffbc00] to-transparent opacity-60" />
                            {/* Inner top gradient */}
                            <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-[#ffbc00]/10 to-transparent pointer-events-none" />

                            {/* Drag handle */}
                            <div className="flex justify-center pt-3 pb-1">
                                <div className="w-10 h-1 rounded-full bg-white/[0.15]" />
                            </div>

                            {panelContent}

                            {/* Safe area padding for devices with home indicator */}
                            <div className="h-safe-area-inset-bottom pb-4" />
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
};
