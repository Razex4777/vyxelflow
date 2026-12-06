/**
 * Director UI · shared tokens
 * ─────────────────────────────────────────────────────────────────────────
 * The Director uses the Vyxel golden-yellow (#c5f04a) identity — same accent
 * as the Knowledge Base and the rest of the dashboard.
 */

export const DIRECTOR = {
  teal: '#c5f04a',
  indigo: '#a3e635',
};

export const PRO_PLANS = new Set(['Pro', 'Pro Annual', 'Business', 'Business Annual']);

export function timeAgo(iso: string | null): string {
  if (!iso) return 'never';
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
