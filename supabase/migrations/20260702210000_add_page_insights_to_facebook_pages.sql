-- Add page_insights JSONB column for page-level metrics (impressions, engaged_users, etc.)
-- Populated by the edge-sync-fb-pages worker alongside feed_cache.
ALTER TABLE public.facebook_pages
  ADD COLUMN IF NOT EXISTS page_insights JSONB DEFAULT NULL;

COMMENT ON COLUMN public.facebook_pages.page_insights IS 'Cached page-level insights from Graph API (impressions, engaged users, post engagements, fan adds). Populated by edge-sync-fb-pages worker.';
