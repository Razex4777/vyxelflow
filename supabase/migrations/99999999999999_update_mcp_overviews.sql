-- Update Script for Missing MCP Overviews & Setup Steps
-- This script updates the overview and setup_steps for non-built-in tools.

-- 1. Outlook
UPDATE edge_mcp
SET 
  overview = '{
    "tagline": "Connect and interact with your Microsoft Outlook workspace.",
    "features": [
      {"title": "Read Emails", "description": "Fetch and organize emails from your Outlook inbox.", "icon": "Mail"},
      {"title": "Send Emails", "description": "Compose and send emails directly from the agent.", "icon": "Send"},
      {"title": "Manage Calendar", "description": "View and schedule upcoming appointments.", "icon": "Calendar"}
    ],
    "useCases": ["Prioritize inbox", "Automate responses", "Schedule meetings"]
  }'::jsonb,
  setup_steps = '[
    {"title": "Connect Account", "text": "Authenticate with your Microsoft account using OAuth."},
    {"title": "Grant Permissions", "text": "Allow read and write access to your emails and calendar."},
    {"title": "Ready to Use", "text": "The agent can now manage your Outlook automatically."}
  ]'::jsonb,
  updated_at = NOW()
WHERE tool_name ILIKE '%outlook%' AND built_in = false;

-- 2. Gmail
UPDATE edge_mcp
SET 
  overview = '{
    "tagline": "Seamlessly manage your Gmail inbox.",
    "features": [
      {"title": "Draft & Send", "description": "Create drafts and send emails securely.", "icon": "Send"},
      {"title": "Search Emails", "description": "Find specific threads and attachments quickly.", "icon": "Search"},
      {"title": "Organize", "description": "Manage labels and filter incoming messages.", "icon": "Folder"}
    ],
    "useCases": ["Customer support triage", "Cold outreach", "Daily digest summaries"]
  }'::jsonb,
  setup_steps = '[
    {"title": "Connect Google Account", "text": "Complete the Google OAuth authorization flow."},
    {"title": "Approve Scopes", "text": "Allow access to read, compose, and send emails from your account."},
    {"title": "Ready to Use", "text": "The agent is now connected to Gmail."}
  ]'::jsonb,
  updated_at = NOW()
WHERE tool_name ILIKE '%gmail%' AND built_in = false;

-- 3. Slack
UPDATE edge_mcp
SET 
  overview = '{
    "tagline": "Communicate directly with your team on Slack.",
    "features": [
      {"title": "Send Messages", "description": "Post directly to channels or send DMs.", "icon": "MessageSquare"},
      {"title": "Read Channels", "description": "Monitor specific channels for updates.", "icon": "Eye"},
      {"title": "Manage Users", "description": "Look up team members and mention them.", "icon": "Users"}
    ],
    "useCases": ["Automated alerts", "Daily standups", "Support ticket routing"]
  }'::jsonb,
  setup_steps = '[
    {"title": "Add to Workspace", "text": "Click connect and authorize the Slack integration."},
    {"title": "Select Channels", "text": "Choose which channels the agent should be allowed to interact with."},
    {"title": "Ready to Use", "text": "The agent can now communicate via Slack."}
  ]'::jsonb,
  updated_at = NOW()
WHERE tool_name ILIKE '%slack%' AND built_in = false;

-- 4. Generic fallback for any other missing overviews
UPDATE edge_mcp
SET 
  overview = COALESCE(overview, jsonb_build_object(
    'tagline', 'Integrate ' || COALESCE(display_name, tool_name) || ' with your workflow.',
    'features', jsonb_build_array(
      jsonb_build_object('title', 'Execute Actions', 'description', 'Perform operations using the ' || COALESCE(display_name, tool_name) || ' API.', 'icon', 'Zap'),
      jsonb_build_object('title', 'Read Data', 'description', 'Fetch necessary data from the workspace.', 'icon', 'Database'),
      jsonb_build_object('title', 'Automate', 'description', 'Streamline tasks related to this integration.', 'icon', 'Settings')
    ),
    'useCases', jsonb_build_array('Automated operations', 'Data syncing', 'Workflow enhancement')
  )),
  setup_steps = COALESCE(setup_steps, jsonb_build_array(
    jsonb_build_object('title', 'Connect Integration', 'text', 'Provide the necessary API keys or complete the OAuth flow.'),
    jsonb_build_object('title', 'Configure Access', 'text', 'Ensure the correct permissions are granted.'),
    jsonb_build_object('title', 'Ready to Use', 'text', 'The agent can now access ' || COALESCE(display_name, tool_name) || '.')
  )),
  updated_at = NOW()
WHERE (overview IS NULL OR setup_steps IS NULL) AND built_in = false;
