/**
 * Owner-Inbox → Agent bridge seed
 * ─────────────────────────────────────────────────────────────────────────
 * When the owner clicks "Ask Agent" on a ticket, we stash this seed in
 * sessionStorage ('vyxel:owner-inbox-seed') and open the dashboard agent.
 * The agent picks it up on mount, pre-fills the composer with the case, and
 * can resolve it directly via the `vyxel_answer_customer_question` tool.
 */

/** sessionStorage key the Owner Inbox writes and the agent reads on mount. */
export const OWNER_INBOX_SEED_KEY = 'vyxel:owner-inbox-seed';

import type { KnowledgeGap } from '@/supabase/types';

export interface OwnerInboxSeed {
    gapId: string;
    prompt: string;
}

/** Build a ready-to-send prompt that hands the agent the full ticket context. */
export function buildOwnerInboxSeed(gap: KnowledgeGap): OwnerInboxSeed {
    const lines = [
        `A customer asked something my AI couldn't answer, and I need your help replying.`,
        ``,
        `• Customer: ${gap.customer_name || 'Unknown'}`,
        `• Channel: ${gap.source === 'comment' ? 'Facebook comment' : 'Messenger DM'}`,
        gap.post_url ? `• Post: ${gap.post_url}` : '',
        `• What the AI is missing: ${gap.ai_gap || '(not specified)'}`,
        `• Their exact question: "${gap.question}"`,
        ``,
        `Help me craft a great answer. When we're happy with it, call the ` +
        `\`vyxel_answer_customer_question\` tool with gap_id "${gap.id}" to send it to ` +
        `the customer and save it to my AI's brain.`,
    ];
    return { gapId: gap.id, prompt: lines.filter(Boolean).join('\n') };
}
