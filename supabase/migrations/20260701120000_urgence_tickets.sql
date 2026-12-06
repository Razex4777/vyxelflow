-- Urgence Tickets table — structured dashboard tickets for urgence escalations
-- Dual-writes alongside protocols.urgence JSONB (which keeps the runtime mute state).
-- This table powers the Owner Inbox "Urgence" tab in the dashboard.

CREATE TABLE IF NOT EXISTS urgence_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id TEXT NOT NULL REFERENCES facebook_pages(page_id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id),

  -- Customer info
  customer_psid TEXT NOT NULL,
  customer_name TEXT,
  customer_avatar_url TEXT,
  customer_phone TEXT,
  customer_email TEXT,

  -- Ticket content
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  reason TEXT NOT NULL,
  priority TEXT DEFAULT 'high',

  -- Scheduling
  requested_when TEXT DEFAULT 'now',
  scheduled_for TIMESTAMPTZ,

  -- Mute / blacklist control
  is_blacklisted BOOLEAN DEFAULT FALSE,
  mute_duration_minutes INT DEFAULT NULL,

  -- Conversation context
  conversation_excerpt TEXT,
  post_url TEXT,
  source TEXT DEFAULT 'messenger_dm',

  -- Lifecycle
  status TEXT DEFAULT 'active',
  resolved_at TIMESTAMPTZ,
  owner_reply TEXT,

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for dashboard queries
CREATE INDEX IF NOT EXISTS idx_urgence_tickets_page_id ON urgence_tickets(page_id);
CREATE INDEX IF NOT EXISTS idx_urgence_tickets_status ON urgence_tickets(status);
CREATE INDEX IF NOT EXISTS idx_urgence_tickets_page_status ON urgence_tickets(page_id, status);
CREATE INDEX IF NOT EXISTS idx_urgence_tickets_created_at ON urgence_tickets(created_at DESC);

-- RLS: owner can see their pages' tickets
ALTER TABLE urgence_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY urgence_tickets_owner_select ON urgence_tickets
  FOR SELECT USING (
    page_id IN (SELECT page_id FROM facebook_pages WHERE user_id = auth.uid())
  );

CREATE POLICY urgence_tickets_owner_insert ON urgence_tickets
  FOR INSERT WITH CHECK (
    page_id IN (SELECT page_id FROM facebook_pages WHERE user_id = auth.uid())
  );

CREATE POLICY urgence_tickets_owner_update ON urgence_tickets
  FOR UPDATE USING (
    page_id IN (SELECT page_id FROM facebook_pages WHERE user_id = auth.uid())
  );

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_urgence_tickets_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER urgence_tickets_updated_at
  BEFORE UPDATE ON urgence_tickets
  FOR EACH ROW
  EXECUTE FUNCTION update_urgence_tickets_updated_at();
