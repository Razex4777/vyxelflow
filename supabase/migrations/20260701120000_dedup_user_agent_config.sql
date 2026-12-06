-- ─────────────────────────────────────────────────────────────────────────────
-- Deduplicate user_agent_config rows (same profile_id + same page_id)
--
-- Problem: The table uses a composite key (profile_id, page_id) but the
-- upsertUserActiveSkills() function used onConflict: 'profile_id' (a
-- non-existent unique constraint). This could silently insert duplicate rows
-- for the same profile_id + page_id.
--
-- Note: page_id is text NOT NULL — multiple rows per profile_id with
-- DIFFERENT page_id values are legitimate (per-page configs). Only true
-- duplicates (same profile_id + same page_id) are removed.
--
-- A unique index (user_agent_config_profile_id_page_id_key) already exists
-- on (profile_id, page_id) so Step 3 is a safety net only.
-- ─────────────────────────────────────────────────────────────────────────────

-- Step 1: Merge active_skills/active_mcp from duplicate rows into the winner
-- Uses ORDER BY updated_at DESC NULLS LAST in the subqueries to deterministically
-- pick the most recent non-null value from the loser rows.
WITH ranked AS (
    SELECT
        id,
        profile_id,
        page_id,
        active_skills,
        active_mcp,
        updated_at,
        ROW_NUMBER() OVER (
            PARTITION BY profile_id, page_id
            ORDER BY updated_at DESC NULLS LAST
        ) AS rn
    FROM public.user_agent_config
)
UPDATE public.user_agent_config AS winner
SET
    active_skills = COALESCE(
        winner.active_skills,
        (SELECT los.active_skills FROM ranked los
         WHERE los.profile_id = winner.profile_id
         AND los.page_id = winner.page_id
         AND los.rn > 1 AND los.active_skills IS NOT NULL
         ORDER BY los.updated_at DESC NULLS LAST LIMIT 1)
    ),
    active_mcp = COALESCE(
        winner.active_mcp,
        (SELECT los.active_mcp FROM ranked los
         WHERE los.profile_id = winner.profile_id
         AND los.page_id = winner.page_id
         AND los.rn > 1 AND los.active_mcp IS NOT NULL
         ORDER BY los.updated_at DESC NULLS LAST LIMIT 1)
    )
WHERE id IN (SELECT id FROM ranked WHERE rn = 1)
  AND EXISTS (
    SELECT 1 FROM ranked los
    WHERE los.profile_id = winner.profile_id
    AND los.page_id = winner.page_id
    AND los.rn > 1
  );

-- Step 2: Delete true duplicate rows (same profile_id + same page_id)
DELETE FROM public.user_agent_config
WHERE id IN (
    SELECT id
    FROM (
        SELECT
            id,
            ROW_NUMBER() OVER (
                PARTITION BY profile_id, page_id
                ORDER BY updated_at DESC NULLS LAST
            ) AS rn
        FROM public.user_agent_config
    ) ranked
    WHERE ranked.rn > 1
);

-- Step 3: Safety-net unique index (the existing user_agent_config_profile_id_page_id_key
-- already enforces this, so this is a no-op if that index is present).
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_agent_config_profile_page
ON public.user_agent_config (
    profile_id,
    page_id
);
