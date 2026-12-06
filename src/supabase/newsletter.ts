const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

export const newsletterService = {
  /**
   * Subscribe an email to the newsletter via secure Edge Function.
   *
   * Security model:
   * - Edge Function verifies Turnstile token server-side against Cloudflare's siteverify
   * - Real client IP extracted from `x-forwarded-for` (set by Supabase infra)
   * - Per-IP rate limiting (5 attempts/hour) enforced server-side via SQL function
   * - SQL function only callable by `service_role` (Edge Function) — not `anon`/`authenticated`
   * - Always returns generic success — no email enumeration possible
   * - Email validated both client-side (Edge Function regex) and DB-level (CHECK constraint)
   */
  subscribe: async (
    email: string,
    turnstileToken: string | null,
    source: 'newsletter' = 'newsletter',
  ): Promise<{ success: true }> => {
    if (!SUPABASE_URL) {
      throw new Error('Supabase URL not configured');
    }

    const response = await fetch(`${SUPABASE_URL}/functions/v1/newsletter-subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.toLowerCase().trim(),
        turnstileToken: turnstileToken || '',
        source,
      }),
    });

    if (!response.ok) {
      // The Edge Function distinguishes its rejections ("Invalid security token" from
      // the parse guard vs "Security verification failed" from Turnstile). Swallowing
      // the body turns every one of them into an indistinguishable 400, so keep it.
      const reason = await response.text().catch(() => '');
      console.error('[Newsletter] Edge Function error:', response.status, reason);
      throw new Error('Something went wrong. Please try again later.');
    }

    return { success: true };
  },
};
