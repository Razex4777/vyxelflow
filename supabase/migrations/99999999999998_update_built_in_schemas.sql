-- Update vyxel_send_message and vyxel_post_to_facebook schemas to support media

UPDATE edge_mcp
SET config = jsonb_set(
  config,
  '{tools}',
  (
    SELECT jsonb_agg(
      CASE 
        WHEN tool->>'name' = 'vyxel_send_message' THEN
          jsonb_set(
            tool,
            '{input_schema,properties}',
            (tool->'input_schema'->'properties') || '{"media_url": {"type": "string", "description": "Optional media URL (image/video) to send alongside the message."}}'::jsonb
          )
        WHEN tool->>'name' = 'vyxel_post_to_facebook' THEN
          jsonb_set(
            tool,
            '{input_schema,properties}',
            (tool->'input_schema'->'properties') || '{"image_url": {"type": "string", "description": "Optional image URL to post as a photo with the message as caption."}, "media_url": {"type": "string", "description": "Alias for image_url."}, "link": {"type": "string", "description": "Optional link URL to attach to the feed post."}}'::jsonb
          )
        ELSE tool
      END
    )
    FROM jsonb_array_elements(config->'tools') AS tool
  )
)
WHERE tool_name IN ('vyxel_messenger', 'vyxel_page_management') AND built_in = true;
