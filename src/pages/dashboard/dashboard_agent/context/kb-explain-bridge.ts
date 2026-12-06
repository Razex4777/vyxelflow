/**
 * Knowledge-Base → Agent "Explain" bridge
 * ─────────────────────────────────────────────────────────────────────────
 * When the owner clicks "Explain" on an interview question, we don't spin up a
 * second AgentPanel (that duplicated the whole chat). Instead we drive the ONE
 * shared agent sidebar via two window events:
 *
 *   • `agent:open`         → useAgentDrag opens the right sidebar.
 *   • `agent:kb-reference` → AgentInput pins a "Reference · Knowledge Base"
 *                            chip above the composer and pre-fills a guidance
 *                            prompt, which the owner reviews and sends.
 *
 * Mirrors the existing `agent:reply-to-message` window-event pattern so the
 * agent stays a single source of truth.
 */

export const AGENT_OPEN_EVENT = 'agent:open';
export const AGENT_KB_REFERENCE_EVENT = 'agent:kb-reference';
/** sessionStorage key so a just-opened (freshly mounted) composer can pick it up. */
export const KB_REFERENCE_SEED_KEY = 'vyxel:kb-explain-seed';

export interface KbReferenceDetail {
    question: string;
    category: string;
    hint?: string;
}

/**
 * Open the shared agent sidebar and hand it a knowledge-base question to explain.
 * We both stash a seed (for the closed→open case where the composer mounts
 * fresh) and fire a live event (for the already-open case). Whichever the
 * composer sees first wins; the seed is cleared on read.
 */
export function explainWithAgent(detail: KbReferenceDetail) {
    if (typeof window === 'undefined') return;
    try {
        sessionStorage.setItem(KB_REFERENCE_SEED_KEY, JSON.stringify(detail));
    } catch {
        /* sessionStorage might be full — the live event below still covers open panels */
    }
    window.dispatchEvent(new CustomEvent(AGENT_OPEN_EVENT));
    window.dispatchEvent(new CustomEvent<KbReferenceDetail>(AGENT_KB_REFERENCE_EVENT, { detail }));
}
