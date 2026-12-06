CREATE TABLE IF NOT EXISTS public.newsletter_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.newsletter_subscriptions ENABLE ROW LEVEL SECURITY;

-- Allow anyone to insert (anon or authenticated)
CREATE POLICY "Anyone can insert newsletter subscriptions" 
ON public.newsletter_subscriptions FOR INSERT 
TO public
WITH CHECK (true);

-- Only service role (or admins) can view newsletter subscriptions
CREATE POLICY "Only service_role can view newsletter subscriptions" 
ON public.newsletter_subscriptions FOR SELECT 
TO service_role
USING (true);
