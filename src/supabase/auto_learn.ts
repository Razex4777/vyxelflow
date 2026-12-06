/**
 * Auto Learn · data service (Pro+)
 * ─────────────────────────────────────────────────────────────────────────
 * Settings + run history for the self-improving brain loop, plus the
 * "Run now" call to the edge-mcp worker (authed with the owner's own
 * Supabase JWT — the worker re-verifies ownership and the Pro plan gate
 * server-side, so none of this is trust-the-client).
 */

import { supabase } from './core/client';

const EDGE_MCP_URL = (import.meta.env.VITE_EDGE_MCP_URL || 'https://vyxel-edge-mcp.confirmily-mcp.workers.dev').replace(/\/+$/, '');

export type AutoLearnMode = 'review' | 'autopilot';

/** Native source toggles — absent key means enabled (server default). */
export interface AutoLearnToggles {
    conversations: boolean;
    owner_answers: boolean;
    urgence_resolutions: boolean;
    posts: boolean;
    comment_bridge: boolean;
    page_info: boolean;
    sentiment: boolean;
    media_images: boolean;
    media_videos: boolean;
}

export const DEFAULT_AUTO_LEARN_TOGGLES: AutoLearnToggles = {
    conversations: true,
    owner_answers: true,
    urgence_resolutions: true,
    posts: true,
    comment_bridge: true,
    page_info: true,
    sentiment: true,
    media_images: true,
    media_videos: true,
};

/** Safety policies refining the global Review First / Autopilot mode. */
export interface AutoLearnPolicies {
    always_review_customer: boolean;
    never_autopublish_prices: boolean;
    review_website_changes: boolean;
    max_age_days: number | null;
}

export const DEFAULT_AUTO_LEARN_POLICIES: AutoLearnPolicies = {
    always_review_customer: true,
    never_autopublish_prices: true,
    review_website_changes: true,
    max_age_days: null,
};

export interface AutoLearnSettings {
    page_id: string;
    enabled: boolean;
    mode: AutoLearnMode;
    last_run_at: string | null;
    sources: Partial<AutoLearnToggles> | null;
    policies: Partial<AutoLearnPolicies> | null;
}

// ── Configured sources (website / file / connected tool) ────────────────
export type LearningSourceKind = 'website' | 'file' | 'connected';
export type LearningSourceTrust = 'official' | 'standard';
export type LearningSourceStatus = 'pending' | 'processing' | 'ok' | 'no_changes' | 'error' | 'unavailable';

export interface LearningSource {
    id: string;
    page_id: string;
    kind: LearningSourceKind;
    name: string;
    trust: LearningSourceTrust;
    enabled: boolean;
    config: Record<string, unknown>;
    status: LearningSourceStatus;
    last_error: string | null;
    content_hash: string | null;
    last_checked_at: string | null;
    last_ingested_at: string | null;
    facts_count: number;
    created_at: string;
    updated_at: string;
}

// ── Learning Receipts (structured provenance per learned card) ──────────
export type ReceiptTrust = 'owner' | 'official' | 'customer' | 'ai' | 'external';

export interface ReceiptCorroboration {
    source_type: string;
    source_name: string | null;
    source_ref: string | null;
    source_url: string | null;
    trust: ReceiptTrust;
    excerpt: string;
}

export interface LearningReceipt {
    id: string;
    page_id: string;
    entry_id: string | null;
    run_id: string | null;
    source_id: string | null;
    kind: 'learned' | 'contradiction';
    source_type: string;
    source_name: string | null;
    source_ref: string | null;
    source_url: string | null;
    evidence_excerpt: string;
    trust: ReceiptTrust;
    confidence: 'high' | 'low';
    corroborations: ReceiptCorroboration[] | null;
    conflicts: { reason: string }[] | null;
    media: Record<string, unknown> | null;
    model: string | null;
    source_created_at: string | null;
    observed_at: string;
    source_available: boolean;
    verification_state: 'unverified' | 'verified' | 'stale';
    last_verified_at: string | null;
    created_at: string;
}

/** One step of the investigation: what it thought, and what it went and checked. */
export interface ReasoningStep {
    turn: number;
    thought: string;
    /** Tool it called this turn — null when it only reasoned. */
    tool: string | null;
    args: Record<string, unknown> | null;
    ok: boolean | null;
    /** Evidence label minted from the tool result, when it produced one. */
    evidence_id: string | null;
    ms: number | null;
    /** What the tool actually returned — the page text, the search hits. */
    observation: string | null;
    /** True on the turn that produced the final extraction. */
    concluded: boolean;
}

/** One piece of material the model reasoned over, with its real content. */
export interface TraceEvidence {
    id: string;
    source_type: string;
    source_name: string;
    source_url: string | null;
    trust: 'owner' | 'official' | 'customer' | 'ai' | 'external';
    created_at: string | null;
    chars: number;
    text: string;
}

export interface ReasoningTrace {
    note: string | null;
    evidence?: TraceEvidence[];
    steps: ReasoningStep[];
}

/** A card the model proposed, and what actually happened to it. */
export interface TraceDecision {
    question: string;
    answer: string;
    category?: string | null;
    tags?: string[] | null;
    outcome: 'live' | 'review' | 'duplicate';
    reason: string;
    confidence?: 'high' | 'low';
    trust?: string;
    source_type?: string;
    evidence_ids: string[];
}

/**
 * Everything the run recorded. `reasoning` is the sequential-thinking trace;
 * the rest are harvest/outcome counters written by the worker.
 */
export interface AutoLearnStats extends Record<string, unknown> {
    reasoning?: ReasoningTrace;
    decisions?: TraceDecision[];
    questions?: { question: string; context: string }[];
    investigations?: number;
    reasoningTurns?: number;
    candidates?: number;
    droppedUncited?: number;
    skippedDuplicates?: number;
    clarificationsAsked?: number;
    note?: string;
}

export interface AutoLearnRun {
    id: string;
    page_id: string;
    status: 'running' | 'completed' | 'failed';
    trigger: 'cron' | 'manual' | 'agent';
    stats: AutoLearnStats | null;
    entries_added: number;
    entries_review: number;
    entries_flagged: number;
    error: string | null;
    started_at: string;
    finished_at: string | null;
}

// Cast to any — the generated Database type lags behind schema migrations.
// RLS still enforces page-ownership server-side.
const settingsTable = () => (supabase as any).from('auto_learn_settings') as any;
const runsTable = () => (supabase as any).from('auto_learn_runs') as any;

export const autoLearnService = {
    /** Read the page's settings (defaults when no row exists yet). */
    async getSettings(pageId: string): Promise<AutoLearnSettings> {
        const { data, error } = await settingsTable()
            .select('page_id, enabled, mode, last_run_at, sources, policies')
            .eq('page_id', pageId)
            .maybeSingle();
        if (error) throw error;
        return (data as AutoLearnSettings) || { page_id: pageId, enabled: false, mode: 'review', last_run_at: null, sources: null, policies: null };
    },

    /** Enable/disable, switch mode, or update toggles/policies (single upsert). */
    async configure(pageId: string, patch: {
        enabled?: boolean;
        mode?: AutoLearnMode;
        sources?: Partial<AutoLearnToggles>;
        policies?: Partial<AutoLearnPolicies>;
    }): Promise<void> {
        const { error } = await settingsTable()
            .upsert({ page_id: pageId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'page_id' });
        if (error) throw error;
    },

    /** Recent run history, newest first. */
    async getRuns(pageId: string, limit = 8): Promise<AutoLearnRun[]> {
        const { data, error } = await runsTable()
            .select('*')
            .eq('page_id', pageId)
            .order('started_at', { ascending: false })
            .limit(limit);
        if (error) throw error;
        return (data || []) as AutoLearnRun[];
    },

    /**
     * Kick a learning pass on the worker right now. Returns fast (202) —
     * progress streams back through the realtime `auto_learn_runs` channel.
     */
    async runNow(pageId: string): Promise<{ started: boolean; error?: string }> {
        const { data: { session } } = await supabase!.auth.getSession();
        const token = session?.access_token;
        if (!token) return { started: false, error: 'Not signed in' };
        try {
            const res = await fetch(`${EDGE_MCP_URL}/auto-learn/run`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ page_id: pageId }),
            });
            if (res.status === 202) return { started: true };
            const body = await res.json().catch(() => ({}));
            return { started: false, error: (body as any).error || `Worker returned ${res.status}` };
        } catch {
            return { started: false, error: 'Network error — could not reach the learning engine' };
        }
    },

    /** Approve a review-lane card: it goes live in the brain immediately. */
    async approveEntry(entryId: string): Promise<void> {
        const { error } = await (supabase as any)
            .from('knowledge_base')
            .update({ needs_review: false, is_active: true, updated_at: new Date().toISOString() })
            .eq('id', entryId);
        if (error) throw error;
    },
};

// ─────────────────────────────────────────────────────────────────────────
// Configured learning sources — website / file / connected tool.
// RLS enforces page ownership; the worker's learning pass does the actual
// fetching/analysis and keeps status/last_error/facts_count truthful.
// ─────────────────────────────────────────────────────────────────────────

const sourcesTable = () => (supabase as any).from('auto_learn_sources') as any;

/** Compute a SHA-256 hex digest of a file client-side (dedup key). */
async function sha256HexOfFile(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** MIME types the learning pipeline can actually process. */
export const LEARNING_FILE_MIME_TYPES = new Set([
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
    'text/plain', 'text/markdown', 'text/csv',
]);
export const LEARNING_FILE_MAX_BYTES = 10 * 1024 * 1024;

export const learningSourcesService = {
    /** All configured sources for a page, newest last (stable list order). */
    async list(pageId: string): Promise<LearningSource[]> {
        const { data, error } = await sourcesTable()
            .select('*')
            .eq('page_id', pageId)
            .order('created_at', { ascending: true });
        if (error) throw error;
        return (data || []) as LearningSource[];
    },

    /** Add a website source. Validates scheme client-side; the worker re-validates (SSRF). */
    async addWebsite(pageId: string, url: string, trust: LearningSourceTrust): Promise<LearningSource> {
        const parsed = new URL(url.trim()); // throws on malformed input
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('Only http(s) URLs are supported');
        }
        const { data, error } = await sourcesTable()
            .insert({
                page_id: pageId,
                kind: 'website',
                name: parsed.hostname + (parsed.pathname !== '/' ? parsed.pathname : ''),
                trust,
                config: { url: parsed.toString() },
            })
            .select('*')
            .single();
        if (error) throw error;
        return data as LearningSource;
    },

    /**
     * Upload a document to the private learning-sources bucket and register
     * it as a source. Validates type/size before uploading; the worker
     * re-validates the real file signature before analysis.
     */
    async addFile(pageId: string, userId: string, file: File): Promise<LearningSource> {
        if (!LEARNING_FILE_MIME_TYPES.has(file.type)) {
            throw new Error(`Unsupported file type: ${file.type || 'unknown'}. Use PDF, PNG, JPEG, WebP, plain text, Markdown, or CSV.`);
        }
        if (file.size === 0) throw new Error('The file is empty');
        if (file.size > LEARNING_FILE_MAX_BYTES) throw new Error('Files must be 10 MB or smaller');

        const sha256 = await sha256HexOfFile(file);
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `${userId}/${pageId}/${Date.now()}_${safeName}`;

        const { error: uploadError } = await supabase!.storage
            .from('learning-sources')
            .upload(storagePath, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;

        const { data, error } = await sourcesTable()
            .insert({
                page_id: pageId,
                kind: 'file',
                name: file.name,
                trust: 'official',
                config: {
                    storage_path: storagePath,
                    mime_type: file.type,
                    size: file.size,
                    sha256,
                    original_name: file.name,
                },
            })
            .select('*')
            .single();
        if (error) throw error;
        return data as LearningSource;
    },

    /** Enable/disable or re-grade the trust of a source. */
    async update(sourceId: string, patch: { enabled?: boolean; trust?: LearningSourceTrust; name?: string }): Promise<void> {
        const { error } = await sourcesTable()
            .update({ ...patch, updated_at: new Date().toISOString() })
            .eq('id', sourceId);
        if (error) throw error;
    },

    /**
     * Remove a source. Knowledge learned from it stays in the brain, and its
     * Learning Receipts are preserved — the DB marks them "source unavailable".
     */
    async remove(source: LearningSource): Promise<void> {
        const { error } = await sourcesTable().delete().eq('id', source.id);
        if (error) throw error;
        // Best-effort cleanup of the uploaded object (owner folder, RLS-scoped).
        if (source.kind === 'file') {
            const path = String(source.config?.storage_path || '');
            if (path) {
                const { error: storageError } = await supabase!.storage.from('learning-sources').remove([path]);
                if (storageError) console.warn('[learningSources] storage cleanup failed:', storageError.message);
            }
        }
    },
};

// ─────────────────────────────────────────────────────────────────────────
// Learning Receipts — "Why did Auto Learn believe this?"
// ─────────────────────────────────────────────────────────────────────────

const receiptsTable = () => (supabase as any).from('learning_receipts') as any;

export const learningReceiptsService = {
    /** Receipts for one knowledge card, newest first (learned + contradictions). */
    async forEntry(entryId: string): Promise<LearningReceipt[]> {
        const { data, error } = await receiptsTable()
            .select('*')
            .eq('entry_id', entryId)
            .order('created_at', { ascending: false })
            .limit(20);
        if (error) throw error;
        return (data || []) as LearningReceipt[];
    },
};
