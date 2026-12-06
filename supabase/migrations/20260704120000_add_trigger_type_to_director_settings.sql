-- Add trigger_type column to director_settings.
-- Distinguishes whether a review was triggered by the scheduled cron
-- ('scheduled') or by a manual "Run Now" click ('manual').
-- Used by the agent prompt to decide whether to generate a PDF report
-- (scheduled only) or just show results in chat (manual).

ALTER TABLE director_settings
ADD COLUMN IF NOT EXISTS trigger_type TEXT DEFAULT NULL;
