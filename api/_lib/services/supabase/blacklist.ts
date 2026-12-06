/**
 * Blacklisted Users Database Operations (Safety System)
 * Supports both permanent blacklist and temporary timeouts
 */

import { getSupabaseClient } from './client.js';
import { deleteUserChatHistory } from './chat-mutations.js';
import { maskPsid } from '../../utils/privacy.js';
import { notify, getPageOwnerId } from '../notifications/dispatcher.js';

export interface BlacklistStatus {
  blocked: boolean;
  temporary: boolean;
  expiresAt: Date | null;
  reason: string | null;
}

/**
 * Check if a user is blacklisted for a specific page
 * Returns detailed status including temporary timeout info
 */
export async function isUserBlacklisted(pageId: string, userPsid: string): Promise<boolean> {
  const status = await getBlacklistStatus(pageId, userPsid);
  return status.blocked;
}

/**
 * Get detailed blacklist status for a user
 */
export async function getBlacklistStatus(pageId: string, userPsid: string): Promise<BlacklistStatus> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('blacklisted_users')
      .select('id, reason, timeout_until')
      .eq('page_id', pageId)
      .eq('user_psid', userPsid)
      .limit(1);

    if (error) {
      console.warn('[DB] getBlacklistStatus check failed:', error.message);
      return { blocked: false, temporary: false, expiresAt: null, reason: null };
    }

    if (!data || data.length === 0) {
      return { blocked: false, temporary: false, expiresAt: null, reason: null };
    }

    const entry = data[0];
    const timeoutUntil = entry.timeout_until ? new Date(entry.timeout_until) : null;

    // Check if timeout has expired
    if (timeoutUntil && timeoutUntil <= new Date()) {
      // Timeout expired - remove from blacklist
      await removeFromBlacklist(pageId, userPsid);
      console.log(`[DB] ⏰ Timeout expired for user ${maskPsid(userPsid)}, removed from blacklist`);
      return { blocked: false, temporary: false, expiresAt: null, reason: null };
    }

    return {
      blocked: true,
      temporary: timeoutUntil !== null,
      expiresAt: timeoutUntil,
      reason: entry.reason
    };
  } catch (err) {
    console.warn('[DB] getBlacklistStatus exception:', err);
    return { blocked: false, temporary: false, expiresAt: null, reason: null };
  }
}

/**
 * Remove a user from the blacklist
 */
export async function removeFromBlacklist(pageId: string, userPsid: string): Promise<boolean> {
  try {
    const { error } = await getSupabaseClient()
      .from('blacklisted_users')
      .delete()
      .eq('page_id', pageId)
      .eq('user_psid', userPsid);

    if (error) {
      console.error('[DB] removeFromBlacklist failed:', error.message);
      return false;
    }

    console.log(`[DB] ✅ Removed user ${maskPsid(userPsid)} from blacklist`);
    return true;
  } catch (err) {
    console.error('[DB] removeFromBlacklist exception:', err);
    return false;
  }
}

/**
 * Temporarily timeout a user (not permanent blacklist)
 * User will be automatically unblocked when timeout expires
 */
export async function temporaryTimeoutUser(
  pageId: string,
  userPsid: string,
  reason: string,
  durationMinutes: number
): Promise<boolean> {
  try {
    const timeoutUntil = new Date(Date.now() + durationMinutes * 60 * 1000);

    const { error } = await getSupabaseClient()
      .from('blacklisted_users')
      .upsert({
        page_id: pageId,
        user_psid: userPsid,
        reason: reason,
        timeout_until: timeoutUntil.toISOString()
      }, {
        onConflict: 'page_id,user_psid'
      });

    if (error) {
      console.error('[DB] temporaryTimeoutUser failed:', error.message);
      return false;
    }

    console.log(`[DB] ⏱️ User ${maskPsid(userPsid)} timed out for ${durationMinutes} minutes until ${timeoutUntil.toISOString()}`);
    return true;
  } catch (err) {
    console.error('[DB] temporaryTimeoutUser exception:', err);
    return false;
  }
}

/**
 * Auto-blacklist a user permanently due to excessive negative sentiment
 * Also deletes all chat history for this user (cleanup spam data)
 */
export async function autoBlacklistUser(
  pageId: string,
  userPsid: string,
  reason: string
): Promise<boolean> {
  try {
    const { error } = await getSupabaseClient()
      .from('blacklisted_users')
      .insert({
        page_id: pageId,
        user_psid: userPsid,
        reason: reason,
        timeout_until: null // NULL = permanent
      });

    if (error) {
      if (error.code === '23505' || error.message?.includes('duplicate')) {
        console.log(`[DB] User ${userPsid} already blacklisted`);
        return true;
      }
      console.error('[DB] autoBlacklistUser failed:', error.message);
      return false;
    }

    console.log(`[DB] 🚫 Auto-blacklisted user ${userPsid} for page ${pageId}`);
    await deleteUserChatHistory(pageId, userPsid);

    // ─── Notification: User Blacklisted ─────────────────────────────
    const ownerId = await getPageOwnerId(pageId);
    if (ownerId) {
      notify({
        type: 'user_blacklisted',
        userId: ownerId,
        pageId,
        severity: 'medium',
        title: 'User Auto-Blacklisted',
        body: `User ${maskPsid(userPsid)} was blacklisted: ${reason}`,
        templateData: { psid: userPsid, reason },
      }).catch(() => {});
    }

    return true;
  } catch (err) {
    console.error('[DB] autoBlacklistUser exception:', err);
    return false;
  }
}
