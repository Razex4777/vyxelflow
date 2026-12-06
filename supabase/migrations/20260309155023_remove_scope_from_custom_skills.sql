-- Migration: remove_scope_from_custom_skills

-- Drop the scope column from user_custom_skills if it exists
ALTER TABLE public.user_custom_skills
DROP COLUMN IF EXISTS scope;
