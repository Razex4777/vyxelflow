-- Cookie consent audit trail
-- Supports both authenticated users and anonymous visitors
-- Anonymous access is mediated through SECURITY DEFINER RPCs to enforce ownership
CREATE TABLE IF NOT EXISTS public.user_consent (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    anonymous_id TEXT,

    -- Category booleans
    essential BOOLEAN NOT NULL DEFAULT TRUE,
    functional BOOLEAN NOT NULL DEFAULT FALSE,
    analytics BOOLEAN NOT NULL DEFAULT FALSE,
    marketing BOOLEAN NOT NULL DEFAULT FALSE,
    public_profile BOOLEAN NOT NULL DEFAULT TRUE,

    -- Metadata
    source TEXT NOT NULL DEFAULT 'banner',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- One or the other, not both, not neither
    CONSTRAINT user_or_anonymous CHECK (
        (user_id IS NOT NULL AND anonymous_id IS NULL) OR
        (user_id IS NULL AND anonymous_id IS NOT NULL)
    )
);

-- Enable RLS
ALTER TABLE public.user_consent ENABLE ROW LEVEL SECURITY;

-- Authenticated users can read/write their own consent
CREATE POLICY "Users can read own consent"
    ON public.user_consent FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY "Users can insert own consent"
    ON public.user_consent FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own consent"
    ON public.user_consent FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid());

-- Anonymous visitors can insert their own consent by anonymous_id
-- (READ and UPDATE are handled through SECURITY DEFINER RPCs below)
CREATE POLICY "Anonymous can insert consent"
    ON public.user_consent FOR INSERT
    TO anon
    WITH CHECK (user_id IS NULL AND anonymous_id IS NOT NULL);

-- ── Indexes ──
-- Unique partial index on user_id — required for upsert onConflict: 'user_id'
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_consent_user_id ON public.user_consent (user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_consent_anonymous_id ON public.user_consent (anonymous_id) WHERE anonymous_id IS NOT NULL;

-- ── SECURITY DEFINER RPCs for anonymous consent ──
-- These enforce ownership by accepting the anonymous_id as a parameter
-- and filtering server-side, preventing anon users from accessing each other's rows.

-- Read consent by anonymous_id
CREATE OR REPLACE FUNCTION public.get_anonymous_consent(anon_id TEXT)
RETURNS SETOF public.user_consent
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.user_consent
  WHERE anonymous_id = anon_id
    AND user_id IS NULL;
$$;

-- Upsert consent by user_id
-- Required because client-side .upsert({ onConflict: 'user_id' }) is
-- incompatible with partial unique indexes (Postgres limitation).
CREATE OR REPLACE FUNCTION public.upsert_user_consent(
  uid UUID,
  ess BOOLEAN,
  func BOOLEAN,
  anal BOOLEAN,
  mkt BOOLEAN,
  pub_profile BOOLEAN,
  src TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_consent (user_id, essential, functional, analytics, marketing, public_profile, source)
  VALUES (uid, ess, func, anal, mkt, pub_profile, src)
  ON CONFLICT (user_id) WHERE user_id IS NOT NULL
  DO UPDATE SET
    essential      = EXCLUDED.essential,
    functional     = EXCLUDED.functional,
    analytics      = EXCLUDED.analytics,
    marketing      = EXCLUDED.marketing,
    public_profile = EXCLUDED.public_profile,
    source         = EXCLUDED.source,
    updated_at     = NOW();
END;
$$;

-- Upsert consent by anonymous_id
CREATE OR REPLACE FUNCTION public.upsert_anonymous_consent(
  anon_id TEXT,
  ess BOOLEAN,
  func BOOLEAN,
  anal BOOLEAN,
  mkt BOOLEAN,
  pub_profile BOOLEAN,
  src TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF anon_id IS NULL OR btrim(anon_id) = '' THEN
    RAISE EXCEPTION 'upsert_anonymous_consent: anon_id must be a non-empty string';
  END IF;

  INSERT INTO public.user_consent (anonymous_id, essential, functional, analytics, marketing, public_profile, source)
  VALUES (anon_id, ess, func, anal, mkt, pub_profile, src)
  ON CONFLICT (anonymous_id) WHERE anonymous_id IS NOT NULL
  DO UPDATE SET
    essential      = EXCLUDED.essential,
    functional     = EXCLUDED.functional,
    analytics      = EXCLUDED.analytics,
    marketing      = EXCLUDED.marketing,
    public_profile = EXCLUDED.public_profile,
    source         = EXCLUDED.source,
    updated_at     = NOW();
END;
$$;

-- ── Merge anonymous consent to user on signup ──
CREATE OR REPLACE FUNCTION public.merge_anonymous_consent()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.raw_user_meta_data->>'anonymous_id' IS NOT NULL THEN
        UPDATE public.user_consent
        SET user_id = NEW.id,
            anonymous_id = NULL
        WHERE anonymous_id = NEW.raw_user_meta_data->>'anonymous_id'
          AND user_id IS NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_merge_consent
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.merge_anonymous_consent();
