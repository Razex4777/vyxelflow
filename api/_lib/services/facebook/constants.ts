/**
 * Facebook Graph API — Shared constants
 * ─────────────────────────────────────────────────────────────────────────
 * One source of truth for the Graph base URLs and the multi-language
 * fallback strings that get sent when the AI fails. Internal to the
 * facebook/ folder; nothing outside should import from here directly —
 * use the barrel `facebook/index.ts` instead.
 */

export const FB_API_VERSION = process.env.FB_API_VERSION || 'v25.0';
export const FB_BASE_URL = `https://graph.facebook.com/${FB_API_VERSION}`;
export const IG_BASE_URL = `https://graph.instagram.com/${FB_API_VERSION}`;

export const FALLBACK_MESSAGES = {
    error: "Désolé, une erreur s'est produite. Réessaie plus tard 🙏",
    notUnderstood: "Désolé, je n'ai pas pu comprendre. Peux-tu reformuler? 🙏",
};

/**
 * Resolve the Graph host for the given platform — keeps every other module
 * from repeating the `=== 'instagram'` ternary.
 */
export function baseUrlFor(platform?: 'facebook' | 'instagram'): string {
    return platform === 'instagram' ? IG_BASE_URL : FB_BASE_URL;
}
