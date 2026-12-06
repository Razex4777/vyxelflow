-- Update vyxel_trigger_handover tool schema to add new params for urgence tickets
-- Same pattern as 99999999999998_update_built_in_schemas.sql

UPDATE edge_mcp
SET config = jsonb_set(
  config,
  '{tools}',
  (
    SELECT jsonb_agg(
      CASE
        WHEN tool->>'name' = 'vyxel_trigger_handover' THEN
          jsonb_set(
            tool,
            '{input_schema,properties}',
            (tool->'input_schema'->'properties') || jsonb_build_object(
              'title', jsonb_build_object('type', 'string', 'description', 'Short 5-8 word title for the situation.'),
              'summary', jsonb_build_object('type', 'string', 'description', '2-3 sentence summary of what happened and what the customer wants.'),
              'customer_phone', jsonb_build_object('type', 'string', 'description', 'Phone number if the customer shared one. Null if not shared.'),
              'customer_email', jsonb_build_object('type', 'string', 'description', 'Email if the customer shared one. Null if not shared.'),
              'requested_when', jsonb_build_object('type', 'string', 'enum', jsonb_build_array('now', 'scheduled'), 'description', 'now = urgent immediate help. scheduled = customer asked for a meeting/consultation.'),
              'conversation_excerpt', jsonb_build_object('type', 'string', 'description', 'Last 2-3 messages from the conversation for context. Keep under 500 chars.'),
              'mute_duration_minutes', jsonb_build_object('type', 'integer', 'description', 'How long to mute the AI for this customer (in minutes). Null = until owner resolves.')
            )
          )
        ELSE tool
      END
    )
    FROM jsonb_array_elements(config->'tools') AS tool
  )
)
WHERE built_in = true;
