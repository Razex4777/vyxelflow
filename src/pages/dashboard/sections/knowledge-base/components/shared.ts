/**
 * Knowledge Base · shared constants + types
 * ─────────────────────────────────────────────────────────────────────────
 * Small pieces used across the KB section's split component files.
 */

/** On-brand accent used throughout the Knowledge Base section. */
export const ACCENT = '#c5f04a';

/** A knowledge suggestion the owner can review, edit, and save to the brain. */
export interface KbSuggestion {
    question: string;
    answer: string;
    category: string;
    tags: string[];
    _selected?: boolean;
}

/** Stats returned by the scan pipeline (posts/conversations/facts/batches). */
export interface ScanStats {
    posts: number;
    conversations: number;
    facts: number;
    batches: number;
}

/**
 * Normalize a category name for duplicate detection — case-insensitive and
 * whitespace-trimmed, so "Hours", "hours", and " Hours " all collapse to one.
 */
export function normalizeCategoryName(name: string): string {
    return name.trim().toLowerCase();
}
