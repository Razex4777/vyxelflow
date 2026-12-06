-- Atomic removal of a single user from facebook_page_insights.messenger_users.
--
-- Why this exists: the "Clear" button in the Live Inbox must permanently remove
-- a contact from the sidebar. The sidebar is built SOLELY from the
-- messenger_users JSONB array, so the user only disappears once removed there.
--
-- The old read-modify-write (SELECT array -> filter in JS -> UPDATE) failed in
-- two ways:
--   1. The browser client runs as the `authenticated` role; RLS on
--      facebook_page_insights silently blocked the UPDATE, so the removal never
--      persisted (chat_logs got deleted but the contact stayed -> "No messages
--      yet" ghost entries).
--   2. It raced the `tr_upsert_messenger_user_insight` trigger.
--
-- This function does the filter in a single UPDATE statement and runs as
-- SECURITY DEFINER, so it bypasses RLS and both the Vercel backend
-- (service_role) and the browser client (authenticated) can call it safely.
-- Returns the number of user entries removed (0 or 1).

CREATE OR REPLACE FUNCTION public.remove_messenger_user_atomic(
  p_page_id TEXT,
  p_psid TEXT
) RETURNS INT AS $$
DECLARE
  before_count INT;
  after_count INT;
BEGIN
  SELECT jsonb_array_length(COALESCE(messenger_users, '[]'::jsonb))
    INTO before_count
  FROM public.facebook_page_insights
  WHERE page_id = p_page_id;

  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  UPDATE public.facebook_page_insights
  SET messenger_users = COALESCE(
        (SELECT jsonb_agg(elem)
         FROM jsonb_array_elements(COALESCE(messenger_users, '[]'::jsonb)) AS elem
         WHERE elem->>'psid' IS DISTINCT FROM p_psid),
        '[]'::jsonb
      ),
      updated_at = NOW()
  WHERE page_id = p_page_id;

  SELECT jsonb_array_length(COALESCE(messenger_users, '[]'::jsonb))
    INTO after_count
  FROM public.facebook_page_insights
  WHERE page_id = p_page_id;

  RETURN GREATEST(before_count - after_count, 0);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.remove_messenger_user_atomic(TEXT, TEXT) TO authenticated, service_role;
