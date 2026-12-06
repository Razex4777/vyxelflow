/**
 * VyxelFlow Client — Auth Helpers
 * =================================
 * JWT token and API key resolution for the VyxelFlow gateway.
 * Uses Supabase session for JWT and cached API key lookup.
 */

import { supabase } from '../../../../../supabase';

/** Get the current user's Supabase JWT for authenticating proxy requests. */
export async function getAuthToken(): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('[VyxelFlowClient] Not authenticated — no active session');
  }
  return session.access_token;
}

/** Cache the user's default API key ID to avoid repeated Supabase lookups. */
let cachedKeyId: string | null = null;
let cachedKeyUserId: string | null = null;

/** Fetch the user's first active API key ID for X-Key-Id header. Returns null if none exists. */
export async function getKeyId(): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.id) return null;

  // Return cached key if it belongs to the same user
  if (cachedKeyId && cachedKeyUserId === user.id) {
    return cachedKeyId;
  }

  const { data: keys, error } = await supabase
    .from('api_keys')
    .select('id')
    .eq('user_id', user.id)
    .limit(1) as { data: Array<{ id: string }> | null; error: unknown };

  if (error || !keys || keys.length === 0) {
    return null; // No API key — server will auto-create a Dashboard key
  }

  cachedKeyId = keys[0].id as string;
  cachedKeyUserId = user.id;
  return cachedKeyId;
}

/** Clear cached key ID so next call re-fetches (e.g. after server auto-creates one). */
export function clearKeyCache(): void {
  cachedKeyId = null;
  cachedKeyUserId = null;
}
