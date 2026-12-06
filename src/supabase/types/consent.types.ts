/** Database row shape for user_consent table */
export interface UserConsentRow {
  id: string;
  user_id: string | null;
  anonymous_id: string | null;
  essential: boolean;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  public_profile: boolean;
  source: 'banner' | 'settings' | 'api';
  created_at: string;
  updated_at: string;
}

/** Client-side consent preferences — the shape stored in localStorage and context */
export interface CookieConsentPreferences {
  essential: boolean;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  publicProfile: boolean;
  hasResponded: boolean;
}

/** Shape stored in localStorage under the 'cookie_consent' key */
export interface CookieConsentStorage {
  essential: boolean;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  publicProfile: boolean;
  respondedAt: string;
}

/** Consent source for audit trail */
export type ConsentSource = UserConsentRow['source'];
