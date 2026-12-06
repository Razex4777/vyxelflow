-- Realtime for the Owner Inbox queues
-- ─────────────────────────────────────────────────────────────────────────
-- The dashboard hooks (useUrgenceTickets / useOwnerInbox) subscribe to
-- postgres_changes on urgence_tickets and knowledge_gaps, but neither table
-- was ever added to the supabase_realtime publication — so new tickets,
-- resolves, and agent answers only appeared after a page refresh.
--
-- NOTE: this migration originally also set REPLICA IDENTITY FULL so DELETE
-- payloads would carry page_id for the client filters. That was REVERTED in
-- 20260712100000_revert_replica_identity_full.sql — Realtime does not apply
-- RLS to DELETE events, so FULL identity broadcast entire deleted rows
-- (customer PII) cross-tenant. DELETE handling now uses an unfiltered
-- PK-only listener + RLS-scoped refetch in the dashboard hooks instead.

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.urgence_tickets;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.knowledge_gaps;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Verify
SELECT pubname, tablename FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND tablename IN ('urgence_tickets', 'knowledge_gaps');
