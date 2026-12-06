/**
 * Messenger User Profile Enrichment
 * Updates messenger_users JSONB in facebook_page_insights with real Graph API profile data.
 *
 * Uses the `enrich_messenger_user_atomic` Postgres function for race-free field-level
 * updates. The old read-modify-write approach clobbered last_seen / message_count
 * updates from the `upsert_messenger_user_insight` trigger when messages arrived
 * rapidly (e.g. a user sending 10 messages in 5 minutes).
 */

import { getSupabaseClient } from '../../services/supabase/client.js';

interface UserProfileData {
  name?: string;
  first_name?: string;
  last_name?: string;
  profile_pic?: string;
  locale?: string;
  gender?: string;
  timezone?: number;
}

/**
 * Enrich messenger_users JSONB in facebook_page_insights with profile data.
 *
 * When the profile is null (Graph API failure — including the Conversations
 * API fallback), the name is left null so the trigger's data is preserved
 * and the UI shows its own "Unknown User" placeholder. No hardcoded name is
 * ever written to the database. Uses an atomic Postgres function to avoid
 * race conditions with the trigger that also writes to the same JSONB array.
 *
 * Fire-and-forget, non-blocking.
 */
export async function enrichMessengerUserProfile(
  pageId: string,
  psid: string,
  profile: UserProfileData | null,
  platform: string
): Promise<void> {
  const supabase = getSupabaseClient();

  // Build the parameters for the atomic update function.
  // When profile is null (Graph API failure), name stays null — the atomic
  // function skips null fields, so an existing real name is never clobbered.
  const name = profile?.name || profile?.first_name || null;
  const firstName = profile?.first_name || null;
  const lastName = profile?.last_name || null;
  const profilePic = profile?.profile_pic || null;
  const locale = profile?.locale || null;
  const gender = profile?.gender || null;
  const timezone = profile?.timezone ?? null;

  // Use the atomic Postgres function — it does a field-level jsonb_set
  // on only the specific fields we pass, so concurrent trigger writes
  // to last_seen / message_count are preserved.
  const { error } = await supabase.rpc('enrich_messenger_user_atomic', {
    p_page_id: pageId,
    p_psid: psid,
    p_name: name,
    p_first_name: firstName,
    p_last_name: lastName,
    p_profile_pic: profilePic,
    p_locale: locale,
    p_gender: gender,
    p_timezone: timezone,
    p_platform: platform,
  });

  if (error) {
    console.warn('[Enrichment] Atomic update failed, falling back to direct write:', error.message);
    // Fallback: direct read-modify-write (original behavior) if the RPC
    // function isn't available (e.g. during a migration window).
    await fallbackEnrich(pageId, psid, profile, platform);
  }
}

/**
 * Legacy read-modify-write fallback — only used if the RPC function fails.
 */
async function fallbackEnrich(
  pageId: string,
  psid: string,
  profile: UserProfileData | null,
  platform: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('facebook_page_insights')
    .select('messenger_users')
    .eq('page_id', pageId)
    .single();

  if (error || !data) return;

  const users: any[] = (data as any).messenger_users || [];
  const idx = users.findIndex((u: any) => u.psid === psid);
  const name = profile?.name || profile?.first_name || null;

  if (idx >= 0) {
    // Only set name if it's currently null — don't overwrite an existing name
    users[idx].name = users[idx].name || name;
    users[idx].first_name = profile?.first_name || users[idx].first_name || null;
    users[idx].last_name = profile?.last_name || users[idx].last_name || null;
    users[idx].profile_pic = profile?.profile_pic || users[idx].profile_pic || null;
    users[idx].locale = profile?.locale || users[idx].locale || null;
    users[idx].gender = profile?.gender || users[idx].gender || null;
    users[idx].timezone = profile?.timezone ?? users[idx].timezone ?? null;
    users[idx].platform = platform || users[idx].platform;
  } else {
    users.push({
      psid,
      name,
      first_name: profile?.first_name || null,
      last_name: profile?.last_name || null,
      profile_pic: profile?.profile_pic || null,
      first_seen: new Date().toISOString(),
      last_seen: new Date().toISOString(),
      message_count: 0,
      locale: profile?.locale || null,
      gender: profile?.gender || null,
      timezone: profile?.timezone ?? null,
      platform: platform || 'page'
    });
  }

  await supabase
    .from('facebook_page_insights')
    .update({ messenger_users: users, updated_at: new Date().toISOString() })
    .eq('page_id', pageId);
}
