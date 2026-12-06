-- ============================================================
-- Harden Newsletter Security
-- Revokes direct access to the subscription SQL function from
-- all public-facing roles. Only the Edge Function (via
-- service_role) can call it now.
-- ============================================================

-- 1. Revoke EXECUTE from anon, authenticated, AND PUBLIC
--    (PUBLIC is the implicit grant that anon/authenticated inherit from)
REVOKE EXECUTE ON FUNCTION public.insert_newsletter_subscription(TEXT, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.insert_newsletter_subscription(TEXT, TEXT) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.insert_newsletter_subscription(TEXT, TEXT) FROM PUBLIC;

-- 2. Ensure only service_role can call it (used by the Edge Function)
GRANT EXECUTE ON FUNCTION public.insert_newsletter_subscription(TEXT, TEXT) TO service_role;

-- 3. Add email format validation as defense-in-depth
ALTER TABLE public.newsletter_subscriptions
    ADD CONSTRAINT valid_email_format
    CHECK (email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');

-- 4. Explicit deny-all RLS policy on rate limits table
CREATE POLICY "Deny all direct access"
    ON public.newsletter_rate_limits
    FOR ALL
    USING (false)
    WITH CHECK (false);

COMMENT ON FUNCTION public.insert_newsletter_subscription IS
'HARDENED: Server-side only. Execute restricted to service_role (Edge Function). Prevents email enumeration, enforces IP rate limiting (5/hour), validates email format.';
