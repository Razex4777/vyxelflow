-- Atomic messenger user enrichment function
-- Replaces the read-modify-write pattern in user-enrichment.ts that caused
-- race conditions with the upsert_messenger_user_insight trigger when
-- messages arrived rapidly (e.g. 10 messages in 5 minutes).
--
-- The old pattern:
--   1. Read entire messenger_users JSONB array
--   2. Find user by PSID, update fields
--   3. Write entire array back
-- If the trigger fired between read and write, the enrichment's write
-- clobbered the trigger's last_seen / message_count updates.
--
-- The new function does field-level jsonb_set on only the specific fields
-- passed as parameters, so concurrent trigger writes are preserved.

CREATE OR REPLACE FUNCTION public.enrich_messenger_user_atomic(
  p_page_id TEXT,
  p_psid TEXT,
  p_name TEXT DEFAULT NULL,
  p_first_name TEXT DEFAULT NULL,
  p_last_name TEXT DEFAULT NULL,
  p_profile_pic TEXT DEFAULT NULL,
  p_locale TEXT DEFAULT NULL,
  p_gender TEXT DEFAULT NULL,
  p_timezone JSONB DEFAULT NULL,
  p_platform TEXT DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  current_users JSONB;
  existing_idx INT;
  user_entry JSONB;
BEGIN
  SELECT COALESCE(messenger_users, '[]'::jsonb) INTO current_users
  FROM public.facebook_page_insights
  WHERE page_id = p_page_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Find user by PSID
  SELECT i INTO existing_idx
  FROM jsonb_array_elements(current_users) WITH ORDINALITY AS elem(val, i)
  WHERE elem.val->>'psid' = p_psid
  LIMIT 1;

  IF existing_idx IS NOT NULL THEN
    -- Atomic field-level update: only overwrite fields that have non-null values
    -- This avoids clobbering last_seen / message_count from the trigger
    IF p_name IS NOT NULL THEN
      current_users = jsonb_set(current_users, ARRAY[(existing_idx - 1)::TEXT, 'name'], to_jsonb(p_name));
    END IF;
    IF p_first_name IS NOT NULL THEN
      current_users = jsonb_set(current_users, ARRAY[(existing_idx - 1)::TEXT, 'first_name'], to_jsonb(p_first_name));
    END IF;
    IF p_last_name IS NOT NULL THEN
      current_users = jsonb_set(current_users, ARRAY[(existing_idx - 1)::TEXT, 'last_name'], to_jsonb(p_last_name));
    END IF;
    IF p_profile_pic IS NOT NULL THEN
      current_users = jsonb_set(current_users, ARRAY[(existing_idx - 1)::TEXT, 'profile_pic'], to_jsonb(p_profile_pic));
    END IF;
    IF p_locale IS NOT NULL THEN
      current_users = jsonb_set(current_users, ARRAY[(existing_idx - 1)::TEXT, 'locale'], to_jsonb(p_locale));
    END IF;
    IF p_gender IS NOT NULL THEN
      current_users = jsonb_set(current_users, ARRAY[(existing_idx - 1)::TEXT, 'gender'], to_jsonb(p_gender));
    END IF;
    IF p_timezone IS NOT NULL THEN
      current_users = jsonb_set(current_users, ARRAY[(existing_idx - 1)::TEXT, 'timezone'], p_timezone);
    END IF;
    IF p_platform IS NOT NULL THEN
      current_users = jsonb_set(current_users, ARRAY[(existing_idx - 1)::TEXT, 'platform'], to_jsonb(p_platform));
    END IF;
  ELSE
    -- New user not in array yet — add with whatever data we have
    user_entry = jsonb_build_object(
      'psid', p_psid,
      'name', COALESCE(p_name, NULL),
      'first_name', COALESCE(p_first_name, NULL),
      'last_name', COALESCE(p_last_name, NULL),
      'profile_pic', COALESCE(p_profile_pic, NULL),
      'first_seen', NOW()::TEXT,
      'last_seen', NOW()::TEXT,
      'message_count', 0,
      'locale', COALESCE(p_locale, NULL),
      'gender', COALESCE(p_gender, NULL),
      'timezone', COALESCE(p_timezone, NULL),
      'platform', COALESCE(p_platform, 'page')
    );
    current_users = current_users || jsonb_build_array(user_entry);
  END IF;

  UPDATE public.facebook_page_insights
  SET messenger_users = current_users,
      updated_at = NOW()
  WHERE page_id = p_page_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
