/**
 * Cookie Consent Service
 * Handles all client-side consent operations with Supabase.
 * Anonymous operations use SECURITY DEFINER RPCs to enforce ownership.
 */

import { supabase } from './core/client';
import type { UserConsentRow, ConsentSource } from './types/consent.types';

export const consentService = {
  async getConsent(userId: string): Promise<UserConsentRow | null> {
    const { data, error } = await supabase
      .from('user_consent')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      console.error('[Consent] Fetch error:', error);
      return null;
    }

    return data as UserConsentRow | null;
  },

  async getConsentByAnonymousId(anonymousId: string): Promise<UserConsentRow | null> {
    const { data, error } = await supabase
      .rpc('get_anonymous_consent', { anon_id: anonymousId });

    if (error) {
      console.error('[Consent] Anonymous fetch error:', error);
      return null;
    }

    if (!data || data.length === 0) return null;
    return data[0] as UserConsentRow;
  },

  async upsertConsent(params: {
    userId?: string;
    anonymousId?: string;
    essential: boolean;
    functional: boolean;
    analytics: boolean;
    marketing: boolean;
    publicProfile: boolean;
    source: ConsentSource;
  }): Promise<boolean> {
    if (!params.userId && !params.anonymousId) {
      console.error('[Consent] upsertConsent requires userId or anonymousId');
      return false;
    }

    // Authenticated user — use SECURITY DEFINER RPC (client-side upsert
    // with onConflict is incompatible with partial unique indexes)
    if (params.userId) {
      const { error } = await supabase
        .rpc('upsert_user_consent', {
          uid: params.userId,
          ess: params.essential,
          func: params.functional,
          anal: params.analytics,
          mkt: params.marketing,
          pub_profile: params.publicProfile,
          src: params.source,
        });

      if (error) {
        console.error('[Consent] Upsert error (user):', error);
        return false;
      }
      return true;
    }

    // Anonymous user — use SECURITY DEFINER RPC
    const { error } = await supabase
      .rpc('upsert_anonymous_consent', {
        anon_id: params.anonymousId!,
        ess: params.essential,
        func: params.functional,
        anal: params.analytics,
        mkt: params.marketing,
        pub_profile: params.publicProfile,
        src: params.source,
      });

    if (error) {
      console.error('[Consent] Upsert error (anonymous):', error);
      return false;
    }
    return true;
  },
};
