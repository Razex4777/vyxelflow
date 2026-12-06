-- Revert REPLICA IDENTITY FULL on the Owner Inbox tables (security fix)
-- ─────────────────────────────────────────────────────────────────────────
-- Supabase Realtime does NOT apply RLS to DELETE events, and the client-side
-- `page_id=eq.<id>` filter is client-supplied — not authorization. With
-- REPLICA IDENTITY FULL, a DELETE broadcast the ENTIRE old row (customer
-- names, phones, emails, conversation excerpts) to ANY subscriber on the
-- topic, cross-tenant. Reverting to DEFAULT makes DELETE payloads carry only
-- the primary key (a bare UUID — harmless).
--
-- UI impact: page_id-filtered subscriptions no longer match DELETE events
-- (the payload has no page_id). The dashboard hooks compensate with a second,
-- unfiltered DELETE listener that just triggers a refetch — the refetch runs
-- through PostgREST under the caller's own RLS, so no data leaks. INSERT and
-- UPDATE events are unaffected (RLS-checked, filter still matches).

ALTER TABLE public.urgence_tickets REPLICA IDENTITY DEFAULT;
ALTER TABLE public.knowledge_gaps REPLICA IDENTITY DEFAULT;
