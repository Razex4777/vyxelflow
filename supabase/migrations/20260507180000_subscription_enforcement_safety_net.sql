-- Subscription Enforcement Safety Net
-- Adds pg_cron backup for expired subscription detection + validation function
-- This ensures users are always downgraded even if the GitHub Actions cron fails

-- ═══════════════════════════════════════════════════════════════
-- 1. Core enforcement function — marks expired subs + downgrades profile
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.enforce_expired_subscriptions()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
    v_starter_plan_id UUID;
    v_expired_count INT := 0;
    v_sub RECORD;
BEGIN
    -- Resolve Starter plan dynamically
    SELECT id INTO v_starter_plan_id
    FROM public.plans
    WHERE price = 0 AND is_active = true
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_starter_plan_id IS NULL THEN
        RAISE WARNING '[enforce_expired] Could not resolve Starter plan';
        RETURN jsonb_build_object('error', 'no_starter_plan');
    END IF;

    -- Process each active subscription that has expired
    -- Only downgrade profile if no OTHER active subscription exists for the user
    FOR v_sub IN
        SELECT s.id, s.user_id, s.plan_id, s.expires_at
        FROM public.subscriptions s
        WHERE s.status = 'active'
          AND s.expires_at <= NOW()
    LOOP
        BEGIN
            -- Only downgrade profile if user has no other valid active subscription
            -- (e.g., user may have upgraded to a higher plan that's still valid)
            IF NOT EXISTS (
                SELECT 1 FROM public.subscriptions s2
                WHERE s2.user_id = v_sub.user_id
                  AND s2.id != v_sub.id
                  AND s2.status = 'active'
                  AND s2.expires_at > NOW()
            ) THEN
                UPDATE public.profiles
                SET plan_id = v_starter_plan_id
                WHERE id = v_sub.user_id
                  AND plan_id != v_starter_plan_id;
            END IF;

            -- Always mark the expired subscription itself
            UPDATE public.subscriptions
            SET status = 'expired'
            WHERE id = v_sub.id
              AND status = 'active';

            v_expired_count := v_expired_count + 1;

            RAISE LOG '[enforce_expired] Expired sub % for user % (was plan %)',
                v_sub.id, v_sub.user_id, v_sub.plan_id;

        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '[enforce_expired] Failed for user %, sub %: %',
                v_sub.user_id, v_sub.id, SQLERRM;
        END;
    END LOOP;

    RETURN jsonb_build_object('expired_count', v_expired_count);
END;
$func$;

-- ═══════════════════════════════════════════════════════════════
-- 2. Validation function — check if a user has an active paid subscription
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.validate_subscription_access(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $func$
DECLARE
    v_plan_id UUID;
    v_plan_name TEXT;
    v_plan_price NUMERIC;
    v_has_active_sub BOOLEAN := FALSE;
    v_sub_expires_at TIMESTAMPTZ;
    v_is_expired BOOLEAN := FALSE;
BEGIN
    -- Check for active subscription with valid expiry
    SELECT s.plan_id, s.expires_at INTO v_plan_id, v_sub_expires_at
    FROM public.subscriptions s
    WHERE s.user_id = p_user_id
      AND s.status = 'active'
      AND s.expires_at > NOW()
    ORDER BY s.expires_at DESC
    LIMIT 1;

    v_has_active_sub := v_plan_id IS NOT NULL;

    -- Get current profile plan
    SELECT p.plan_id INTO v_plan_id
    FROM public.profiles p
    WHERE p.id = p_user_id;

    SELECT name INTO v_plan_name
    FROM public.plans
    WHERE id = v_plan_id;

    -- Detect if the profile plan doesn't match subscription reality
    -- (profile on paid plan but no active subscription = should be downgraded)
    -- Use price-based check instead of name — plan names can change
    SELECT price INTO v_plan_price FROM public.plans WHERE id = v_plan_id;
    IF COALESCE(v_plan_price, 0) > 0 AND NOT v_has_active_sub THEN
        v_is_expired := TRUE;
    END IF;

    RETURN jsonb_build_object(
        'has_active_subscription', v_has_active_sub,
        'current_plan_name', COALESCE(v_plan_name, 'Unknown'),
        'plan_id', v_plan_id,
        'is_expired', v_is_expired
    );
END;
$func$;

-- ═══════════════════════════════════════════════════════════════
-- 3. pg_cron job — hourly backup enforcement (minute 17 to avoid peak :00)
-- ═══════════════════════════════════════════════════════════════

DO $do$
BEGIN
    -- Safely remove existing job if present
    BEGIN
        PERFORM cron.unschedule('enforce-expired-subscriptions');
    EXCEPTION WHEN OTHERS THEN
        NULL;
    END;

    PERFORM cron.schedule(
        'enforce-expired-subscriptions',
        '17 * * * *',
        'SELECT public.enforce_expired_subscriptions();'
    );
END;
$do$;

-- ═══════════════════════════════════════════════════════════════
-- 4. Grant execute permissions
-- ═══════════════════════════════════════════════════════════════

GRANT EXECUTE ON FUNCTION public.enforce_expired_subscriptions() TO service_role;
GRANT EXECUTE ON FUNCTION public.validate_subscription_access(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.validate_subscription_access(UUID) TO authenticated;
