/**
 * Shared formatting helpers for owner-inbox components.
 * Extracted from GapDetail, UrgenceDetail, GapCard, UrgenceCard, QueueListItem
 * to eliminate duplication.
 */

/**
 * Extract the first-letter initial from a name.
 * @param name  The full name (nullable).
 * @param fallback  Character shown when name is null/empty (default '?').
 */
export function initials(name?: string | null, fallback = '?'): string {
    if (!name) return fallback;
    return name.trim().slice(0, 1).toUpperCase();
}

/**
 * Human-readable "time ago" from an ISO timestamp.
 * @param iso   The timestamp to compare against now.
 * @param short  When true, uses compact suffixes (e.g. "3h" instead of "3h ago").
 *               Used by QueueListItem for narrower display.
 */
export function timeAgo(iso: string, short = false): string {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return short ? 'now' : 'just now';
    if (m < 60) return short ? `${m}m` : `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return short ? `${h}h` : `${h}h ago`;
    const d = Math.floor(h / 24);
    return short ? `${d}d` : `${d}d ago`;
}

/**
 * Human-readable duration between two ISO timestamps.
 */
export function durationBetween(a: string, b: string): string {
    const m = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
    if (m < 1) return '<1m';
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
}
