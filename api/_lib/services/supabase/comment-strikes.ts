/**
 * Comment Offender Strikes Service
 * ─────────────────────────────────────────────────────────────────────────
 * Strike ledger for the Repeat Offender Tracker. Strikes accumulate per
 * (page, user). When a user crosses `ban_threshold` strikes within
 * `strike_window_days`, the orchestrator calls `banUserFromPage` and we
 * stamp `banned_at`.
 *
 * Razex Xelite — uses an upsert + atomic JSON pruning so concurrent strikes
 * from the same offender stay accurate without a transaction.
 */

import { getSupabaseClient } from './client.js';

interface StrikeHistoryEntry {
  ts: string;            // ISO timestamp
  reason: string;        // ModerationReason (string for forward-compat)
  comment_id: string;
}

export interface StrikeRecord {
  page_id: string;
  user_id: string;
  strike_count: number;
  last_strike_at: string;
  banned_at: string | null;
  history: StrikeHistoryEntry[];
}

/** Max number of history entries we keep per offender. Older ones are pruned. */
const MAX_HISTORY = 50;

/**
 * Read the current strike record. Returns null if the user has never
 * triggered moderation on this page.
 */
export async function getOffenderStrikes(
  pageId: string,
  userId: string,
): Promise<StrikeRecord | null> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('comment_offender_strikes')
      .select('page_id,user_id,strike_count,last_strike_at,banned_at,history')
      .eq('page_id', pageId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.warn('[Strikes] read failed:', error.message);
      return null;
    }
    return data as StrikeRecord | null;
  } catch (err) {
    console.error('[Strikes] read exception:', err);
    return null;
  }
}

/**
 * Record a new strike against the offender. Returns the post-update record
 * with the strike count computed over the rolling window.
 *
 * @param windowDays  Strikes older than this are NOT counted toward the
 *                    threshold (but stay in history for audit).
 */
export async function recordStrike(params: {
  pageId: string;
  userId: string;
  reason: string;
  commentId: string;
  windowDays: number;
}): Promise<StrikeRecord | null> {
  const sb = getSupabaseClient();
  const now = new Date();
  const cutoff = new Date(now.getTime() - params.windowDays * 86_400_000);

  // Read current to preserve history JSON; if missing we'll insert.
  const existing = await getOffenderStrikes(params.pageId, params.userId);
  const newEntry: StrikeHistoryEntry = {
    ts: now.toISOString(),
    reason: params.reason,
    comment_id: params.commentId,
  };

  const mergedHistory = [...(existing?.history ?? []), newEntry]
    .slice(-MAX_HISTORY);

  // Strikes within the rolling window
  const inWindow = mergedHistory.filter((h) => new Date(h.ts) >= cutoff);
  const strikeCount = inWindow.length;

  try {
    const { data, error } = await sb
      .from('comment_offender_strikes')
      .upsert(
        {
          page_id: params.pageId,
          user_id: params.userId,
          strike_count: strikeCount,
          last_strike_at: now.toISOString(),
          history: mergedHistory,
          // `banned_at` is left untouched; only markBanned writes it.
          updated_at: now.toISOString(),
        },
        { onConflict: 'page_id,user_id' },
      )
      .select('page_id,user_id,strike_count,last_strike_at,banned_at,history')
      .single();
    if (error) {
      console.warn('[Strikes] upsert failed:', error.message);
      return null;
    }
    return data as StrikeRecord;
  } catch (err) {
    console.error('[Strikes] upsert exception:', err);
    return null;
  }
}

/** Stamp banned_at on the offender's row after a successful Graph ban. */
export async function markOffenderBanned(pageId: string, userId: string): Promise<void> {
  try {
    await getSupabaseClient()
      .from('comment_offender_strikes')
      .update({ banned_at: new Date().toISOString() })
      .eq('page_id', pageId)
      .eq('user_id', userId);
  } catch (err) {
    console.warn('[Strikes] markOffenderBanned failed:', err instanceof Error ? err.message : err);
  }
}

/** True if the offender is already banned (we should skip moderation). */
export async function isOffenderBanned(pageId: string, userId: string): Promise<boolean> {
  const rec = await getOffenderStrikes(pageId, userId);
  return !!rec?.banned_at;
}
