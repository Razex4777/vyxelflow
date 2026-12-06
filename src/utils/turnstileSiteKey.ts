/**
 * Turnstile site-key resolution — the single source of truth for every signup
 * widget (newsletter block, waitlist block).
 *
 * Hard-won rules, each of which shipped broken once:
 *  - The REAL key is used everywhere, including localhost. Cloudflare's test
 *    keys mint tokens only the test SECRET accepts; the server verifies with the
 *    real secret, so test-key tokens always die server-side with
 *    `invalid-input-response`. The widget's hostname allowlist already includes
 *    localhost, so the real key solves fine in dev.
 *  - The key is baked in as a fallback. Site keys are public by design —
 *    Cloudflare renders them into the page HTML of every Turnstile site — and a
 *    build where the env alias didn't resolve once compiled the key to '',
 *    silently skipping the widget and breaking every production signup.
 *  - A malformed configured value throws at module init instead of mounting a
 *    widget that fails at solve time as a generic "verification failed".
 */
const DISABLED_SENTINELS = new Set(['disabled', 'your_turnstile_site_key_here']);
// `0x` + 22 base62 chars for real keys; 1x/2x/3x prefixes are Cloudflare's test keys.
const SITE_KEY_PATTERN = /^[0123]x[A-Za-z0-9_-]{20,}$/;
const PROD_FALLBACK_SITE_KEY = '0x4AAAAAACFJruquB0h72G0r';

const RAW_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim() || PROD_FALLBACK_SITE_KEY;
const IS_DISABLED_SENTINEL = DISABLED_SENTINELS.has(RAW_SITE_KEY.toLowerCase());
const IS_VALID_SITE_KEY = SITE_KEY_PATTERN.test(RAW_SITE_KEY);

if (!IS_VALID_SITE_KEY && !IS_DISABLED_SENTINEL) {
    throw new Error(
        `VITE_TURNSTILE_SITE_KEY is not a valid Turnstile site key: "${RAW_SITE_KEY}". ` +
        'Expected a key like 0x4AAAAAA…, or "disabled" to turn the widget off.',
    );
}

export const TURNSTILE_SITE_KEY = RAW_SITE_KEY;
export const IS_TURNSTILE_ENABLED = IS_VALID_SITE_KEY;
