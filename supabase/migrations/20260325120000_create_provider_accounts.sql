-- Create provider_accounts table for flexible multi-provider credentials
CREATE TABLE IF NOT EXISTS public.provider_accounts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    provider TEXT NOT NULL,
    label TEXT NOT NULL,
    credentials JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'active',
    priority INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Note: We do NOT insert live credentials in migrations for security reasons.
-- Use dashboard or direct secure inserts (e.g. via seed/script) to populate credentials.
