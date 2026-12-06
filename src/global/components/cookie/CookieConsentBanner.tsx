/**
 * CookieConsentBanner — Bottom slide-up consent banner
 * Shows on first visit when user hasn't responded to cookie consent.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { Cookie, Settings } from 'lucide-react';
import { useCookieConsent } from '../../contexts/CookieConsentContext';

const CookieConsentBanner = () => {
  const { consent, acceptAll, declineAll, openSettings } = useCookieConsent();

  return (
    <AnimatePresence>
      {!consent.hasResponded && (
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="fixed bottom-0 left-0 right-0 z-[90] p-3 sm:p-4"
        >
          <div className="max-w-4xl mx-auto rounded-2xl border border-white/[0.06] bg-[#0f0f0f]/95 backdrop-blur-xl shadow-2xl shadow-black/40 p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              {/* Icon + Text */}
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 shrink-0 mt-0.5">
                  <Cookie className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white mb-1">We value your privacy</h3>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    We use cookies to enhance your experience, analyze site traffic, and serve targeted content.
                    You can choose which categories to allow or decline all non-essential cookies.
                  </p>
                </div>
              </div>

              {/* Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
                <button
                  onClick={declineAll}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-400 border border-white/[0.08] hover:border-white/20 hover:text-white transition-all"
                >
                  Decline All
                </button>
                <button
                  onClick={openSettings}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-300 hover:text-white flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Customize
                </button>
                <button
                  onClick={acceptAll}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 transition-colors shadow-lg shadow-blue-600/20"
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CookieConsentBanner;
