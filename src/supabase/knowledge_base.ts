/**
 * Knowledge Base · data service
 * ─────────────────────────────────────────────────────────────────────────
 * Full CRUD for the AI brain (`knowledge_base` table). RLS-scoped to the page
 * owner — all queries run through the browser Supabase client.
 *
 * The owner can add, edit, delete, toggle active/inactive, and categorize
 * entries. Only `is_active = true` entries get injected into the live AI's
 * system prompt (see api/_lib/gemini/context/knowledge.ts).
 */

import { supabase } from './core/client';
import type { KnowledgeBaseEntry, KnowledgeBaseUpdate, KnowledgeCategory, KnowledgeCategoryInsert, KnowledgeCategoryUpdate } from './types';

export type KbFilter = 'active' | 'inactive' | 'all';

export interface KbStats {
    total: number;
    active: number;
    inactive: number;
    byCategory: Record<string, number>;
    totalHits: number;
}

// Cast to any — the generated Database type lags behind schema migrations.
// RLS still enforces page-ownership server-side.
const kb = () => (supabase as any).from('knowledge_base') as any;
const cat = () => (supabase as any).from('knowledge_categories') as any;

export const knowledgeBaseService = {
    /** Fetch all entries for a page, optionally filtered by active status. */
    async list(pageId: string, filter: KbFilter = 'active'): Promise<KnowledgeBaseEntry[]> {
        let query = kb()
            .select('*')
            .eq('page_id', pageId)
            .order('created_at', { ascending: false })
            .limit(500);

        if (filter === 'active') {
            query = query.eq('is_active', true);
        } else if (filter === 'inactive') {
            query = query.eq('is_active', false);
        }

        const { data, error } = await query;
        if (error) throw error;
        return (data || []) as KnowledgeBaseEntry[];
    },

    /** Create a new manual entry. */
    async create(pageId: string, entry: { question: string; answer: string; category?: string | null; tags?: string[] | null; is_active?: boolean }): Promise<KnowledgeBaseEntry | null> {
        const { data, error } = await kb()
            .insert({
                page_id: pageId,
                question: entry.question,
                answer: entry.answer,
                source: 'manual',
                category: entry.category ?? null,
                tags: entry.tags ?? null,
                is_active: entry.is_active ?? true,
            })
            .select('*')
            .single();
        if (error) throw error;
        return data as KnowledgeBaseEntry;
    },

    /** Update an existing entry. */
    async update(id: string, updates: KnowledgeBaseUpdate): Promise<void> {
        const { error } = await kb()
            .update({ ...updates, updated_at: new Date().toISOString() })
            .eq('id', id);
        if (error) throw error;
    },

    /** Delete an entry permanently. */
    async delete(id: string): Promise<void> {
        const { error } = await kb()
            .delete()
            .eq('id', id);
        if (error) throw error;
    },

    /** Toggle the active state of an entry. */
    async toggleActive(id: string, isActive: boolean): Promise<void> {
        const { error } = await kb()
            .update({ is_active: isActive, updated_at: new Date().toISOString() })
            .eq('id', id);
        if (error) throw error;
    },

    /** Get aggregate stats for the page's knowledge base. */
    async getStats(pageId: string): Promise<KbStats> {
        const { data, error } = await kb()
            .select('is_active, category, hit_count')
            .eq('page_id', pageId);

        if (error || !data) {
            return { total: 0, active: 0, inactive: 0, byCategory: {}, totalHits: 0 };
        }

        const stats: KbStats = {
            total: data.length,
            active: 0,
            inactive: 0,
            byCategory: {},
            totalHits: 0,
        };

        for (const row of data) {
            if (row.is_active) stats.active++;
            else stats.inactive++;
            stats.totalHits += row.hit_count || 0;
            const cat = row.category || 'Uncategorized';
            stats.byCategory[cat] = (stats.byCategory[cat] || 0) + 1;
        }

        return stats;
    },

    /** Fetch all distinct categories for a page (for filter dropdown). */
    async getCategories(pageId: string): Promise<string[]> {
        const { data, error } = await kb()
            .select('category')
            .eq('page_id', pageId)
            .not('category', 'is', null);

        if (error || !data) return [];

        const cats = new Set<string>();
        for (const row of data) {
            if (row.category) cats.add(row.category);
        }
        return [...cats].sort();
    },
};

// ─────────────────────────────────────────────────────────────────────────
// Knowledge Categories — persistent, per-page category management
// ─────────────────────────────────────────────────────────────────────────

function slugify(text: string): string {
    return text
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export const knowledgeCategoryService = {
    /** List all categories for a page, ordered by sort_order. */
    async list(pageId: string): Promise<KnowledgeCategory[]> {
        const { data, error } = await cat()
            .select('*')
            .eq('page_id', pageId)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true });
        if (error) throw error;
        return (data || []) as KnowledgeCategory[];
    },

    /** Create a new category. Auto-generates slug from name. */
    async create(pageId: string, name: string, color?: string): Promise<KnowledgeCategory | null> {
        const slug = slugify(name);
        const { data, error } = await cat()
            .insert({
                page_id: pageId,
                name: name.trim(),
                slug,
                color: color || '#c5f04a',
                sort_order: 0,
            })
            .select('*')
            .single();
        if (error) throw error;
        return data as KnowledgeCategory;
    },

    /** Rename or recolor a category. Cascades rename to knowledge_base entries. */
    async update(id: string, updates: KnowledgeCategoryUpdate): Promise<void> {
        const patch: Record<string, unknown> = { ...updates, updated_at: new Date().toISOString() };
        if (updates.name && !updates.slug) {
            patch.slug = slugify(updates.name);
        }

        // If renaming, fetch the old name + page_id to cascade to entries
        let oldName: string | null = null;
        let pageId: string | null = null;
        if (updates.name) {
            const { data: existing } = await cat().select('name, page_id').eq('id', id).single();
            if (existing) {
                oldName = (existing as any).name;
                pageId = (existing as any).page_id;
            }
        }

        const { error } = await cat().update(patch).eq('id', id);
        if (error) throw error;

        // Cascade: update all knowledge_base entries that had the old category name
        if (oldName && pageId && updates.name) {
            await kb()
                .update({ category: updates.name, updated_at: new Date().toISOString() })
                .eq('page_id', pageId)
                .eq('category', oldName);
        }
    },

    /** Delete a category. Does NOT delete knowledge_base entries — they keep their category text. */
    async delete(id: string): Promise<void> {
        const { error } = await cat().delete().eq('id', id);
        if (error) throw error;
    },

    /** Get just the category names (for autocomplete in the entry form). */
    async names(pageId: string): Promise<string[]> {
        const rows = await this.list(pageId);
        return rows.map(r => r.name);
    },
};

// ─────────────────────────────────────────────────────────────────────────
// Scan Suggestions — persistent scan results that survive page reload
// ─────────────────────────────────────────────────────────────────────────

const scan = () => (supabase as any).from('knowledge_scan_suggestions') as any;

/** The lifecycle states a scan row moves through. */
export type ScanStatus = 'pending' | 'answered' | 'saved' | 'dismissed';

export interface KbSuggestion {
    question: string;
    answer: string;
    category: string;
    tags: string[];
}

export interface ScanSuggestionRow {
    id: string;
    questions: ScanQuestion[] | null;
    answers: Record<string, string> | null;
    suggestions: KbSuggestion[] | null;
    summaries: string[] | null;
    stats: any | null;
    status: ScanStatus;
    createdAt: string | null;
}

export interface ScanQuestion {
    id: string;
    question: string;
    hint: string;
    category: string;
    /** 3–4 short, realistic draft answers the owner can one-tap to fill. */
    suggestedAnswers?: string[];
}

export const scanSuggestionService = {
    /** Get the most recent pending scan (questions step) for a page. */
    async getPending(pageId: string): Promise<ScanSuggestionRow | null> {
        const { data, error } = await scan()
            .select('*')
            .eq('page_id', pageId)
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) { console.error('[scanSuggestionService.getPending] query failed:', error); return null; }
        if (!data) return null;
        return parseScanRow(data);
    },

    /** Get the most recent answered scan (suggestions ready to review). */
    async getAnswered(pageId: string): Promise<ScanSuggestionRow | null> {
        const { data, error } = await scan()
            .select('*')
            .eq('page_id', pageId)
            .eq('status', 'answered')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) { console.error('[scanSuggestionService.getAnswered] query failed:', error); return null; }
        if (!data) return null;
        return parseScanRow(data);
    },

    /**
     * Get the single most recent scan row for a page, whatever its status.
     * The UI uses this to decide the header state truthfully: restore an
     * in-progress (pending/answered) scan, offer "Resume" only when the LATEST
     * row is dismissed, and show nothing once it's saved — so a scan the AI
     * finished via the built-in tool never leaves a stale "Resume" behind.
     */
    async getLatest(pageId: string): Promise<ScanSuggestionRow | null> {
        const { data, error } = await scan()
            .select('*')
            .eq('page_id', pageId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) { console.error('[scanSuggestionService.getLatest] query failed:', error); return null; }
        if (!data) return null;
        return parseScanRow(data);
    },

    /** Get the most recent dismissed scan (for recovery button). */
    async getDismissed(pageId: string): Promise<ScanSuggestionRow | null> {
        const { data, error } = await scan()
            .select('*')
            .eq('page_id', pageId)
            .eq('status', 'dismissed')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) { console.error('[scanSuggestionService.getDismissed] query failed:', error); return null; }
        if (!data) return null;
        return parseScanRow(data);
    },

    /** Check if a scan is rate-limited. Returns seconds remaining (0 = OK). */
    async getCooldownRemaining(pageId: string, cooldownMs = 5 * 60 * 1000): Promise<number> {
        const { data, error } = await scan()
            .select('created_at')
            .eq('page_id', pageId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error || !data) return 0;
        const elapsed = Date.now() - new Date(data.created_at).getTime();
        const remaining = Math.ceil((cooldownMs - elapsed) / 1000);
        return remaining > 0 ? remaining : 0;
    },

    /** Mark current pending/answered scan as saved or dismissed. */
    async markStatus(pageId: string, status: 'saved' | 'dismissed'): Promise<void> {
        await scan()
            .update({ status, updated_at: new Date().toISOString() })
            .eq('page_id', pageId)
            .in('status', ['pending', 'answered']);
    },

    /**
     * Hard-delete every open/dismissed scan row for a page. Used by "Cancel":
     * the owner wants the interview gone for good, so there's nothing left to
     * "Resume" — unlike markStatus('dismissed') which keeps it for recovery.
     */
    async deleteAll(pageId: string): Promise<void> {
        const { error } = await scan()
            .delete()
            .eq('page_id', pageId)
            .in('status', ['pending', 'answered', 'dismissed']);
        if (error) throw error;
    },
};

/**
 * Parse a field that may be stored as a JSON string or already-parsed value.
 * Malformed stored JSON must never crash the scan UI — on parse failure we
 * log and fall back to null so the caller degrades gracefully.
 */
function safeJsonField<T>(value: unknown, field: string): T | null {
    if (typeof value !== 'string') return (value as T) ?? null;
    try {
        return JSON.parse(value) as T;
    } catch (err) {
        console.error(`[scanSuggestionService] Failed to parse "${field}" JSON:`, err);
        return null;
    }
}

function parseScanRow(data: any): ScanSuggestionRow {
    return {
        id: data.id,
        questions: safeJsonField<ScanQuestion[]>(data.questions, 'questions'),
        answers: safeJsonField<Record<string, string>>(data.answers, 'answers'),
        suggestions: safeJsonField<KbSuggestion[]>(data.suggestions, 'suggestions'),
        summaries: safeJsonField<string[]>(data.summaries, 'summaries'),
        stats: safeJsonField<any>(data.stats, 'stats'),
        status: data.status,
        createdAt: data.created_at,
    };
}
