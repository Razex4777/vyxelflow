-- ============================================================
-- Secure Newsletter Subscriptions
-- Replaces the open INSERT RLS policy with a server-side
-- stored procedure that prevents email enumeration and
-- enforces per-IP rate limiting.
-- ============================================================

-- 1. Drop the insecure open INSERT policy
DROP POLICY IF EXISTS "Anyone can insert newsletter subscriptions" ON public.newsletter_subscriptions;

-- 2. Rate-limiting table: track subscription attempts per IP
CREATE TABLE IF NOT EXISTS public.newsletter_rate_limits (
    ip_address TEXT NOT NULL,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (ip_address, attempted_at)
);

ALTER TABLE public.newsletter_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_newsletter_rate_limits_cleanup
ON public.newsletter_rate_limits (attempted_at);

-- 3. Secure stored procedure — always returns generic result
CREATE OR REPLACE FUNCTION public.insert_newsletter_subscription(
    p_email TEXT,
    p_ip TEXT DEFAULT '0.0.0.0'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_recent_attempts INT;
    v_max_per_hour INT := 5;
BEGIN
    DELETE FROM public.newsletter_rate_limits
    WHERE attempted_at < NOW() - INTERVAL '1 hour';

    SELECT COUNT(*) INTO v_recent_attempts
    FROM public.newsletter_rate_limits
    WHERE ip_address = p_ip
      AND attempted_at > NOW() - INTERVAL '1 hour';

    IF v_recent_attempts >= v_max_per_hour THEN
        RETURN jsonb_build_object('status', 'ok');
    END IF;

    INSERT INTO public.newsletter_rate_limits (ip_address, attempted_at)
    VALUES (p_ip, NOW());

    INSERT INTO public.newsletter_subscriptions (email)
    VALUES (LOWER(TRIM(p_email)))
    ON CONFLICT (email) DO NOTHING;

    RETURN jsonb_build_object('status', 'ok');
END;
$$;

-- 4. Grant execute to anon/authenticated
GRANT EXECUTE ON FUNCTION public.insert_newsletter_subscription(TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION public.insert_newsletter_subscription(TEXT, TEXT) TO authenticated;

-- 5. Revoke direct table access
REVOKE INSERT ON public.newsletter_subscriptions FROM anon;
REVOKE INSERT ON public.newsletter_subscriptions FROM authenticated;

COMMENT ON FUNCTION public.insert_newsletter_subscription IS
'Secure newsletter subscription endpoint. Prevents email enumeration by always returning generic success. Enforces per-IP rate limiting (5/hour). Normalizes email to lowercase+trimmed.';
