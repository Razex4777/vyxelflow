-- ──────────────────────────────────────────────────────────────────────────────
-- Migration: 20260421130000_protocols_voice_default.sql
-- Purpose  : Set a proper JSONB default for protocols.voice column and document
--            the Gemini 3.1 TTS field mapping in a column comment.
-- ──────────────────────────────────────────────────────────────────────────────

-- 1. Backfill any existing rows that have a NULL voice column
UPDATE public.protocols
SET voice = '{
  "enabled": false,
  "tts_mode": "text_only",
  "tts_probability": 50,
  "tts_voice": null,
  "audio_tags_enabled": false,
  "audio_profile_name": null,
  "audio_profile_scene": null,
  "director_notes": null,
  "voice_style_prompt": null,
  "voice_profiles": {}
}'::jsonb
WHERE voice IS NULL;

-- 2. Set a column default so future INSERT statements get a valid VoiceConfig
ALTER TABLE public.protocols
  ALTER COLUMN voice SET DEFAULT '{
    "enabled": false,
    "tts_mode": "text_only",
    "tts_probability": 50,
    "tts_voice": null,
    "audio_tags_enabled": false,
    "audio_profile_name": null,
    "audio_profile_scene": null,
    "director_notes": null,
    "voice_style_prompt": null,
    "voice_profiles": {}
  }'::jsonb;

-- 3. Document the column — Gemini 3.1 TTS field mapping
COMMENT ON COLUMN public.protocols.voice IS
  'VoiceConfig JSONB. Gemini 3.1 TTS prompt field mapping:
   audio_profile_name  → # AUDIO PROFILE
   audio_profile_scene → ## THE SCENE
   director_notes      → ### DIRECTOR''S NOTES  (style, pacing, accent only)
   voice_style_prompt  → ### SAMPLE CONTEXT     (character persona / background)
   voice_profiles      → per-voice overrides keyed by TTSVoiceName';
