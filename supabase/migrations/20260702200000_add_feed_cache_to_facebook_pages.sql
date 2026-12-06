-- Add feed_cache JSONB column to store cached feed posts (engaging + latest)
-- and a timestamp to track when the cache was last synced.
ALTER TABLE public.facebook_pages
  ADD COLUMN IF NOT EXISTS feed_cache JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS feed_cache_synced_at TIMESTAMPTZ DEFAULT NULL;

-- Comment for clarity
COMMENT ON COLUMN public.facebook_pages.feed_cache IS 'Cached feed posts from Graph API: { engaging: CachedPost[], latest: CachedPost[] }. Populated by edge-sync-fb-pages worker.';
COMMENT ON COLUMN public.facebook_pages.feed_cache_synced_at IS 'Timestamp of the last feed_cache sync by the edge-sync-fb-pages worker.';
