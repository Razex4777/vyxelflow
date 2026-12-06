-- ═══════════════════════════════════════════════════════════
-- agent_conversation_todos — Persistent task/plan tracking
-- for the dashboard AI agent across conversation turns.
-- One active todo list per user+page combo (UPSERT-friendly).
-- Auto-cleans rows stale for > 7 days via pg_cron.
-- ═══════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.agent_conversation_todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page_id TEXT,
  title TEXT,
  todos JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One active todo list per user+page scope
  UNIQUE(profile_id, page_id)
);

-- Index for fast lookup by user+page
CREATE INDEX IF NOT EXISTS idx_agent_todos_profile_page
  ON public.agent_conversation_todos(profile_id, page_id);

-- Index for TTL cleanup (rows not updated in 7 days)
CREATE INDEX IF NOT EXISTS idx_agent_todos_updated_at
  ON public.agent_conversation_todos(updated_at);

-- ═══════════════════════════════════════════════════════════
-- RLS Policies — users can only manage their own todo lists
-- ═══════════════════════════════════════════════════════════

ALTER TABLE public.agent_conversation_todos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own todos"
  ON public.agent_conversation_todos
  FOR SELECT USING (auth.uid() = profile_id);

CREATE POLICY "Users can insert own todos"
  ON public.agent_conversation_todos
  FOR INSERT WITH CHECK (auth.uid() = profile_id);

CREATE POLICY "Users can update own todos"
  ON public.agent_conversation_todos
  FOR UPDATE USING (auth.uid() = profile_id);

CREATE POLICY "Users can delete own todos"
  ON public.agent_conversation_todos
  FOR DELETE USING (auth.uid() = profile_id);

-- ═══════════════════════════════════════════════════════════
-- Auto-cleanup: Delete stale todo lists (not updated in 7 days)
-- Uses pg_cron extension (already enabled on Supabase)
-- ═══════════════════════════════════════════════════════════

SELECT cron.schedule(
  'cleanup-stale-agent-todos',
  '0 3 * * *',
  $$DELETE FROM public.agent_conversation_todos WHERE updated_at < now() - interval '7 days'$$
);
