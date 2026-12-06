-- Enforce plan limits when profile plan_id changes
-- When a user is downgraded, this auto-disables excess tools, skills, protocols, and custom skills

-- 1. Function that enforces tool, skill, custom skill, and protocol limits when plan changes
CREATE OR REPLACE FUNCTION public.enforce_plan_limits_on_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
    v_max_tools INT;
    v_max_platform_skills INT;
    v_max_custom_skills INT;
    v_current_skills jsonb;
    v_new_skills jsonb;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.plan_id IS NOT DISTINCT FROM OLD.plan_id THEN
        RETURN NEW;
    END IF;

    SELECT p.max_active_tools,
           COALESCE((p.agent_skills_limits->>'max_active_platform_skills')::int, 2),
           COALESCE((p.agent_skills_limits->>'max_custom_skills')::int, 0)
    INTO v_max_tools, v_max_platform_skills, v_max_custom_skills
    FROM public.plans p WHERE p.id = NEW.plan_id;

    IF v_max_tools = -1 THEN v_max_tools := NULL; END IF;
    IF v_max_platform_skills = -1 THEN v_max_platform_skills := NULL; END IF;
    IF v_max_custom_skills = -1 THEN v_max_custom_skills := NULL; END IF;

    -- Enforce tool limits via existing auto_disable_excess_tools
    IF v_max_tools IS NOT NULL THEN
        BEGIN
            UPDATE public.user_agent_config uac
            SET active_mcp = public.auto_disable_excess_tools(uac.profile_id, uac.active_mcp)
            WHERE uac.profile_id = NEW.id AND uac.active_mcp IS NOT NULL;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '[plan_change] Tool enforcement failed for user %: %', NEW.id, SQLERRM;
        END;
    END IF;

    -- Enforce platform skill limits
    IF v_max_platform_skills IS NOT NULL THEN
        BEGIN
            SELECT uac.active_skills INTO v_current_skills
            FROM public.user_agent_config uac WHERE uac.profile_id = NEW.id;

            IF v_current_skills IS NOT NULL AND jsonb_array_length(v_current_skills) > v_max_platform_skills THEN
                v_new_skills := jsonb_build_array();
                FOR i IN 0..(v_max_platform_skills - 1) LOOP
                    v_new_skills := v_new_skills || jsonb_build_array(v_current_skills->i);
                END LOOP;
                UPDATE public.user_agent_config SET active_skills = v_new_skills WHERE profile_id = NEW.id;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '[plan_change] Skill enforcement failed for user %: %', NEW.id, SQLERRM;
        END;
    END IF;

    -- Enforce custom skill limits (archive excess, keep newest)
    IF v_max_custom_skills IS NOT NULL THEN
        BEGIN
            WITH ranked AS (
                SELECT id, ROW_NUMBER() OVER (ORDER BY created_at DESC) AS rn
                FROM public.user_custom_skills
                WHERE user_id = NEW.id AND status = 'active'
            )
            UPDATE public.user_custom_skills SET status = 'error'
            WHERE id IN (SELECT id FROM ranked WHERE rn > v_max_custom_skills);
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '[plan_change] Custom skill enforcement failed for user %: %', NEW.id, SQLERRM;
        END;
    END IF;

    -- Enforce protocol limits
    BEGIN
        PERFORM public.enforce_protocol_limits_on_plan_change(NEW.id, NEW.plan_id);
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING '[plan_change] Protocol enforcement failed for user %: %', NEW.id, SQLERRM;
    END;

    RETURN NEW;
END;
$func$;

-- 2. Protocol enforcement helper
CREATE OR REPLACE FUNCTION public.enforce_protocol_limits_on_plan_change(
    p_user_id UUID, p_plan_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
    v_max_protocols INT;
    v_protocol_priority text[] := ARRAY['urgence', 'anti_spam', 'comment_bridge', 'engagement', 'anticipatory_soul'];
    v_row RECORD;
    v_enabled_keys text[];
    v_to_disable text[];
BEGIN
    SELECT max_active_protocols INTO v_max_protocols FROM public.plans WHERE id = p_plan_id;
    IF v_max_protocols IS NULL THEN RETURN; END IF;

    FOR v_row IN
        SELECT id, urgence, anti_spam, engagement, anticipatory_soul, comment_bridge
        FROM public.protocols WHERE user_id = p_user_id
    LOOP
        v_enabled_keys := ARRAY(
            SELECT key FROM unnest(v_protocol_priority) AS key
            WHERE (to_jsonb(v_row) ->> key)::jsonb->>'enabled' = 'true'
        );
        IF array_length(v_enabled_keys, 1) IS NULL OR array_length(v_enabled_keys, 1) <= v_max_protocols THEN
            CONTINUE;
        END IF;
        v_to_disable := v_enabled_keys[v_max_protocols + 1:array_upper(v_enabled_keys, 1)];
        FOR i IN 1..array_length(v_to_disable, 1) LOOP
            EXECUTE format('UPDATE public.protocols SET %I = $1 WHERE id = $2', v_to_disable[i])
            USING (to_jsonb(v_row) ->> v_to_disable[i])::jsonb || '{"enabled": false}'::jsonb, v_row.id;
        END LOOP;
    END LOOP;
END;
$func$;

-- 3. Trigger on profiles.plan_id changes
DROP TRIGGER IF EXISTS trg_enforce_plan_limits ON public.profiles;
CREATE TRIGGER trg_enforce_plan_limits
    AFTER UPDATE OF plan_id ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_plan_limits_on_change();
