/**
 * Knowledge-Gap Escalation ("Ask the Owner") types — API side
 * ─────────────────────────────────────────────────────────────────────────
 * `knowledge_gaps`  — the Owner-Inbox ticket queue (one row per unknown the AI
 *                     escalated to the human owner).
 * `knowledge_base`  — the AI brain: answered Q&A learned from the inbox, injected
 *                     back into the live prompt so the gap never reopens.
 */

/** Where the customer reached us when the gap was raised. */
export type KnowledgeGapSource = 'messenger_dm' | 'comment';

/**
 * Ticket lifecycle:
 *  - pending      → waiting for the owner's answer (AI muted for this customer)
 *  - answered     → owner replied; delivery in flight
 *  - learned      → delivered + saved to the AI brain
 *  - auto_resumed → SLA expired; AI un-muted itself with the honest fallback
 */
export type KnowledgeGapStatus = 'pending' | 'answered' | 'learned' | 'auto_resumed';

export interface KnowledgeGap {
    id: string;
    page_id: string;
    user_id: string | null;

    customer_psid: string;
    customer_name: string | null;
    customer_avatar_url: string | null;

    source: KnowledgeGapSource;
    post_id: string | null;
    post_url: string | null;
    post_caption: string | null;
    post_thumbnail_url: string | null;
    comment_url: string | null;

    question: string;
    ai_gap: string | null;
    suggested_category: string | null;
    suggested_tags: string[] | null;

    status: KnowledgeGapStatus;
    answer: string | null;
    follow_up_count: number;
    saved_to_brain: boolean;

    asked_at: string;
    answered_at: string | null;
    delivered_at: string | null;
    created_at: string;
}

export interface KnowledgeGapInsert {
    page_id: string;
    user_id?: string | null;
    customer_psid: string;
    customer_name?: string | null;
    customer_avatar_url?: string | null;
    source?: KnowledgeGapSource;
    post_id?: string | null;
    post_url?: string | null;
    post_caption?: string | null;
    post_thumbnail_url?: string | null;
    comment_url?: string | null;
    question: string;
    ai_gap?: string | null;
    suggested_category?: string | null;
    suggested_tags?: string[] | null;
    status?: KnowledgeGapStatus;
    answer?: string | null;
    follow_up_count?: number;
    saved_to_brain?: boolean;
    asked_at?: string;
    answered_at?: string | null;
    delivered_at?: string | null;
}

export interface KnowledgeGapUpdate {
    customer_name?: string | null;
    customer_avatar_url?: string | null;
    status?: KnowledgeGapStatus;
    answer?: string | null;
    follow_up_count?: number;
    saved_to_brain?: boolean;
    answered_at?: string | null;
    delivered_at?: string | null;
}

// ─────────────────────────────────────────────────────────────────────────

export type KnowledgeBaseSource = 'owner_inbox' | 'manual';

export interface KnowledgeBaseEntry {
    id: string;
    page_id: string;
    question: string;
    answer: string;
    source: KnowledgeBaseSource;
    gap_id: string | null;
    category: string | null;
    tags: string[] | null;
    is_active: boolean;
    hit_count: number;
    last_used_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface KnowledgeBaseInsert {
    page_id: string;
    question: string;
    answer: string;
    source?: KnowledgeBaseSource;
    gap_id?: string | null;
    category?: string | null;
    tags?: string[] | null;
    is_active?: boolean;
}

export interface KnowledgeBaseUpdate {
    question?: string;
    answer?: string;
    source?: KnowledgeBaseSource;
    category?: string | null;
    tags?: string[] | null;
    is_active?: boolean;
    updated_at?: string;
}

// ─────────────────────────────────────────────────────────────────────────
// Knowledge Categories — persistent, per-page category list
// ─────────────────────────────────────────────────────────────────────────

export interface KnowledgeCategory {
    id: string;
    page_id: string;
    name: string;
    slug: string;
    color: string;
    sort_order: number;
    created_at: string;
    updated_at: string;
}

export interface KnowledgeCategoryInsert {
    page_id: string;
    name: string;
    slug: string;
    color?: string;
    sort_order?: number;
}

export interface KnowledgeCategoryUpdate {
    name?: string;
    slug?: string;
    color?: string;
    sort_order?: number;
}
