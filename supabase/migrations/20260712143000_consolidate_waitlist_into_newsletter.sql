-- Consolidate pre-launch signups into the existing private newsletter table.

ALTER TABLE public.newsletter_subscriptions
    ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'newsletter',
    ADD COLUMN IF NOT EXISTS confirmation_email_status TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS confirmation_email_attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS confirmation_email_claimed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS confirmation_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS resend_email_id TEXT,
    ADD COLUMN IF NOT EXISTS last_email_error TEXT,
    ADD COLUMN IF NOT EXISTS launch_notified_at TIMESTAMPTZ;

ALTER TABLE public.newsletter_subscriptions
    DROP CONSTRAINT IF EXISTS newsletter_subscriptions_source_check,
    ADD CONSTRAINT newsletter_subscriptions_source_check
        CHECK (source IN ('newsletter', 'waitlist')),
    DROP CONSTRAINT IF EXISTS newsletter_subscriptions_confirmation_status_check,
    ADD CONSTRAINT newsletter_subscriptions_confirmation_status_check
        CHECK (confirmation_email_status IN ('pending', 'sending', 'sent', 'failed')),
    DROP CONSTRAINT IF EXISTS newsletter_subscriptions_confirmation_attempts_check,
    ADD CONSTRAINT newsletter_subscriptions_confirmation_attempts_check
        CHECK (confirmation_email_attempts >= 0);

CREATE INDEX IF NOT EXISTS newsletter_confirmation_queue_idx
    ON public.newsletter_subscriptions (confirmation_email_claimed_at, created_at)
    WHERE confirmation_email_status IN ('pending', 'sending', 'failed');

DO $$
BEGIN
    IF to_regclass('public.launch_waitlist') IS NOT NULL THEN
        -- Canonicalize the email so these rows dedupe against the same key
        -- insert_newsletter_subscription uses. Two legacy rows can canonicalize to
        -- the same address ('A@x.com' / 'a@x.com '), and a single INSERT cannot hit
        -- the same conflict target twice, so collapse them first — keeping the row
        -- that actually got a confirmation, then the oldest.
        --
        -- Only rows that record a real delivery are carried over as 'sent'. A NULL
        -- confirmation_sent_at means the legacy send was still pending or had
        -- failed, so it keeps that state and stays eligible for a retry rather than
        -- being falsely marked delivered.
        INSERT INTO public.newsletter_subscriptions
            (email, created_at, source, confirmation_email_status, confirmation_sent_at)
        SELECT
            canonical_email,
            created_at,
            'waitlist',
            CASE WHEN confirmation_sent_at IS NOT NULL THEN 'sent' ELSE 'pending' END,
            confirmation_sent_at
        FROM (
            SELECT
                LOWER(TRIM(email)) AS canonical_email,
                created_at,
                confirmation_sent_at,
                ROW_NUMBER() OVER (
                    PARTITION BY LOWER(TRIM(email))
                    ORDER BY
                        (confirmation_sent_at IS NOT NULL) DESC,
                        confirmation_sent_at DESC NULLS LAST,
                        created_at ASC,
                        id ASC
                ) AS dedupe_rank
            FROM public.launch_waitlist
            WHERE status = 'active'
        ) AS deduped
        WHERE dedupe_rank = 1
        ON CONFLICT (email) DO UPDATE SET
            source = 'waitlist',
            -- Never downgrade a real delivery to pending, and keep the newer of the
            -- two timestamps. The existing row's claim/error columns are live worker
            -- state (a NULLed claim would make the 'sending' re-claim window expire
            -- instantly and double-send), so they are left untouched.
            confirmation_sent_at = GREATEST(
                public.newsletter_subscriptions.confirmation_sent_at,
                EXCLUDED.confirmation_sent_at
            ),
            confirmation_email_status = CASE
                WHEN public.newsletter_subscriptions.confirmation_email_status = 'sent'
                     OR EXCLUDED.confirmation_email_status = 'sent' THEN 'sent'
                ELSE public.newsletter_subscriptions.confirmation_email_status
            END;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.insert_newsletter_subscription(
    p_email TEXT,
    p_ip TEXT DEFAULT NULL,
    p_source TEXT DEFAULT 'newsletter'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_email TEXT := LOWER(TRIM(p_email));
    v_source TEXT := LOWER(TRIM(COALESCE(p_source, 'newsletter')));
    v_recent_attempts INTEGER;
    v_subscription_id UUID;
    v_email_status TEXT;
    v_claimed_at TIMESTAMPTZ;
    v_should_send BOOLEAN;
BEGIN
    IF char_length(v_email) > 254
       OR v_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
        RAISE EXCEPTION 'invalid email' USING ERRCODE = '22023';
    END IF;

    IF v_source NOT IN ('newsletter', 'waitlist') THEN
        RAISE EXCEPTION 'invalid source' USING ERRCODE = '22023';
    END IF;

    IF p_ip IS NOT NULL THEN
        -- Serialize the count-then-insert per IP. Without this, concurrent
        -- requests all read a below-limit count and every one of them inserts,
        -- letting a burst sail past the hourly cap. The lock is transaction
        -- scoped, so it is released when this function's transaction ends.
        PERFORM pg_advisory_xact_lock(hashtext('newsletter_rate_limit:' || p_ip));

        DELETE FROM public.newsletter_rate_limits
        WHERE attempted_at < NOW() - INTERVAL '24 hours';

        SELECT COUNT(*) INTO v_recent_attempts
        FROM public.newsletter_rate_limits
        WHERE ip_address = p_ip
          AND attempted_at >= NOW() - INTERVAL '1 hour';

        IF v_recent_attempts >= 5 THEN
            RETURN jsonb_build_object('status', 'rate_limited');
        END IF;

        INSERT INTO public.newsletter_rate_limits (ip_address, attempted_at)
        VALUES (p_ip, NOW());
    END IF;

    INSERT INTO public.newsletter_subscriptions AS subscription (email, source)
    VALUES (v_email, v_source)
    ON CONFLICT (email) DO UPDATE SET
        source = CASE
            WHEN EXCLUDED.source = 'waitlist' THEN 'waitlist'
            ELSE subscription.source
        END
    RETURNING id, confirmation_email_status, confirmation_email_claimed_at
    INTO v_subscription_id, v_email_status, v_claimed_at;

    v_should_send := v_email_status IN ('pending', 'failed')
        OR (v_email_status = 'sending' AND COALESCE(v_claimed_at, '-infinity') < NOW() - INTERVAL '10 minutes');

    IF v_should_send THEN
        UPDATE public.newsletter_subscriptions
        SET confirmation_email_status = 'sending',
            confirmation_email_attempts = confirmation_email_attempts + 1,
            confirmation_email_claimed_at = NOW(),
            last_email_error = NULL
        WHERE id = v_subscription_id;
    END IF;

    RETURN jsonb_build_object(
        'status', 'ok',
        'id', v_subscription_id,
        'should_send', v_should_send
    );
END;
$$;

REVOKE ALL ON FUNCTION public.insert_newsletter_subscription(TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_newsletter_subscription(TEXT, TEXT, TEXT)
    TO service_role;

DROP FUNCTION IF EXISTS public.insert_newsletter_subscription(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.join_launch_waitlist(TEXT, TEXT, TEXT);
DROP TABLE IF EXISTS public.launch_waitlist_rate_limits;
DROP TABLE IF EXISTS public.launch_waitlist;

COMMENT ON TABLE public.newsletter_subscriptions IS
'Private newsletter and launch-waitlist subscribers. Browser roles have no direct access.';
