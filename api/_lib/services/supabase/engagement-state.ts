/**
 * Engagement State Database Operations
 * Tracks user engagement for Anticipatory Soul Protocol
 */

import { getSupabaseClient } from './client.js';
import { maskPsid } from '../../utils/privacy.js';

// ─────────────────────────────────────────────────────────────────────────────
// TYPES (Inline - no separate file needed)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Conversation status for engagement tracking
 */
export type ConversationStatus =
  | 'active'        // User is engaged, conversation ongoing
  | 'seen_waiting'  // User saw message, waiting for threshold
  | 'hesitating'    // AI detected hesitation (price/delivery concern)
  | 'abandoned'     // AI detected abandoned intent (asked, disappeared)
  | 'followed_up'   // We sent a follow-up, waiting for response
  | 'finished'      // Conversation ended naturally
  | 'converted'     // User replied after follow-up → Success!
  | 'cold';         // No response after max follow-ups

/**
 * Engagement state row from messenger_engagement_state table
 */
export interface MessengerEngagementState {
  id: string;
  page_id: string;
  sender_id: string;
  last_read_at: string | null;
  last_read_watermark: number | null;
  last_message_at: string | null;
  conversation_status: ConversationStatus;
  status_reason: string | null;
  follow_up_count: number;
  last_follow_up_at: string | null;
  converted_at: string | null;
  finished_at: string | null;
  updated_at: string;
}

const DEFAULT_STATUS: ConversationStatus = 'active';

// ─────────────────────────────────────────────────────────────────────────────
// ENGAGEMENT STATE FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update the engagement state when user reads a message
 * Sets status to 'seen_waiting' if currently 'active' or 'followed_up'
 */
export async function updateEngagementReadStatus(
  pageId: string,
  senderId: string,
  watermark: number
): Promise<void> {
  console.log(`[DB] 👁️ updateEngagementReadStatus called - pageId: ${pageId}, senderId: ${maskPsid(senderId)}, watermark: ${watermark}`);

  try {
    // First, get current status to determine if we should update
    const { data: existing } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .select('conversation_status')
      .eq('page_id', pageId)
      .eq('sender_id', senderId)
      .single();

    // Only transition to 'seen_waiting' if currently 'active' or 'followed_up'
    const currentStatus = (existing?.conversation_status as ConversationStatus) || DEFAULT_STATUS;
    const shouldTransition = currentStatus === 'active' || currentStatus === 'followed_up';
    const newStatus: ConversationStatus = shouldTransition ? 'seen_waiting' : currentStatus;

    const payload: Record<string, any> = {
      page_id: pageId,
      sender_id: senderId,
      last_read_at: new Date().toISOString(),
      last_read_watermark: watermark,
      updated_at: new Date().toISOString()
    };

    // Only update status if transitioning
    if (shouldTransition) {
      payload.conversation_status = newStatus;
      console.log(`[DB] 👁️ Status transition: ${currentStatus} → ${newStatus}`);
    }

    console.log(`[DB] 👁️ Upserting engagement state for sender: ${maskPsid(senderId)}`);

    const { error } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .upsert(payload, { onConflict: 'page_id,sender_id' })
      .select();

    if (error) {
      console.error('[DB] ❌ updateEngagementReadStatus failed:', error.code, error.message, error.details, error.hint);
    } else {
      console.log(`[DB] ✅ updateEngagementReadStatus success for sender: ${maskPsid(senderId)}, status: ${newStatus}`);
    }
  } catch (err) {
    console.error('[DB] ❌ updateEngagementReadStatus exception:', err instanceof Error ? err.stack || err.message : err);
  }
}

/**
 * Reset follow_up_count and update status when user sends a new message
 * If user was in 'followed_up' state, mark as 'converted'!
 */
export async function resetEngagementOnUserMessage(
  pageId: string,
  senderId: string
): Promise<{ wasFollowedUp: boolean; converted: boolean }> {
  try {
    // Get current state
    const { data: existing } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .select('conversation_status, follow_up_count')
      .eq('page_id', pageId)
      .eq('sender_id', senderId)
      .single();

    const currentStatus = existing?.conversation_status as ConversationStatus | undefined;
    const wasFollowedUp = currentStatus === 'followed_up';
    const converted = wasFollowedUp; // If they were followed up and replied, that's a conversion!

    // Determine new status
    let newStatus: ConversationStatus = 'active';
    let convertedAt: string | null = null;

    if (wasFollowedUp) {
      newStatus = 'converted';
      convertedAt = new Date().toISOString();
      console.log(`[DB] 🎉 USER CONVERTED! Sender ${maskPsid(senderId)} replied after follow-up`);
    }

    const { error } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .update({
        follow_up_count: 0,
        conversation_status: newStatus,
        converted_at: convertedAt,
        last_message_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('page_id', pageId)
      .eq('sender_id', senderId);

    if (error && error.code !== 'PGRST116') {
      console.error('[DB] resetEngagementOnUserMessage failed:', error.message);
    }

    return { wasFollowedUp, converted };
  } catch (err) {
    console.error('[DB] resetEngagementOnUserMessage exception:', err);
    return { wasFollowedUp: false, converted: false };
  }
}

/**
 * Legacy function - kept for backwards compatibility
 * @deprecated Use resetEngagementOnUserMessage instead
 */
export async function resetEngagementFollowUpCount(
  pageId: string,
  senderId: string
): Promise<void> {
  await resetEngagementOnUserMessage(pageId, senderId);
}

/**
 * Attribute the next customer reply to the latest Soul outreach.
 *
 * `messageAt` is the inbound message's timestamp (ISO). Only outreach that was
 * SENT at or before that moment can be the thing this reply answers — a Soul
 * message dispatched AFTER the customer already wrote is unrelated, so we bound
 * the lookup on `sent_at <= messageAt` to avoid mis-attributing it.
 */
export async function recordSoulOutcomeOnUserMessage(
  pageId: string,
  senderId: string,
  sentiment: string | null,
  messageAt: string,
): Promise<void> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('soul_strategy_outcomes')
    .select('id')
    .eq('page_id', pageId)
    .eq('user_sender_id', senderId)
    .eq('status', 'sent')
    .lte('sent_at', messageAt)
    .order('sent_at', { ascending: false })
    .limit(1);
  // No pending outreach is the COMMON case — most inbound messages aren't
  // answering a Soul nudge. Only a genuine query failure deserves a log
  // (42P01 = table not provisioned yet, also expected).
  if (error) {
    if (error.code !== '42P01') console.error('[DB] Soul outcome lookup failed:', error.message);
    return;
  }
  if (!data?.[0]) return;
  const negative = sentiment === 'negative';
  const now = new Date().toISOString();
  const { error: updateError } = await client
    .from('soul_strategy_outcomes')
    .update({
      status: negative ? 'negative' : 'replied',
      replied_at: now,
      negative_at: negative ? now : null,
      updated_at: now,
    })
    .eq('id', data[0].id)
    .eq('status', 'sent');
  if (updateError) console.error('[DB] Soul outcome attribution failed:', updateError.message);
}

/**
 * Update conversation status with optional reason
 */
export async function updateConversationStatus(
  pageId: string,
  senderId: string,
  newStatus: ConversationStatus,
  reason?: string
): Promise<boolean> {
  try {
    const updatePayload: Record<string, any> = {
      conversation_status: newStatus,
      status_reason: reason || null,
      updated_at: new Date().toISOString()
    };

    // Special handling for terminal states
    if (newStatus === 'finished') {
      updatePayload.finished_at = new Date().toISOString();
    } else if (newStatus === 'converted') {
      updatePayload.converted_at = new Date().toISOString();
    }

    const { error } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .update(updatePayload)
      .eq('page_id', pageId)
      .eq('sender_id', senderId);

    if (error) {
      console.error(`[DB] updateConversationStatus failed:`, error.message);
      return false;
    }

    console.log(`[DB] ✅ Status updated to ${newStatus} for ${maskPsid(senderId)}`);
    return true;
  } catch (err) {
    console.error('[DB] updateConversationStatus exception:', err);
    return false;
  }
}

/**
 * Mark a conversation as followed up (after sending follow-up message)
 */
export async function markAsFollowedUp(
  pageId: string,
  senderId: string,
  followUpMessage: string
): Promise<boolean> {
  try {
    const { data: existing } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .select('follow_up_count')
      .eq('page_id', pageId)
      .eq('sender_id', senderId)
      .single();

    const currentCount = existing?.follow_up_count || 0;

    const { error } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .update({
        conversation_status: 'followed_up' as ConversationStatus,
        status_reason: followUpMessage.substring(0, 500),
        follow_up_count: currentCount + 1,
        last_follow_up_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('page_id', pageId)
      .eq('sender_id', senderId);

    if (error) {
      console.error('[DB] markAsFollowedUp failed:', error.message);
      return false;
    }

    console.log(`[DB] ✅ Marked as followed_up (#${currentCount + 1}) for ${maskPsid(senderId)}`);

    return true;
  } catch (err) {
    console.error('[DB] markAsFollowedUp exception:', err);
    return false;
  }
}

/**
 * Mark a conversation as finished (conversation ended naturally)
 */
export async function markAsFinished(
  pageId: string,
  senderId: string,
  reason?: string
): Promise<boolean> {
  return updateConversationStatus(pageId, senderId, 'finished', reason);
}

/**
 * Mark a conversation as cold (max follow-ups reached, no response)
 */
export async function markAsCold(
  pageId: string,
  senderId: string
): Promise<boolean> {
  return updateConversationStatus(pageId, senderId, 'cold', 'Max follow-ups reached without response');
}

/**
 * Get engagement state for a user
 */
export async function getEngagementState(
  pageId: string,
  senderId: string
): Promise<MessengerEngagementState | null> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .select('*')
      .eq('page_id', pageId)
      .eq('sender_id', senderId)
      .single();

    if (error) {
      if (error.code !== 'PGRST116') {
        console.error('[DB] getEngagementState failed:', error.message);
      }
      return null;
    }

    return data;
  } catch (err) {
    console.error('[DB] getEngagementState exception:', err);
    return null;
  }
}

/**
 * Get candidates for Anticipatory Soul processing
 * Only returns users with 'seen_waiting' status who passed the threshold
 */
export async function getAnticipatorySoulCandidates(
  pageId: string,
  waitHours: number,
  maxFollowUps: number
): Promise<MessengerEngagementState[]> {
  try {
    // Support fractional hours (e.g., 0.083 = 5 minutes for testing)
    const waitMs = waitHours * 60 * 60 * 1000;
    const thresholdDate = new Date(Date.now() - waitMs);

    const { data, error } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .select('*')
      .eq('page_id', pageId)
      .eq('conversation_status', 'seen_waiting') // SMART: Only query seen_waiting!
      .lt('last_read_at', thresholdDate.toISOString())
      .lt('follow_up_count', maxFollowUps);

    if (error) {
      console.error('[DB] getAnticipatorySoulCandidates failed:', error.message);
      return [];
    }

    return data || [];
  } catch (err) {
    console.error('[DB] getAnticipatorySoulCandidates exception:', err);
    return [];
  }
}

/**
 * Get engagement stats for a page (for dashboard)
 */
export async function getEngagementStats(pageId: string): Promise<Record<ConversationStatus, number>> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('messenger_engagement_state')
      .select('conversation_status')
      .eq('page_id', pageId);

    if (error) {
      console.error('[DB] getEngagementStats failed:', error.message);
      return {} as Record<ConversationStatus, number>;
    }

    // Count by status
    const stats: Record<string, number> = {};
    for (const row of data || []) {
      const status = row.conversation_status || 'active';
      stats[status] = (stats[status] || 0) + 1;
    }

    return stats as Record<ConversationStatus, number>;
  } catch (err) {
    console.error('[DB] getEngagementStats exception:', err);
    return {} as Record<ConversationStatus, number>;
  }
}
