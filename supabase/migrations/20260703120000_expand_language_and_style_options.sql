-- Expand chatbot_settings language & style CHECK constraints.
-- Fixes: 'auto' was offered in the UI but rejected by the old language constraint.
-- Adds: 6 new reply languages + 4 new conversation styles.

ALTER TABLE public.chatbot_settings
  DROP CONSTRAINT IF EXISTS chatbot_settings_preferred_language_check;

ALTER TABLE public.chatbot_settings
  ADD CONSTRAINT chatbot_settings_preferred_language_check
  CHECK (preferred_language = ANY (ARRAY[
    'auto'::text,
    'ar_DZ'::text, 'ar_SA'::text, 'ar_EG'::text,
    'fr_FR'::text, 'en_US'::text,
    'es_ES'::text, 'de_DE'::text, 'it_IT'::text,
    'pt_BR'::text, 'tr_TR'::text
  ]));

ALTER TABLE public.chatbot_settings
  DROP CONSTRAINT IF EXISTS chatbot_settings_conversation_style_check;

ALTER TABLE public.chatbot_settings
  ADD CONSTRAINT chatbot_settings_conversation_style_check
  CHECK (conversation_style = ANY (ARRAY[
    'friendly'::text, 'professional'::text, 'casual'::text,
    'formal'::text, 'concise'::text,
    'playful'::text, 'empathetic'::text, 'persuasive'::text, 'luxury'::text
  ]));
