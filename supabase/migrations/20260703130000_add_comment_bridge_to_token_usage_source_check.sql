-- Add 'comment_bridge' to the token_usage source check constraint.
-- The Comment Bridge processor logs token usage with source='comment_bridge',
-- but the original constraint only allowed: messenger, dashboard_agent, tts, urgent_protocol.
-- This caused: [TokenLogger] Upsert failed: new row for relation "token_usage"
--   violates check constraint "token_usage_source_check"

ALTER TABLE public.token_usage DROP CONSTRAINT IF EXISTS token_usage_source_check;
ALTER TABLE public.token_usage ADD CONSTRAINT token_usage_source_check
  CHECK (source = ANY (ARRAY[
    'messenger'::text,
    'dashboard_agent'::text,
    'tts'::text,
    'urgent_protocol'::text,
    'comment_bridge'::text
  ]));
