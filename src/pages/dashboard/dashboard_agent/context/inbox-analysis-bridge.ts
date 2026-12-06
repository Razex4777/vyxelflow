/**
 * Inbox → Agent "Analyse with Vyxel" bridge
 * ─────────────────────────────────────────────────────────────────────────
 * When the owner clicks "Analyse with Vyxel" on a conversation in the Live
 * Inbox, we drive the shared agent sidebar via window events — exactly like
 * the KB explain bridge.
 *
 * We send ONLY a short `> Reference · Inbox` block (rendered as a branded
 * card by MessageBubble) with key metadata, then ask the agent to use its
 * `vyxel_read_conversation` tool to pull the full transcript itself.
 *
 *   • `agent:open`               → useAgentDrag opens the right sidebar.
 *   • `agent:inbox-analysis`     → AgentInput auto-sends the reference + prompt.
 */

export const AGENT_OPEN_EVENT = 'agent:open';
export const AGENT_INBOX_ANALYSIS_EVENT = 'agent:inbox-analysis';
/** sessionStorage key so a just-opened (freshly mounted) composer can pick it up. */
export const INBOX_ANALYSIS_SEED_KEY = 'vyxel:inbox-analysis-seed';

export interface InboxAnalysisDetail {
    /** Customer display name */
    userName: string;
    /** Customer PSID */
    psid: string;
    /** Page name the conversation is happening on */
    pageName: string;
    /** Conversation stats */
    messageCount: number;
    sentiment: string | null;
    isInUrgence: boolean;
    isBlacklisted: boolean;
    locale: string | null;
}

/**
 * Build a short structured message: a `> Reference · Inbox` block (rendered
 * as a branded card by MessageBubble) followed by a concise prompt that tells
 * the agent to use `vyxel_read_conversation` to fetch the transcript itself.
 */
export function buildInboxAnalysisMessage(d: InboxAnalysisDetail): string {
    const refLines = [
        `> Reference · Inbox Conversation`,
        `> Customer: ${d.userName} (PSID: ${d.psid})`,
        `> Page: ${d.pageName}`,
        `> Messages: ${d.messageCount} | Sentiment: ${d.sentiment || 'unknown'}`,
        d.isInUrgence ? `> ⚠ Human takeover active` : '',
        d.isBlacklisted ? `> ⛔ User is blacklisted` : '',
        d.locale ? `> Locale: ${d.locale}` : '',
    ].filter(Boolean).join('\n');

    const message = `${refLines}

I'm looking at this customer's conversation in my inbox. Can you analyse it for me?

1. What's the customer trying to achieve?
2. How are they feeling — any frustration or satisfaction signals?
3. How well is my AI handling them? Any gaps or missed cues?
4. Should I intervene, add knowledge, or adjust anything?

Keep it concise and actionable.`;

    return message;
}

/**
 * Open the shared agent sidebar and hand it the conversation to analyse.
 * We both stash a seed (for the closed→open case where the composer mounts
 * fresh) and fire a live event (for the already-open case). Whichever the
 * composer sees first wins; the seed is cleared on read.
 */
export function analyseInboxWithAgent(detail: InboxAnalysisDetail) {
    if (typeof window === 'undefined') return;
    try {
        sessionStorage.setItem(INBOX_ANALYSIS_SEED_KEY, JSON.stringify(detail));
    } catch {
        /* sessionStorage might be full — the live event below still covers open panels */
    }
    window.dispatchEvent(new CustomEvent(AGENT_OPEN_EVENT));
    window.dispatchEvent(new CustomEvent<InboxAnalysisDetail>(AGENT_INBOX_ANALYSIS_EVENT, { detail }));
}
