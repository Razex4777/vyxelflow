-- Enable Realtime for dashboard_agent_logs table
ALTER PUBLICATION supabase_realtime ADD TABLE dashboard_agent_logs;

-- Verify it worked
SELECT pubname, tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
