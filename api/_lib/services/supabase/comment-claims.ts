/**
 * Comment Processing Claims — Distributed Dedup Service
 * ─────────────────────────────────────────────────────────────────────────
 * Replaces the per-instance in-memory `Map<commentId, ts>` that previously
 * lived inside Comment Bridge and Comment Moderation. That Map could not
 * dedupe across serverless cold starts, regions, or webhook fan-out, so a
 * single Meta retry could (and did) trigger duplicate replies.
 *
 * Backed by `public.comment_processing_claims` + `public.try_claim_comment()`
 * RPC — a single ON CONFLICT … WHERE expires_at < NOW() statement gives us
 * an atomic compare-and-swap with zero round-trips.
 *
 * Razex Xelite — keep this file thin. Anything fancier (sliding TTL,
 * heartbeats, ownership tokens) belongs in a follow-up if real load demands.
 */

import { getSupabaseClient } from './client.js';

/** Default TTL — long enough to survive Meta's retry window, short enough
 *  that a stuck claim self-heals within minutes. Mirrors the previous
 *  in-memory window so behaviour stays familiar. */
export const DEFAULT_CLAIM_TTL_SECONDS = 600; // 10 minutes

/** Identifies which webhook processor owns a claim. Keep names stable —
 *  existing rows match on these strings. */
export type ClaimProcessor = 'comment_bridge' | 'comment_moderation';

/**
 * Atomically claim a comment for processing.
 *
 * @returns `true`  → caller now owns the slot, proceed.
 *          `false` → another instance (or a retry of this one) already
 *                    holds a live claim. Caller MUST skip processing.
 *
 * Failure mode: on RPC error we return `false` (fail-closed) — duplicates
 * are worse than missed replies, especially because Meta will retry anyway.
 */
export async function tryClaimComment(params: {
  pageId: string;
  commentId: string;
  processor: ClaimProcessor;
  ttlSeconds?: number;
}): Promise<boolean> {
  try {
    const { data, error } = await getSupabaseClient().rpc('try_claim_comment', {
      p_page_id: params.pageId,
      p_comment_id: params.commentId,
      p_processor: params.processor,
      p_ttl_seconds: params.ttlSeconds ?? DEFAULT_CLAIM_TTL_SECONDS,
    });
    if (error) {
      console.error(
        `[CommentClaims] try_claim_comment RPC failed for ${params.processor}/${params.commentId}:`,
        error.message,
      );
      return false; // fail-closed: never double-process
    }
    return Boolean(data);
  } catch (err) {
    console.error('[CommentClaims] try_claim_comment exception:', err);
    return false; // fail-closed
  }
}

/**
 * Release a previously-claimed slot so retries can re-attempt processing.
 * Use this only when the work failed AND the caller wants Meta's next retry
 * to have a fresh shot. If you DO want the claim to suppress retries (e.g.
 * the comment was already actioned), simply do not call this.
 */
export async function releaseCommentClaim(params: {
  pageId: string;
  commentId: string;
  processor: ClaimProcessor;
}): Promise<void> {
  try {
    const { error } = await getSupabaseClient()
      .from('comment_processing_claims')
      .delete()
      .eq('page_id', params.pageId)
      .eq('comment_id', params.commentId)
      .eq('processor', params.processor);
    if (error) {
      console.warn('[CommentClaims] release failed:', error.message);
    }
  } catch (err) {
    console.warn('[CommentClaims] release exception:', err);
  }
}
