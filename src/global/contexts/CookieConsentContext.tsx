/**
 * CookieConsentContext — Global consent state manager
 * Reads localStorage synchronously for instant UI, syncs to Supabase in background.
 */

import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { supabase } from '../../supabase/core/client';
import { consentService } from '../../supabase/consent';
import type { CookieConsentPreferences, CookieConsentStorage, ConsentSource } from '../../supabase/types/consent.types';

const STORAGE_KEY = 'cookie_consent';
const ANONYMOUS_ID_KEY = 'cookie_anonymous_id';

const DEFAULT_CONSENT: CookieConsentPreferences = {
  essential: true,
  functional: false,
  analytics: false,
  marketing: false,
  publicProfile: true,
  hasResponded: false,
};

function readLocalConsent(): CookieConsentPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONSENT;
    const parsed: CookieConsentStorage = JSON.parse(raw);
    return {
      essential: true,
      functional: parsed.functional ?? false,
      analytics: parsed.analytics ?? false,
      marketing: parsed.marketing ?? false,
      publicProfile: parsed.publicProfile ?? true,
      hasResponded: true,
    };
  } catch {
    return DEFAULT_CONSENT;
  }
}

function writeLocalConsent(prefs: Omit<CookieConsentPreferences, 'hasResponded'>): void {
  const storage: CookieConsentStorage = {
    essential: prefs.essential,
    functional: prefs.functional,
    analytics: prefs.analytics,
    marketing: prefs.marketing,
    publicProfile: prefs.publicProfile,
    respondedAt: new Date().toISOString(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(storage));
}

function generateUUID(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch { /* fallback below */ }

  // Fallback: UUID v4 using crypto.getRandomValues or Math.random
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  // Last resort: Math.random-based UUID v4
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getOrCreateAnonymousId(): string {
  const existing = localStorage.getItem(ANONYMOUS_ID_KEY);
  if (existing) return existing;
  const id = generateUUID();
  localStorage.setItem(ANONYMOUS_ID_KEY, id);
  return id;
}

interface CookieConsentContextType {
  consent: CookieConsentPreferences;
  acceptAll: () => void;
  declineAll: () => void;
  updateConsent: (categories: Partial<Pick<CookieConsentPreferences, 'functional' | 'analytics' | 'marketing' | 'publicProfile'>>) => void;
  openSettings: () => void;
  closeSettings: () => void;
  isSettingsOpen: boolean;
}

const CookieConsentContext = createContext<CookieConsentContextType | null>(null);

export const useCookieConsent = (): CookieConsentContextType => {
  const ctx = useContext(CookieConsentContext);
  if (!ctx) throw new Error('useCookieConsent must be used within CookieConsentProvider');
  return ctx;
};

export const CookieConsentProvider = ({ children }: { children: ReactNode }) => {
  const [consent, setConsent] = useState<CookieConsentPreferences>(readLocalConsent);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [anonymousId] = useState(getOrCreateAnonymousId);
  const pendingPersistRef = useRef<{ prefs: Omit<CookieConsentPreferences, 'hasResponded'>; source: ConsentSource } | null>(null);

  // Track auth state
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const uid = session?.user?.id ?? null;
      setUserId(uid);

      // On sign-in, reconcile with Supabase
      if (event === 'SIGNED_IN' && uid) {
        consentService.getConsent(uid).then((row) => {
          if (row) {
            const serverConsent: CookieConsentPreferences = {
              essential: row.essential,
              functional: row.functional,
              analytics: row.analytics,
              marketing: row.marketing,
              publicProfile: row.public_profile ?? true,
              hasResponded: true,
            };
            setConsent(serverConsent);
            writeLocalConsent(serverConsent);
          }
        });
      }
    });

    // Check current session on mount
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setUserId(user.id);
    });

    return () => subscription.unsubscribe();
  }, []);

  const persistConsent = useCallback(
    (prefs: Omit<CookieConsentPreferences, 'hasResponded'>, source: ConsentSource) => {
      writeLocalConsent(prefs);

      consentService.upsertConsent({
        userId: userId ?? undefined,
        anonymousId: userId ? undefined : anonymousId,
        essential: prefs.essential,
        functional: prefs.functional,
        analytics: prefs.analytics,
        marketing: prefs.marketing,
        publicProfile: prefs.publicProfile,
        source,
      }).catch((err) => console.warn('[Consent] Supabase sync failed:', err));
    },
    [userId, anonymousId]
  );

  const acceptAll = useCallback(() => {
    const prefs = { essential: true, functional: true, analytics: true, marketing: true, publicProfile: consent.publicProfile };
    persistConsent(prefs, 'banner');
    setConsent({ ...prefs, hasResponded: true });
  }, [persistConsent, consent.publicProfile]);

  const declineAll = useCallback(() => {
    const prefs = { essential: true, functional: false, analytics: false, marketing: false, publicProfile: consent.publicProfile };
    persistConsent(prefs, 'banner');
    setConsent({ ...prefs, hasResponded: true });
  }, [persistConsent, consent.publicProfile]);

  const updateConsent = useCallback(
    (categories: Partial<Pick<CookieConsentPreferences, 'functional' | 'analytics' | 'marketing' | 'publicProfile'>>) => {
      setConsent((prev) => {
        const next = { ...prev, ...categories, hasResponded: true };
        pendingPersistRef.current = { prefs: next, source: 'settings' };
        return next;
      });
    },
    []
  );

  // Persist consent changes outside of the state updater to avoid StrictMode double-fires
  useEffect(() => {
    const pending = pendingPersistRef.current;
    if (!pending) return;
    pendingPersistRef.current = null;
    persistConsent(pending.prefs, pending.source);
  }, [consent, persistConsent]);

  const openSettings = useCallback(() => setIsSettingsOpen(true), []);
  const closeSettings = useCallback(() => setIsSettingsOpen(false), []);

  return (
    <CookieConsentContext.Provider
      value={{ consent, acceptAll, declineAll, updateConsent, openSettings, closeSettings, isSettingsOpen }}
    >
      {children}
    </CookieConsentContext.Provider>
  );
};
