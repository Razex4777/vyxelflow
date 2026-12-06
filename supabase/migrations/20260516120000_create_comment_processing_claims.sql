-- ──────────────────────────────────────────────────────────────────────────
-- Distributed dedup ledger for webhook comment processors
-- (Comment Bridge + Comment Moderation, etc.). Replaces the per-instance
-- in-memory Map that cannot dedupe across serverless cold starts or fan-out.
--
-- Each (page_id, comment_id, processor) triple may be claimed exactly once
-- inside the TTL window. After expiry the row is treated as available again
-- so retries that legitimately need to re-process a stuck comment can.
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.comment_processing_claims (
  page_id     TEXT        NOT NULL,
  comment_id  TEXT        NOT NULL,
  processor   TEXT        NOT NULL,
  claimed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (page_id, comment_id, processor)
);

COMMENT ON TABLE public.comment_processing_claims IS
  'Atomic dedup ledger for webhook comment processors. One row = one claim. Expired rows can be re-claimed.';

CREATE INDEX IF NOT EXISTS comment_processing_claims_expires_at_idx
  ON public.comment_processing_claims (expires_at);

ALTER TABLE public.comment_processing_claims ENABLE ROW LEVEL SECURITY;

-- Service role drives the webhook; no end-user access.
DROP POLICY IF EXISTS "service_role_all" ON public.comment_processing_claims;
CREATE POLICY "service_role_all"
  ON public.comment_processing_claims
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ──────────────────────────────────────────────────────────────────────────
-- try_claim_comment(page_id, comment_id, processor, ttl_seconds)
--
-- Atomic "set if not exists OR refresh expired" primitive. Returns TRUE iff
-- this caller successfully claimed the slot (fresh insert or replaced an
-- expired row). Returns FALSE if a live claim already exists.
--
-- Implementation: ON CONFLICT DO UPDATE … WHERE expires_at < NOW(). Postgres
-- sets FOUND=true only when the INSERT or the conditional UPDATE actually
-- wrote a row, giving us a single-statement compare-and-swap.
-- ──────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.try_claim_comment(
  p_page_id     TEXT,
  p_comment_id  TEXT,
  p_processor   TEXT,
  p_ttl_seconds INT DEFAULT 600
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now     TIMESTAMPTZ := NOW();
  v_expires TIMESTAMPTZ := v_now + (p_ttl_seconds || ' seconds')::INTERVAL;
BEGIN
  INSERT INTO public.comment_processing_claims
    (page_id, comment_id, processor, claimed_at, expires_at)
  VALUES
    (p_page_id, p_comment_id, p_processor, v_now, v_expires)
  ON CONFLICT (page_id, comment_id, processor) DO UPDATE
    SET claimed_at = v_now,
        expires_at = v_expires
    WHERE public.comment_processing_claims.expires_at < v_now;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.try_claim_comment(TEXT, TEXT, TEXT, INT)
  TO service_role, authenticated;

-- Optional: light janitor (kept simple — TTL is short, but stops the table
-- from growing forever on dormant pages).
CREATE OR REPLACE FUNCTION public.purge_expired_comment_claims()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INT;
BEGIN
  DELETE FROM public.comment_processing_claims
   WHERE expires_at < NOW() - INTERVAL '1 hour';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

GRANT EXECUTE ON FUNCTION public.purge_expired_comment_claims()
  TO service_role;
