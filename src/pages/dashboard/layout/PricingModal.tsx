/**
 * Pricing Modal Component
 * Accessible modal with focus trap and keyboard navigation
 */

import { useEffect, useRef, useCallback } from 'react';
import { X, Check, Zap, Rocket, Shield } from 'lucide-react';

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Get all focusable elements within a container */
const getFocusableElements = (container: HTMLElement): HTMLElement[] => {
  const elements = container.querySelectorAll<HTMLElement>(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  return Array.from(elements).filter(el => !el.hasAttribute('disabled'));
};

export const PricingModal = ({ isOpen, onClose }: PricingModalProps) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  // Memoized keydown handler for Escape and focus trap
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onClose();
      return;
    }

    // Focus trap - Tab/Shift+Tab cycling with escaped focus handling
    if (event.key === 'Tab' && modalRef.current) {
      const focusableElements = getFocusableElements(modalRef.current);
      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const isInsideModal = modalRef.current.contains(document.activeElement);

      // If focus escaped the modal, redirect it back
      if (!isInsideModal) {
        event.preventDefault();
        (event.shiftKey ? lastElement : firstElement).focus();
        return;
      }

      if (event.shiftKey) {
        // Shift+Tab: if on first element or escaped, go to last
        if (document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab: if on last element, go to first
        if (document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    }
  }, [onClose]);

  // Effect 1: Save/restore focus when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      // Save previously focused element when opening
      previousActiveElement.current = document.activeElement as HTMLElement;
      
      // Focus the close button when modal opens
      requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
    } else {
      // Restore focus when closing
      previousActiveElement.current?.focus();
    }
  }, [isOpen]);

  // Effect 2: Add/remove keydown listener (separate to avoid re-running focus logic)
  useEffect(() => {
    if (!isOpen) return;

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleKeyDown]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pricing-modal-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300"
        onClick={onClose}
        aria-hidden="true"
      />
      
      {/* Modal Container */}
      <div
        ref={modalRef}
        className="relative w-full max-w-6xl max-h-[95vh] overflow-y-auto bg-zinc-950/90 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-white/10 shadow-[0_0_80px_-15px_rgba(0,0,0,0.7)] animate-in zoom-in-95 duration-300 scrollbar-hide"
      >
        {/* Glow Effects */}
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-blue-500/50 to-transparent" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[300px] h-[300px] bg-blue-500/20 rounded-full blur-[100px] opacity-60 pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[300px] h-[300px] bg-purple-500/10 rounded-full blur-[100px] opacity-60 pointer-events-none" />

        <button
          ref={closeButtonRef}
          onClick={onClose}
          className="absolute top-4 right-4 sm:top-6 sm:right-6 h-10 w-10 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white z-50 transition-all focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Close pricing modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-10 lg:p-14 relative z-10 w-full">
          <div className="text-center mb-12 lg:mb-16">
            <h2 id="pricing-modal-title" className="text-3xl sm:text-4xl lg:text-5xl font-black mb-4 text-white tracking-tight">
              Unlock Your <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400">Full Potential</span>
            </h2>
            <p className="text-zinc-400 text-base sm:text-lg max-w-2xl mx-auto">
              Choose the perfect plan for your needs. Scale effortlessly as you grow.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 max-w-5xl mx-auto">
            {/* Free Tier */}
            <div className="relative group rounded-3xl bg-white/[0.02] border border-white/[0.05] p-8 transition-all hover:bg-white/[0.04] flex flex-col">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-semibold text-white">Starter</h3>
                <Zap className="w-5 h-5 text-zinc-500" />
              </div>
              <div className="mb-6">
                <span className="text-4xl font-bold text-white">Free</span>
              </div>
              <p className="text-zinc-400 text-sm mb-8 min-h-[40px]">Perfect for exploring the platform and testing ideas.</p>
              
              <ul className="space-y-4 mb-8 flex-1">
                {['1 Project', 'Basic Analytics', 'Community Support', '1GB Storage'].map((feature, i) => (
                  <li key={i} className="flex items-center text-sm text-zinc-300">
                    <Check className="w-4 h-4 text-blue-400 mr-3 shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              
              <button className="w-full mt-auto py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-medium transition-colors border border-transparent hover:border-white/10">
                Get Started
              </button>
            </div>

            {/* Pro Tier (Highlighted) */}
            <div className="relative group flex flex-col rounded-3xl bg-gradient-to-b from-blue-900/20 to-indigo-900/10 border border-blue-500/30 p-8 transform lg:-translate-y-4 shadow-2xl overflow-hidden shadow-blue-900/20">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-blue-400 to-indigo-500" />
              <div className="absolute top-4 right-4 px-3 py-1 text-xs font-semibold bg-blue-500/20 text-blue-300 rounded-full border border-blue-500/30">
                Most Popular
              </div>
              
              <div className="flex justify-between items-center mb-6 mt-2">
                <h3 className="text-xl font-semibold text-white">Pro</h3>
                <Rocket className="w-5 h-5 text-blue-400" />
              </div>
              <div className="mb-6 flex items-baseline gap-1">
                <span className="text-4xl font-bold text-white">$29</span>
                <span className="text-zinc-400">/month</span>
              </div>
              <p className="text-blue-100/70 text-sm mb-8 min-h-[40px]">For professionals and growing teams building great things.</p>
              
              <ul className="space-y-4 mb-8 flex-1">
                {['Unlimited Projects', 'Advanced Analytics', 'Priority Support', '100GB Storage', 'Custom Domains'].map((feature, i) => (
                  <li key={i} className="flex items-center text-sm text-zinc-200">
                    <Check className="w-4 h-4 text-blue-400 mr-3 shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              
              <button className="w-full mt-auto py-3 rounded-xl bg-blue-500 hover:bg-blue-600 shadow-[0_0_20px_-5px_rgba(59,130,246,0.5)] hover:shadow-[0_0_30px_-5px_rgba(59,130,246,0.6)] text-white font-semibold transition-all">
                Upgrade to Pro
              </button>
            </div>

            {/* Business Tier */}
            <div className="bg-white/[0.02] border border-white/[0.05] rounded-2xl p-6 relative flex flex-col h-full transform transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_30px_rgba(255,255,255,0.04)] hover:bg-white/[0.04]">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-semibold text-white">Business</h3>
                <Shield className="w-5 h-5 text-zinc-500" />
              </div>
              <div className="mb-6">
                <span className="text-4xl font-bold text-white">Custom</span>
              </div>
              <p className="text-zinc-400 text-sm mb-8 min-h-[40px]">For large organizations with advanced security needs.</p>
              
              <ul className="space-y-4 mb-8 flex-1">
                {['Custom Limits', 'Dedicated Manager', '24/7 Phone Support', 'SSO & Advanced Security', 'Custom Onboarding'].map((feature, i) => (
                  <li key={i} className="flex items-center text-sm text-zinc-300">
                    <Check className="w-4 h-4 text-zinc-400 mr-3 shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              
              <button className="w-full mt-auto py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-medium transition-colors border border-transparent hover:border-white/10">
                Contact Sales
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
