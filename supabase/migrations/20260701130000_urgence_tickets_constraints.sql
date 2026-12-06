-- Add CHECK constraints to urgence_tickets enum-like columns
-- Also fix vyxel_trigger_handover schema: nullable fields + required array

-- 1. Add CHECK constraints (IF NOT EXISTS pattern via DO block)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'urgence_tickets_priority_check') THEN
        ALTER TABLE urgence_tickets ADD CONSTRAINT urgence_tickets_priority_check
            CHECK (priority IN ('high', 'medium', 'low'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'urgence_tickets_requested_when_check') THEN
        ALTER TABLE urgence_tickets ADD CONSTRAINT urgence_tickets_requested_when_check
            CHECK (requested_when IN ('now', 'scheduled'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'urgence_tickets_status_check') THEN
        ALTER TABLE urgence_tickets ADD CONSTRAINT urgence_tickets_status_check
            CHECK (status IN ('active', 'processing', 'resolved'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'urgence_tickets_source_check') THEN
        ALTER TABLE urgence_tickets ADD CONSTRAINT urgence_tickets_source_check
            CHECK (source IN ('messenger_dm', 'comment', 'manual'));
    END IF;
END $$;

-- 2. Update vyxel_trigger_handover schema: allow null for optional fields + add required
UPDATE edge_mcp
SET config = jsonb_set(
  config,
  '{tools}',
  (
    SELECT jsonb_agg(
      CASE
        WHEN tool->>'name' = 'vyxel_trigger_handover' THEN
          jsonb_set(
            jsonb_set(
              tool,
              '{input_schema,properties}',
              (tool->'input_schema'->'properties') || jsonb_build_object(
                'customer_phone', jsonb_build_object('type', jsonb_build_array('string', 'null'), 'description', 'Phone number if the customer shared one. Null if not shared.'),
                'customer_email', jsonb_build_object('type', jsonb_build_array('string', 'null'), 'description', 'Email if the customer shared one. Null if not shared.'),
                'mute_duration_minutes', jsonb_build_object('type', jsonb_build_array('integer', 'null'), 'description', 'How long to mute the AI for this customer (in minutes). Null = until owner resolves.')
              )
            ),
            '{input_schema,required}',
            (tool->'input_schema'->'required') || jsonb_build_array('title', 'summary')
          )
        ELSE tool
      END
    )
    FROM jsonb_array_elements(config->'tools') AS tool
  )
)
WHERE built_in = true;
