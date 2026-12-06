/**
 * Pure utility functions for useAgentChat
 */
import type { AgentMessage, GeminiMessage } from '../../types';

export function generateId(): string {
  // Use a real UUID instead of a random string so it can be stored in Supabase 'uuid' column type
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback if crypto isn't available
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Keep this many of the most-recent messages verbatim. Older turns get folded
 *  into a single compact digest so token cost + latency stay bounded on long
 *  conversations instead of growing without limit and tripping the model's
 *  context-window / token-limit wall. ~24 messages ≈ a dozen back-and-forths.
 *  Even number so the recent window starts on a user turn (clean alternation). */
const MAX_VERBATIM_MESSAGES = 24;

/** Per-message char cap when condensing an older turn into the digest. */
const DIGEST_PER_MSG_CHARS = 240;

/** Hard cap on the whole digest so a very long history can't itself reintroduce
 *  an unbounded prompt. When over budget we keep the NEWEST of the older turns. */
const DIGEST_TOTAL_CHARS = 4000;

function toGeminiMessage(m: AgentMessage): GeminiMessage {
  // For assistant messages that contain tool calls, append a summary of
  // what tools were called and their results so the model has context
  // when resuming after an interruption or approval pause.
  const textParts: string[] = [];
  if (m.content) textParts.push(m.content);

  // Extract tool call summaries from contentBlocks and toolCalls
  const allToolCalls = [
    ...(m.toolCalls ?? []),
    ...(m.contentBlocks?.flatMap(b =>
      b.type === 'tool_group' ? b.toolCalls : []
    ) ?? []),
  ];

  if (allToolCalls.length > 0) {
    const toolSummary = allToolCalls
      .filter(tc => tc.status === 'success' || tc.status === 'error')
      .map(tc => {
        const status = tc.status === 'success' ? 'SUCCESS' : 'ERROR';
        const result = (tc.result || '').substring(0, 500);
        return `  - ${tc.name}: ${status}${result ? ` — ${result}` : ''}`;
      })
      .join('\n');

    if (toolSummary) {
      textParts.push(`[Tools used in this turn:\n${toolSummary}]`);
    }

    // Also note any pending/requires_approval tools
    const pending = allToolCalls.filter(tc =>
      tc.status === 'requires_approval' || tc.status === 'pending' || tc.status === 'running'
    );
    if (pending.length > 0) {
      textParts.push(`[Tools awaiting action: ${pending.map(tc => tc.name).join(', ')}]`);
    }
  }

  // Include question/answer blocks if present
  const questions = m.contentBlocks?.filter(b => b.type === 'question') ?? [];
  for (const q of questions) {
    if (q.type === 'question' && q.question.answer) {
      textParts.push(`[Asked: ${q.question.question || 'question'} → Answer: ${q.question.answer}]`);
    }
  }

  return {
    role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
    parts: [{ text: textParts.join('\n\n') || ' ' }],
  };
}

/** Condense older turns into a bulleted, char-capped digest (newest-first
 *  eviction when over the total budget). */
function condenseOlderTurns(older: AgentMessage[]): string {
  const lines: string[] = [];
  for (const m of older) {
    const text = (m.content || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const who = m.role === 'assistant' ? 'Assistant' : 'User';
    const clipped =
      text.length > DIGEST_PER_MSG_CHARS
        ? text.slice(0, DIGEST_PER_MSG_CHARS).trimEnd() + '…'
        : text;
    lines.push(`- ${who}: ${clipped}`);
  }

  const joined = lines.join('\n');
  if (joined.length <= DIGEST_TOTAL_CHARS) return joined;

  // Over budget — rebuild from the tail (most recent older turns) until it fits.
  const kept: string[] = [];
  let total = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const len = lines[i].length + 1;
    if (total + len > DIGEST_TOTAL_CHARS) break;
    kept.unshift(lines[i]);
    total += len;
  }
  return kept.join('\n');
}

/**
 * Convert the chat log into Gemini history with a bounded prompt size.
 *
 * Short conversations pass through verbatim. Once a conversation exceeds
 * MAX_VERBATIM_MESSAGES, everything older than the recent window is folded into
 * a single synthetic "earlier conversation summary" turn (plus a one-line model
 * acknowledgement so user/model alternation stays intact), and only the recent
 * window is sent verbatim. This keeps recent context exact while capping total
 * tokens no matter how long the chat runs.
 */
export function messagesToGeminiHistory(messages: AgentMessage[]): GeminiMessage[] {
  const convo = messages.filter((m) => m.role !== 'system');

  if (convo.length <= MAX_VERBATIM_MESSAGES) {
    return convo.map(toGeminiMessage);
  }

  const splitAt = convo.length - MAX_VERBATIM_MESSAGES;
  const older = convo.slice(0, splitAt);
  const recent = convo.slice(splitAt);

  const digest = condenseOlderTurns(older);
  const history: GeminiMessage[] = [];

  if (digest) {
    history.push({
      role: 'user',
      parts: [
        {
          text: `[Earlier conversation summary — ${older.length} older messages condensed for context]\n${digest}`,
        },
      ],
    });
    history.push({
      role: 'model',
      parts: [{ text: 'Understood — I have the earlier context in mind.' }],
    });
  }

  for (const m of recent) history.push(toGeminiMessage(m));
  return history;
}

/** Synchronously extract user ID from Supabase cache */
export function getCachedUserId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed?.user?.id) return parsed.user.id;
      }
    }
  } catch { }
  return null;
}
