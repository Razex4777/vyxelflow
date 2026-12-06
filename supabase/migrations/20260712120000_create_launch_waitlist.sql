-- Launch waitlist: private subscriber storage, abuse throttling, and an
-- atomic service-role-only join/confirmation claim boundary.

CREATE TABLE public.launch_waitlist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'unsubscribed')),
    source TEXT NOT NULL DEFAULT 'landing'
        CHECK (char_length(source) BETWEEN 1 AND 64),
    consent_version TEXT NOT NULL DEFAULT 'prelaunch-v1'
        CHECK (char_length(consent_version) BETWEEN 1 AND 64),
    consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmation_email_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (confirmation_email_status IN ('pending', 'sending', 'sent', 'failed')),
    confirmation_email_attempts INTEGER NOT NULL DEFAULT 0
        CHECK (confirmation_email_attempts >= 0),
    confirmation_email_claimed_at TIMESTAMPTZ,
    confirmation_sent_at TIMESTAMPTZ,
    resend_email_id TEXT CHECK (resend_email_id IS NULL OR char_length(resend_email_id) <= 128),
    last_email_error TEXT CHECK (last_email_error IS NULL OR char_length(last_email_error) <= 500),
    launch_notified_at TIMESTAMPTZ,
    unsubscribed_at TIMESTAMPTZ,
    CONSTRAINT launch_waitlist_email_format CHECK (
        char_length(email) <= 254
        AND email = LOWER(TRIM(email))
        AND email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    )
);

CREATE TABLE public.launch_waitlist_rate_limits (
    ip_hash TEXT PRIMARY KEY
        CHECK (ip_hash ~ '^[a-f0-9]{64}$'),
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    attempt_count INTEGER NOT NULL DEFAULT 1
        CHECK (attempt_count > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX launch_waitlist_confirmation_queue_idx
    ON public.launch_waitlist (confirmation_email_claimed_at, created_at)
    WHERE confirmation_email_status IN ('pending', 'sending', 'failed');

CREATE INDEX launch_waitlist_launch_queue_idx
    ON public.launch_waitlist (created_at)
    WHERE status = 'active' AND launch_notified_at IS NULL;

CREATE INDEX launch_waitlist_rate_limits_cleanup_idx
    ON public.launch_waitlist_rate_limits (updated_at);

ALTER TABLE public.launch_waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.launch_waitlist_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Deny direct waitlist access"
    ON public.launch_waitlist
    FOR ALL
    TO PUBLIC
    USING (FALSE)
    WITH CHECK (FALSE);

CREATE POLICY "Deny direct waitlist rate-limit access"
    ON public.launch_waitlist_rate_limits
    FOR ALL
    TO PUBLIC
    USING (FALSE)
    WITH CHECK (FALSE);

REVOKE ALL ON TABLE public.launch_waitlist FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.launch_waitlist_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.launch_waitlist TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.launch_waitlist_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.join_launch_waitlist(
    p_email TEXT,
    p_ip_hash TEXT,
    p_source TEXT DEFAULT 'landing'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_email TEXT := LOWER(TRIM(p_email));
    v_source TEXT := COALESCE(NULLIF(TRIM(p_source), ''), 'landing');
    v_attempt_count INTEGER;
    v_waitlist_id UUID;
    v_email_status TEXT;
    v_email_claimed_at TIMESTAMPTZ;
    v_should_send BOOLEAN := FALSE;
BEGIN
    IF v_email IS NULL
       OR char_length(v_email) > 254
       OR v_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
        RAISE EXCEPTION 'invalid email' USING ERRCODE = '22023';
    END IF;

    IF p_ip_hash IS NULL OR p_ip_hash !~ '^[a-f0-9]{64}$' THEN
        RAISE EXCEPTION 'invalid IP hash' USING ERRCODE = '22023';
    END IF;

    IF char_length(v_source) > 64 OR v_source !~ '^[A-Za-z0-9._:-]+$' THEN
        RAISE EXCEPTION 'invalid source' USING ERRCODE = '22023';
    END IF;

    DELETE FROM public.launch_waitlist_rate_limits
    WHERE updated_at < NOW() - INTERVAL '24 hours';

    INSERT INTO public.launch_waitlist_rate_limits AS rate_limit (
        ip_hash,
        window_started_at,
        attempt_count,
        updated_at
    )
    VALUES (p_ip_hash, NOW(), 1, NOW())
    ON CONFLICT (ip_hash) DO UPDATE SET
        attempt_count = CASE
            WHEN rate_limit.window_started_at <= NOW() - INTERVAL '1 hour' THEN 1
            ELSE rate_limit.attempt_count + 1
        END,
        window_started_at = CASE
            WHEN rate_limit.window_started_at <= NOW() - INTERVAL '1 hour' THEN NOW()
            ELSE rate_limit.window_started_at
        END,
        updated_at = NOW()
    RETURNING attempt_count INTO v_attempt_count;

    IF v_attempt_count > 5 THEN
        RETURN jsonb_build_object('status', 'rate_limited');
    END IF;

    INSERT INTO public.launch_waitlist AS waitlist (
        email,
        source,
        consent_version
    )
    VALUES (v_email, v_source, 'prelaunch-v1')
    ON CONFLICT (email) DO UPDATE SET
        status = 'active',
        source = EXCLUDED.source,
        consent_version = EXCLUDED.consent_version,
        consented_at = CASE
            WHEN waitlist.status = 'unsubscribed' THEN NOW()
            ELSE waitlist.consented_at
        END,
        unsubscribed_at = NULL,
        updated_at = NOW()
    RETURNING id, confirmation_email_status, confirmation_email_claimed_at
    INTO v_waitlist_id, v_email_status, v_email_claimed_at;

    v_should_send := v_email_status IN ('pending', 'failed')
        OR (
            v_email_status = 'sending'
            AND (
                v_email_claimed_at IS NULL
                OR v_email_claimed_at < NOW() - INTERVAL '10 minutes'
            )
        );

    IF v_should_send THEN
        UPDATE public.launch_waitlist
        SET confirmation_email_status = 'sending',
            confirmation_email_attempts = confirmation_email_attempts + 1,
            confirmation_email_claimed_at = NOW(),
            last_email_error = NULL,
            updated_at = NOW()
        WHERE id = v_waitlist_id;
    END IF;

    RETURN jsonb_build_object(
        'status', 'ok',
        'id', v_waitlist_id,
        'should_send', v_should_send
    );
END;
$$;

REVOKE ALL ON FUNCTION public.join_launch_waitlist(TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_launch_waitlist(TEXT, TEXT, TEXT)
    TO service_role;

COMMENT ON TABLE public.launch_waitlist IS
'Private Vyxel Flow launch waitlist. Browser access is denied; the waitlist Edge Function is the only write boundary.';

COMMENT ON FUNCTION public.join_launch_waitlist IS
'Service-role-only, anti-enumeration waitlist join. Atomically rate-limits a hashed IP, upserts consent, and claims confirmation delivery.';
