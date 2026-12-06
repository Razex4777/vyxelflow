import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUp } from 'lucide-react';

export default function ScrollToTop() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      // Show button when page is scrolled down 400px
      if (window.scrollY > 400) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }
    };

    // Throttle for performance
    let raf = 0;
    const throttledScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(handleScroll);
    };

    window.addEventListener('scroll', throttledScroll, { passive: true });
    // Check initial state
    handleScroll();
    
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', throttledScroll);
    };
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 50, scale: 0.3, rotateX: 45 }}
          animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
          exit={{ opacity: 0, y: 50, scale: 0.3, rotateX: 45 }}
          transition={{ 
            type: "spring",
            stiffness: 260,
            damping: 20
          }}
          className="fixed bottom-6 right-6 md:bottom-10 md:right-10 z-[90] perspective-1000"
        >
          <button
            onClick={scrollToTop}
            className="group relative outline-none w-12 h-12 md:w-14 md:h-14"
            aria-label="Scroll to top"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {/* Ambient Shadow Layer */}
            <div className="absolute inset-0 bg-[#C4F500]/30 rounded-xl blur-xl transition-all duration-300 group-hover:bg-[#C4F500]/50 group-hover:blur-2xl" />

            {/* Bottom 3D Face (Thickness) */}
            <div className="absolute inset-0 rounded-xl bg-[#8AAB00] translate-y-[6px] border border-[#6A8400] transition-transform duration-200 group-active:translate-y-[2px]" />
            
            {/* Top 3D Face */}
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-gradient-to-b from-[#E2FF66] to-[#C4F500] border border-[#E2FF66] text-black shadow-[inset_0_2px_6px_rgba(255,255,255,0.7)] transition-transform duration-200 group-hover:-translate-y-[2px] group-active:translate-y-0 overflow-hidden">
              
              {/* Glossy Top Highlight */}
              <div className="absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-b from-white/50 to-transparent opacity-80 pointer-events-none" />
              
              <ArrowUp className="relative z-10 w-6 h-6 stroke-[3px] drop-shadow-md transition-transform duration-300 group-hover:-translate-y-1" />
            </div>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
