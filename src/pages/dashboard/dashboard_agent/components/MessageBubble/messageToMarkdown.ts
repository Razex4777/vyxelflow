/**
 * messageToMarkdown — Reconstruct a clean Markdown document from an AgentMessage.
 *
 * The assistant renders interleaved `contentBlocks` (text / reasoning / tool_group /
 * subagent / …). `message.content` only holds the concatenated *text* — so a plain
 * "copy" loses the structure. This helper rebuilds a faithful Markdown export that
 * mirrors what the user sees, so "Copy as Markdown" yields something pasteable into
 * Notion / Google Docs / a PR description.
 *
 * It is intentionally lossy for non-textual blocks (tools, subagents) — those become
 * compact italic annotations rather than raw JSON, which is what a human wants in a
 * copied transcript.
 */

import type { AgentMessage, ContentBlock } from '../../types';

/** Render a single content block to a Markdown fragment (or '' to skip). */
function blockToMarkdown(block: ContentBlock): string {
  switch (block.type) {
    case 'text':
      return block.text?.trim() ?? '';
    case 'reasoning':
      // Reasoning is "thinking" — fold it into a blockquote so it reads as an aside.
      return block.text?.trim()
        ? block.text
            .trim()
            .split('\n')
            .map((line) => `> ${line}`)
            .join('\n')
        : '';
    case 'tool_group': {
      const names = block.toolCalls.map((t) => t.name).filter(Boolean);
      if (names.length === 0) return '';
      return `*🔧 Used ${names.length} tool${names.length > 1 ? 's' : ''}: ${names.join(', ')}*`;
    }
    case 'subagent':
      return `*🤖 Subagent "${block.subagent.name}" — ${block.subagent.status}*`;
    case 'wait':
      return `*⏳ Waited ${block.delaySeconds}s — ${block.reason}*`;
    case 'question':
      return `*❓ Asked: ${block.question.question}*`;
    default:
      return '';
  }
}

/**
 * Build a Markdown string for a message. Prefers the structured `contentBlocks`;
 * falls back to the flat `content` for user messages and legacy rows.
 */
export function messageToMarkdown(message: AgentMessage): string {
  const blocks = message.contentBlocks;
  if (blocks && blocks.length > 0) {
    const parts = blocks.map(blockToMarkdown).filter((s) => s.length > 0);
    if (parts.length > 0) return parts.join('\n\n');
  }
  return message.content?.trim() ?? '';
}

// Matches the reply-quote block that AgentInput prepends on send:
//   > Replying to your earlier message: "…"
//   \n\n<actual user text>
// Capturing group 1 = quoted snippet, group 2 = the rest (the real message).
const REPLY_QUOTE_RE = /^>\s*Replying to your earlier message:\s*"([\s\S]*?)"\s*\n+([\s\S]*)$/;

/**
 * Split a user message into its optional reply-quote and the actual body.
 * Lets the UI render the quote as a clean card instead of leaking the raw
 * `> Replying to…` markdown into the blue bubble.
 */
export function parseReplyQuote(content: string): { quote: string | null; body: string } {
  const m = content.match(REPLY_QUOTE_RE);
  if (!m) return { quote: null, body: content };
  return { quote: m[1].trim(), body: m[2].trim() };
}

// Matches the knowledge-base reference block the KB "Explain" flow prepends:
//   > Reference · Knowledge Base (Policies): "…question…"
//   > Hint: …            (optional line)
//   \n\n<guidance body>
// Groups: 1 = category, 2 = question, 3 = hint (optional), 4 = body.
const KB_REFERENCE_RE = /^>\s*Reference · Knowledge Base\s*\(([^)]*)\):\s*"([\s\S]*?)"[ \t]*(?:\n>\s*Hint:\s*([^\n]*))?\n+([\s\S]*)$/;

/**
 * Split a user message into its optional knowledge-base reference and the body.
 * Lets the chat render the reference as a branded card instead of leaking the
 * raw `> Reference · Knowledge Base …` markdown into the bubble.
 */
export function parseKbReference(content: string): {
  kbRef: { category: string; question: string; hint?: string } | null;
  body: string;
} {
  const m = content.match(KB_REFERENCE_RE);
  if (!m) return { kbRef: null, body: content };
  return {
    kbRef: { category: m[1].trim(), question: m[2].trim(), hint: m[3]?.trim() || undefined },
    body: m[4].trim(),
  };
}

// Matches the inbox reference block the "Analyse with Vyxel" flow prepends:
//   > Reference · Inbox Conversation
//   > Customer: Name (PSID: …)
//   > Page: …
//   > Messages: N | Sentiment: …
//   > ⚠ Human takeover active   (optional)
//   > ⛔ User is blacklisted     (optional)
//   > Locale: …                  (optional)
//   \n\n<analysis prompt body>
// Group 1 = metadata lines, group 2 = body.
const INBOX_REFERENCE_RE = /^>\s*Reference · Inbox Conversation\s*\n((?:>\s*[^\n]*\n)*)\n+([\s\S]*)$/;

export interface InboxRefData {
  customer: string;
  psid: string;
  page: string;
  messages: string;
  sentiment: string;
  isInUrgence: boolean;
  isBlacklisted: boolean;
  locale: string;
}

/**
 * Split a user message into its optional inbox reference and the body.
 * Lets the chat render the reference as a branded card instead of leaking
 * the raw `> Reference · Inbox …` markdown into the bubble.
 */
export function parseInboxReference(content: string): {
  inboxRef: InboxRefData | null;
  body: string;
} {
  const m = content.match(INBOX_REFERENCE_RE);
  if (!m) return { inboxRef: null, body: content };
  const metaBlock = m[1];
  const body = m[2].trim();

  const lines = metaBlock.split('\n').map(l => l.replace(/^>\s*/, '').trim()).filter(Boolean);
  const data: InboxRefData = {
    customer: '', psid: '', page: '', messages: '', sentiment: '',
    isInUrgence: false, isBlacklisted: false, locale: '',
  };
  for (const line of lines) {
    if (line.startsWith('Customer:')) {
      // Customer: Name (PSID: 12345)
      const cm = line.match(/^Customer:\s*(.+?)\s*\(PSID:\s*(\S+)\)?/);
      if (cm) { data.customer = cm[1].trim(); data.psid = cm[2].replace(')', '').trim(); }
    } else if (line.startsWith('Page:')) {
      data.page = line.slice(5).trim();
    } else if (line.startsWith('Messages:')) {
      // Messages: 24 | Sentiment: positive
      const mm = line.match(/^Messages:\s*(\S+)\s*\|\s*Sentiment:\s*(.*)/);
      if (mm) { data.messages = mm[1].trim(); data.sentiment = mm[2].trim(); }
    } else if (line.includes('Human takeover')) {
      data.isInUrgence = true;
    } else if (line.includes('blacklisted')) {
      data.isBlacklisted = true;
    } else if (line.startsWith('Locale:')) {
      data.locale = line.slice(7).trim();
    }
  }
  return { inboxRef: data, body };
}

/** A short single-line preview of a message, for reply quote chips. */
export function messageSnippet(message: AgentMessage, maxLen = 140): string {
  // Collapse to the first meaningful text — strip markdown noise lightly.
  const raw = messageToMarkdown(message)
    .replace(/^>\s?/gm, '') // unquote reasoning
    .replace(/[*_`#]/g, '') // drop common md markers
    .replace(/\s+/g, ' ')
    .trim();
  if (raw.length <= maxLen) return raw;
  return raw.slice(0, maxLen - 1).trimEnd() + '…';
}
