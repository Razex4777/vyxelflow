/**
 * CookieSettingsModal — Per-category cookie consent modal
 * Reuses existing Dialog + Toggle components.
 */

import { useState, useEffect } from 'react';
import { Dialog, DialogHeader, DialogContent, DialogFooter } from '../ui/Dialog';
import { Toggle } from '../ui/Toggle';
import { useCookieConsent } from '../../contexts/CookieConsentContext';
import type { CookieConsentPreferences } from '../../../supabase/types/consent.types';

const CATEGORIES: {
  key: keyof Pick<CookieConsentPreferences, 'functional' | 'analytics' | 'marketing'>;
  label: string;
  description: string;
  icon: string;
}[] = [
  {
    key: 'functional',
    label: 'Functional',
    description: 'Remember your preferences and session settings for a smoother experience.',
    icon: '🔧',
  },
  {
    key: 'analytics',
    label: 'Analytics',
    description: 'Help us improve by allowing anonymized usage data collection.',
    icon: '📊',
  },
  {
    key: 'marketing',
    label: 'Marketing',
    description: 'Enable Facebook integration and targeted content features.',
    icon: '🎯',
  },
];

const CookieSettingsModal = () => {
  const { consent, isSettingsOpen, closeSettings, updateConsent, acceptAll, declineAll } = useCookieConsent();
  const [draft, setDraft] = useState({
    functional: consent.functional,
    analytics: consent.analytics,
    marketing: consent.marketing,
  });

  // Sync draft when modal opens or consent changes
  useEffect(() => {
    if (isSettingsOpen) {
      setDraft({
        functional: consent.functional,
        analytics: consent.analytics,
        marketing: consent.marketing,
      });
    }
  }, [isSettingsOpen, consent]);

  const handleSave = () => {
    updateConsent(draft);
    closeSettings();
  };

  const handleAcceptAll = () => {
    acceptAll();
    closeSettings();
  };

  const handleDeclineAll = () => {
    declineAll();
    closeSettings();
  };

  return (
    <Dialog open={isSettingsOpen} onClose={closeSettings} className="max-w-lg">
      <DialogHeader onClose={closeSettings}>
        <div className="flex items-center gap-2">
          <span className="text-base">🍪</span>
          <span className="text-sm font-bold text-white">Cookie Preferences</span>
        </div>
      </DialogHeader>

      <DialogContent className="space-y-5">
        <p className="text-xs text-neutral-400 leading-relaxed">
          Manage how we use cookies. Essential cookies are required for the app to function and cannot be disabled.
        </p>

        {/* Essential — always on */}
        <div className="flex items-start justify-between gap-4 py-3 border-b border-white/[0.04]">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm">🔒</span>
              <span className="text-sm font-bold text-white">Essential</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                Required
              </span>
            </div>
            <p className="text-xs text-neutral-400">
              Required for authentication, security, and core functionality.
            </p>
          </div>
          <Toggle checked disabled size="sm" />
        </div>

        {/* Toggleable categories */}
        {CATEGORIES.map((cat) => (
          <div key={cat.key} className="flex items-start justify-between gap-4 py-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm">{cat.icon}</span>
                <span className="text-sm font-bold text-white">{cat.label}</span>
              </div>
              <p className="text-xs text-neutral-400">{cat.description}</p>
            </div>
            <Toggle
              checked={draft[cat.key]}
              onChange={(e) => setDraft((prev) => ({ ...prev, [cat.key]: e.target.checked }))}
              size="sm"
            />
          </div>
        ))}
      </DialogContent>

      <DialogFooter className="flex-col sm:flex-row gap-2">
        <button
          onClick={handleDeclineAll}
          className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-400 border border-white/[0.08] hover:border-white/20 hover:text-white transition-all w-full sm:w-auto"
        >
          Decline All
        </button>
        <button
          onClick={handleAcceptAll}
          className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-300 hover:text-white transition-colors w-full sm:w-auto"
        >
          Accept All
        </button>
        <button
          onClick={handleSave}
          className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 transition-colors shadow-lg shadow-blue-600/20 w-full sm:w-auto"
        >
          Save Preferences
        </button>
      </DialogFooter>
    </Dialog>
  );
};

export default CookieSettingsModal;
