-- Enable Supabase Realtime for the knowledge-base scan lifecycle + categories.
-- The Knowledge Base dashboard subscribes to these so the UI updates live when
-- the AI (via the vyxel_knowledge_base built-in tool) or the owner scans,
-- answers, saves Q&A, or manages categories — no manual refresh needed.
-- (knowledge_base itself was already in the supabase_realtime publication.)
alter publication supabase_realtime add table public.knowledge_scan_suggestions;
alter publication supabase_realtime add table public.knowledge_categories;
