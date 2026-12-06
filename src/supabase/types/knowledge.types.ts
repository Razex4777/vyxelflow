/**
 * Knowledge-Gap Escalation ("Ask the Owner") types
 * ─────────────────────────────────────────────────────────────────────────
 * `knowledge_gaps`  — the Owner-Inbox ticket queue (one row per unknown the AI
 *                     escalated to the human owner).
 * `knowledge_base`  — the AI brain: answered Q&A learned from the inbox, injected
 *                     back into the live prompt so the gap never reopens.
 */

/** Where the gap originated. */
export type KnowledgeGapSource = 'messenger_dm' | 'comment' | 'auto_learn';

/**
 * Ticket lifecycle:
 *  - pending      → waiting for the owner's answer (AI muted for this customer)
 *  - answered     → owner replied; delivery in flight
 *  - learned      → delivered + saved to the AI brain
 *  - auto_resumed → SLA expired; AI un-muted itself with the honest fallback
 */
export type KnowledgeGapStatus = 'pending' | 'answered' | 'learned' | 'auto_resumed';

/** One message of the server-stamped conversation excerpt on a gap ticket. */
export interface ConversationExcerptMessage {
    role: string;
    message: string;
    timestamp: string;
}

export interface KnowledgeGap {
    id: string;
    page_id: string;
    user_id: string | null;

    // Who is asking
    customer_psid: string;
    customer_name: string | null;
    customer_avatar_url: string | null;

    // Where it came from
    source: KnowledgeGapSource;
    post_id: string | null;
    post_url: string | null;
    post_caption: string | null;
    post_thumbnail_url: string | null;
    comment_url: string | null;

    // The gap itself
    question: string;
    /** The AI's own framing of what it's missing. */
    ai_gap: string | null;
    /** AI-suggested category for the ticket (from the page's existing categories). */
    suggested_category: string | null;
    /** AI-suggested tags for the ticket. */
    suggested_tags: string[] | null;
    /** AI-suggested quick-fill answers (3-4 short drafts the owner can one-tap). */
    suggested_answers: string[] | null;
    /**
     * Last messages of the REAL conversation, stamped server-side from
     * chat_logs by the edge ask-owner handler (never AI-written) — lets the
     * owner verify the AI's summary against what the customer actually said.
     */
    conversation_excerpt: ConversationExcerptMessage[] | null;

    // Resolution
    status: KnowledgeGapStatus;
    answer: string | null;
    follow_up_count: number;
    saved_to_brain: boolean;

    // Timeline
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
    suggested_answers?: string[] | null;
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

export type KnowledgeBaseSource = 'owner_inbox' | 'manual' | 'scan' | 'auto_learn';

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
    /** Auto Learn review lane: true = waiting for owner approval (not injected into the AI). */
    needs_review?: boolean;
    /** Auto Learn evidence / contradiction note (why this card was added or flagged). */
    learn_note?: string | null;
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
