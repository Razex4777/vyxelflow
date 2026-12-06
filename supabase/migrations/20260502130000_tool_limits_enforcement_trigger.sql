-- ══════════════════════════════════════════════════════════════════
-- Tool Limits Enforcement System
-- Auto-disables individual tools (or entire MCPs) when limits exceeded
-- ══════════════════════════════════════════════════════════════════

-- ── 1. RPC: update_provider_tools_cache ──
-- Frontend calls this after SSE discovery to store tool names in edge_mcp.config.tools
-- This enables the server-side function to auto-disable individual tools by name

CREATE OR REPLACE FUNCTION public.update_provider_tools_cache(
    p_provider_name text,
    p_tools jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.edge_mcp
    SET config = jsonb_set(
        COALESCE(config, '{}'::jsonb),
        '{tools}',
        p_tools
    )
    WHERE tool_name = p_provider_name;
END;
$$;

-- ── 2. Core function: auto_disable_excess_tools ──
-- Takes a profile_id and active_mcp JSONB, returns modified JSONB with
-- excess tools auto-disabled (individual tools when names available,
-- entire MCPs as fallback)

CREATE OR REPLACE FUNCTION public.auto_disable_excess_tools(
    p_profile_id uuid,
    p_active_mcp jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_max_tools INT;
    v_current_count INT;
    v_entry RECORD;
    v_existing_disabled jsonb;
    v_tools_to_disable INT;
    v_result jsonb := p_active_mcp;
    v_new_disabled_array text[];
    v_merged_disabled text[];
BEGIN
    IF p_active_mcp IS NULL OR jsonb_array_length(p_active_mcp) = 0 THEN
        RETURN p_active_mcp;
    END IF;

    -- Get plan limit
    SELECT p.max_active_tools INTO v_max_tools
    FROM profiles prof
    JOIN plans p ON p.id = prof.plan_id
    WHERE prof.id = p_profile_id;

    -- null = unlimited
    IF v_max_tools IS NULL THEN RETURN p_active_mcp; END IF;

    -- Calculate current net tool count from the provided active_mcp
    SELECT COALESCE(SUM(
        COALESCE(
            (em.config->>'available_tools_count')::int,
            jsonb_array_length(COALESCE(em.config->'tools', '[]'::jsonb))
        )
        - COALESCE(jsonb_array_length(COALESCE(uac_entry->'disabled_tools', '[]'::jsonb)), 0)
    ), 0)
    INTO v_current_count
    FROM jsonb_array_elements(p_active_mcp) AS uac_entry
    JOIN edge_mcp em ON em.id = (uac_entry->>'mcp_id')::UUID
    WHERE (uac_entry->>'enabled')::boolean = true
      AND em.built_in = false;

    IF v_current_count <= v_max_tools THEN RETURN p_active_mcp; END IF;

    -- Iterate through MCPs in reverse order (newest first) and auto-disable
    FOR v_entry IN
        SELECT arr.uac_entry, arr.idx,
               em.id AS mcp_id,
               COALESCE(
                   (em.config->>'available_tools_count')::int,
                   jsonb_array_length(COALESCE(em.config->'tools', '[]'::jsonb))
               ) AS total_provider_tools,
               COALESCE(jsonb_array_length(COALESCE(arr.uac_entry->'disabled_tools', '[]'::jsonb)), 0) AS current_disabled_count,
               em.config->'tools' AS tools_json,
               COALESCE(
                   (em.config->>'available_tools_count')::int,
                   jsonb_array_length(COALESCE(em.config->'tools', '[]'::jsonb))
               ) - COALESCE(jsonb_array_length(COALESCE(arr.uac_entry->'disabled_tools', '[]'::jsonb)), 0) AS net_tools
        FROM jsonb_array_elements(p_active_mcp) WITH ORDINALITY AS arr(uac_entry, idx)
        JOIN edge_mcp em ON em.id = (arr.uac_entry->>'mcp_id')::UUID
        WHERE (arr.uac_entry->>'enabled')::boolean = true
          AND em.built_in = false
        ORDER BY arr.idx DESC
    LOOP
        EXIT WHEN v_current_count <= v_max_tools;

        v_tools_to_disable := v_current_count - v_max_tools;

        IF v_entry.tools_json IS NOT NULL AND jsonb_array_length(v_entry.tools_json) > 0 THEN
            -- ══ Provider has tool names → auto-disable individual tools ══
            v_existing_disabled := COALESCE(v_entry.uac_entry->'disabled_tools', '[]'::jsonb);

            -- Get enabled tool names, sorted DESC (disable from Z→A for determinism)
            v_new_disabled_array := ARRAY(
                SELECT t->>'name'
                FROM jsonb_array_elements(v_entry.tools_json) AS t
                WHERE t->>'name' NOT IN (
                    SELECT elem::text FROM jsonb_array_elements_text(v_existing_disabled) AS elem
                )
                ORDER BY t->>'name' DESC
                LIMIT LEAST(v_tools_to_disable, v_entry.net_tools)
            );

            IF array_length(v_new_disabled_array, 1) IS NOT NULL AND array_length(v_new_disabled_array, 1) > 0 THEN
                -- Merge with existing disabled tools
                v_merged_disabled := ARRAY(
                    SELECT DISTINCT x FROM (
                        SELECT elem::text AS x FROM jsonb_array_elements_text(v_existing_disabled) AS elem
                        UNION ALL
                        SELECT unnest(v_new_disabled_array) AS x
                    ) sub
                    ORDER BY x
                );

                -- Update the result JSONB
                v_result := (
                    SELECT jsonb_agg(
                        CASE WHEN (elem->>'mcp_id')::UUID = v_entry.mcp_id
                            THEN elem || jsonb_build_object('disabled_tools', to_jsonb(v_merged_disabled))
                            ELSE elem
                        END
                    )
                    FROM jsonb_array_elements(v_result) AS elem
                );

                v_current_count := v_current_count - array_length(v_new_disabled_array, 1);
            END IF;
        ELSE
            -- ══ No tool names → disable entire MCP as fallback ══
            v_result := (
                SELECT jsonb_agg(
                    CASE WHEN (elem->>'mcp_id')::UUID = v_entry.mcp_id
                        THEN elem || '{"enabled": false}'::jsonb
                        ELSE elem
                    END
                )
                FROM jsonb_array_elements(v_result) AS elem
            );

            v_current_count := v_current_count - v_entry.net_tools;
        END IF;
    END LOOP;

    RETURN v_result;
END;
$$;

-- ── 3. Trigger function ──

CREATE OR REPLACE FUNCTION public.enforce_tool_limits_trigger_fn()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Only enforce when active_mcp changes (skip if unchanged)
    IF TG_OP = 'UPDATE' AND NEW.active_mcp IS NOT DISTINCT FROM OLD.active_mcp THEN
        RETURN NEW;
    END IF;

    -- Auto-disable excess tools (modifies NEW.active_mcp in-place)
    NEW.active_mcp := public.auto_disable_excess_tools(NEW.profile_id, NEW.active_mcp);

    RETURN NEW;
END;
$$;

-- ── 4. Drop old trigger if exists and create new ──
DROP TRIGGER IF EXISTS trg_enforce_tool_limits ON public.user_agent_config;

CREATE TRIGGER trg_enforce_tool_limits
    BEFORE INSERT OR UPDATE ON public.user_agent_config
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_tool_limits_trigger_fn();

-- ── 5. Update old enforce_tool_limits for backward compat ──
-- The old function is called from the subscription-expiry-check Edge Function
-- Updated to use the new auto_disable_excess_tools internally

CREATE OR REPLACE FUNCTION public.enforce_tool_limits(target_profile_id uuid)
RETURNS TABLE(disabled_mcp_id uuid, disabled_mcp_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_mcp jsonb;
    v_new_mcp jsonb;
    v_old_entry RECORD;
    v_new_entry RECORD;
    v_idx int;
BEGIN
    SELECT active_mcp INTO v_old_mcp
    FROM user_agent_config
    WHERE profile_id = target_profile_id;

    IF v_old_mcp IS NULL THEN RETURN; END IF;

    -- Apply auto-disable
    v_new_mcp := public.auto_disable_excess_tools(target_profile_id, v_old_mcp);

    -- If no changes, return
    IF v_new_mcp IS NOT DISTINCT FROM v_old_mcp THEN RETURN; END IF;

    -- Save the updated config
    UPDATE user_agent_config
    SET active_mcp = v_new_mcp
    WHERE profile_id = target_profile_id;

    -- Report which MCPs were affected
    v_idx := 0;
    FOR v_old_entry IN
        SELECT uac_entry, (uac_entry->>'mcp_id')::UUID AS mcp_id, uac_entry->>'mcp_name' AS mcp_name
        FROM jsonb_array_elements(v_old_mcp) AS uac_entry
    LOOP
        v_idx := v_idx + 1;
        SELECT uac_entry INTO v_new_entry
        FROM jsonb_array_elements(v_new_mcp) WITH ORDINALITY AS arr(uac_entry, idx)
        WHERE idx = v_idx;

        IF v_old_entry.uac_entry IS DISTINCT FROM v_new_entry.uac_entry THEN
            disabled_mcp_id := v_old_entry.mcp_id;
            disabled_mcp_name := v_old_entry.mcp_name;
            RETURN NEXT;
        END IF;
    END LOOP;
END;
$$;
