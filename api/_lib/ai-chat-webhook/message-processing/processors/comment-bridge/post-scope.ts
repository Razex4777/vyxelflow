/**
 * Comment Bridge — Post Scoping Utilities
 * ─────────────────────────────────────────────────────────────────────────
 * Pure functions that decide whether a given post is in scope for the
 * Bridge protocol, and merge per-post overrides on top of the page-level
 * defaults. No I/O — easy to unit-test and zero-cost to run on every
 * comment.
 *
 * Razex Xelite — keeps the existing comment-bridge.ts processor focused on
 * flow rather than ID-juggling.
 */

import type { CommentBridgeConfig, CommentBridgePostOverride } from '../../../../services/supabase/protocols.js';

/**
 * Normalize a post id to its short form.
 *
 * Facebook's webhooks deliver the prefixed form `{page_id}_{post_short_id}`,
 * but Graph API and the operator's UI may surface either. We always compare
 * on the short form so both sides match without confusion.
 *
 * Examples:
 *   "610191568844707_122132158556819079" → "122132158556819079"
 *   "122132158556819079"                 → "122132158556819079"
 *   ""                                   → ""
 */
export function normalizePostId(rawId: string | undefined | null): string {
  if (!rawId) return '';
  const trimmed = String(rawId).trim();
  if (!trimmed) return '';
  // Take everything after the LAST underscore. Some Graph endpoints use
  // multi-underscore ids (e.g. story posts) — last segment wins.
  const idx = trimmed.lastIndexOf('_');
  return idx === -1 ? trimmed : trimmed.slice(idx + 1);
}

/** Build a Set<shortId> from a mixed list (could already be short or prefixed). */
function asShortIdSet(ids: string[] | undefined | null): Set<string> {
  if (!ids) return new Set();
  const set = new Set<string>();
  for (const id of ids) {
    const short = normalizePostId(id);
    if (short) set.add(short);
  }
  return set;
}

/**
 * Decide whether the Bridge should fire on this post.
 *
 * @param config  page-level CommentBridgeConfig
 * @param postId  the post id from the webhook payload (prefixed or short)
 * @returns       true → run the rest of the bridge pipeline
 */
export function shouldBridgeOnPost(
  config: CommentBridgeConfig,
  postId: string,
): boolean {
  const shortId = normalizePostId(postId);
  if (!shortId) return false; // can't decide without an id; fail closed

  switch (config.scope_mode) {
    case 'whitelist': {
      const allowed = asShortIdSet(config.selected_post_ids);
      return allowed.has(shortId);
    }
    case 'blacklist': {
      const denied = asShortIdSet(config.excluded_post_ids);
      return !denied.has(shortId);
    }
    case 'all_posts':
    default:
      return true;
  }
}

/**
 * Merge per-post overrides on top of page-level defaults. The override only
 * needs to specify the fields it wants to change; everything else falls
 * through to the page-level config.
 *
 * Inheritance contract:
 *   - A field is `undefined` in the override → fall through to page-level.
 *   - A field is **explicitly** set (even to `""` or `[]`) → use the override.
 *     This lets the operator say "this post should NOT have a public reply"
 *     by setting `public_reply: ""`, distinct from "use the page default".
 *
 * @returns a CommentBridgeConfig the rest of the processor can treat as a
 *          page-level config (the override is fully applied).
 */
export function resolveEffectiveConfig(
  pageConfig: CommentBridgeConfig,
  postId: string,
): CommentBridgeConfig {
  const shortId = normalizePostId(postId);
  if (!shortId) return pageConfig;

  const overrides = pageConfig.post_overrides || {};
  const override: CommentBridgePostOverride | undefined =
    overrides[shortId] ?? overrides[postId];
  if (!override) return pageConfig;

  return {
    ...pageConfig,
    keywords: override.keywords !== undefined ? override.keywords : pageConfig.keywords,
    public_reply: override.public_reply !== undefined ? override.public_reply : pageConfig.public_reply,
    private_intro: override.private_intro !== undefined ? override.private_intro : pageConfig.private_intro,
    ai_filtering: override.ai_filtering !== undefined ? override.ai_filtering : pageConfig.ai_filtering,
    public_reply_enabled: override.public_reply_enabled !== undefined ? override.public_reply_enabled : pageConfig.public_reply_enabled,
    public_reply_ai: override.public_reply_ai !== undefined ? override.public_reply_ai : pageConfig.public_reply_ai,
    reply_destination: override.reply_destination !== undefined ? override.reply_destination : pageConfig.reply_destination,
    ai_reply: override.ai_reply !== undefined ? override.ai_reply : pageConfig.ai_reply,
    analyze_post_media: override.analyze_post_media !== undefined ? override.analyze_post_media : pageConfig.analyze_post_media,
  };
}
