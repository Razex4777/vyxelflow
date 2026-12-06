-- Anticipatory Soul follow-ups to migration 20260711143000:
--   1. Publish soul_strategy_outcomes so the dashboard's SoulMetrics
--      postgres_changes subscription actually receives insert/update events.
--   2. Replace the Director's full-config write-back with a targeted, optimistic
--      jsonb update so governance can never clobber a concurrent owner edit.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'soul_strategy_outcomes'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.soul_strategy_outcomes;
  END IF;
END;
$$;

ALTER TABLE public.soul_strategy_outcomes REPLICA IDENTITY FULL;

-- Rewrites only nudge_lab.approved_strategies, and only if the protocols row has
-- not changed since the caller loaded its config snapshot. Returns false when the
-- guard fails so the caller can skip the pause rather than overwrite owner edits.
CREATE OR REPLACE FUNCTION public.apply_soul_approved_strategies(
  p_page_id TEXT,
  p_expected_updated_at TIMESTAMPTZ,
  p_approved_strategies JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Sequential branches, not one OR chain: Postgres does not guarantee OR
  -- operand order, so jsonb_array_length() could run against a non-array and
  -- abort with its own 22023 ('cannot get array length of a scalar') instead of
  -- this guard's 22023 and its actionable message. ELSIF only reaches the length
  -- check once the value is a confirmed array. NULL is rejected first because
  -- jsonb_typeof(NULL) is NULL, which would slip past the type comparison.
  IF p_approved_strategies IS NULL THEN
    RAISE EXCEPTION 'approved_strategies must be a non-empty array' USING ERRCODE = '22023';
  ELSIF jsonb_typeof(p_approved_strategies) <> 'array' THEN
    RAISE EXCEPTION 'approved_strategies must be a non-empty array' USING ERRCODE = '22023';
  ELSIF jsonb_array_length(p_approved_strategies) = 0 THEN
    RAISE EXCEPTION 'approved_strategies must be a non-empty array' USING ERRCODE = '22023';
  END IF;

  UPDATE public.protocols
  SET anticipatory_soul = jsonb_set(
        COALESCE(anticipatory_soul, '{}'::jsonb),
        '{nudge_lab,approved_strategies}',
        p_approved_strategies,
        true
      ),
      updated_at = NOW()
  WHERE page_id = p_page_id
    AND updated_at IS NOT DISTINCT FROM p_expected_updated_at;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_soul_approved_strategies(TEXT, TIMESTAMPTZ, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_soul_approved_strategies(TEXT, TIMESTAMPTZ, JSONB)
  TO service_role;
