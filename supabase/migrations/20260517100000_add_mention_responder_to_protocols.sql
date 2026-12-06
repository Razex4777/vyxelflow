-- Mention Responder Protocol — schema migration.
-- Adds mention_responder JSONB column to protocols and extends the
-- protocol_logs.protocol_type CHECK constraint so the new processor can
-- write audit rows.
--
-- Razex Xelite — keep this DDL idempotent; the equivalent statement was
-- applied via supabase apply_migration on 2026-05-17.

ALTER TABLE public.protocols
  ADD COLUMN IF NOT EXISTS mention_responder jsonb
  DEFAULT '{
    "enabled": false,
    "mode": "review_first",
    "listen_post_mentions": true,
    "listen_comment_mentions": true,
    "analyze_post_images": true,
    "analyze_post_videos": false,
    "behavior_style": "match_brand",
    "reply_length": "medium",
    "mention_user_back": true,
    "use_emojis": "subtle",
    "include_cta": "subtle_hint",
    "cta_link": "",
    "min_sentiment": "any",
    "skip_keywords": [],
    "escalate_negative_to_urgence": false,
    "max_replies_per_user_per_day": 3,
    "cooldown_per_user_minutes": 30
  }'::jsonb;

COMMENT ON COLUMN public.protocols.mention_responder IS
  'Mention Responder Protocol — fires on Meta `mention` webhook field when someone tags @YourPage in a post or comment. AI reads the original post (text + optional media), follows chatbot_settings.preferred_language for output language, and replies in the page''s brand voice. Settings: mode (auto/review_first/flag_only), listen channels, media analysis toggles, behavior_style, reply_length, emojis level, CTA mode, sentiment gate, skip_keywords, rate limits. NEVER includes a free-form custom personality prompt.';

ALTER TABLE public.protocol_logs
  DROP CONSTRAINT IF EXISTS protocol_logs_protocol_type_check;

ALTER TABLE public.protocol_logs
  ADD CONSTRAINT protocol_logs_protocol_type_check
  CHECK (protocol_type = ANY (ARRAY[
    'anti_spam'::text,
    'urgence'::text,
    'engagement'::text,
    'anticipatory_soul'::text,
    'comment_bridge'::text,
    'comment_moderation'::text,
    'mention_responder'::text
  ]));
