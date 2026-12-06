/**
 * Mentions · message wire format
 * ─────────────────────────────────────────────────────────────────────────
 * A message carrying @mentions is a single persisted string in three parts:
 *
 *   > Mention · kb · "Shipping policy"          ← compact header lines
 *   > Mention · conversation · "Sara Ben"          (rendered as chips)
 *
 *   <the user's actual text>                     ← visible bubble body
 *
 *   <<<MENTIONED CONTEXT>>>                      ← full context, model-only
 *   [1] Knowledge Base — "Shipping policy"         (hidden from the bubble)
 *   …
 *   <<<END MENTIONED CONTEXT>>>
 *
 * Persisting the context inside the content keeps every later model turn
 * grounded after a history reload, while `parseMentionRefs` keeps the UI clean.
 * Same philosophy as the existing `> Reference · …` blocks in messageToMarkdown.
 */

import { MENTION_THEMES } from './registry';
import type { MentionKind, MentionRef, ResolvedMention } from './types';

const CTX_START = '<<<MENTIONED CONTEXT>>>';
const CTX_END = '<<<END MENTIONED CONTEXT>>>';

const KINDS: MentionKind[] = ['kb', 'conversation', 'post', 'ticket', 'question', 'websearch'];

/** Titles live inside quotes on a single header line — keep them safe + short. */
function sanitizeTitle(title: string): string {
    const clean = title.replace(/["\n\r]/g, ' ').replace(/\s+/g, ' ').trim();
    return clean.length <= 80 ? clean : clean.slice(0, 79).trimEnd() + '…';
}

/** Compose the final outgoing message from the user's text + resolved mentions. */
export function buildMentionMessage(userText: string, mentions: ResolvedMention[]): string {
    if (mentions.length === 0) return userText;

    const header = mentions
        .map((m) => `> Mention · ${m.kind} · "${sanitizeTitle(m.title)}"`)
        .join('\n');

    const contextBlocks = mentions
        .map((m, i) => `[${i + 1}] ${MENTION_THEMES[m.kind].label} — "${sanitizeTitle(m.title)}"\n${m.context.trim()}`)
        .join('\n\n');

    return [
        header,
        '',
        userText.trim(),
        '',
        CTX_START,
        'The user attached the references above via @mentions. Treat them as authoritative, current business data when answering.',
        '',
        contextBlocks,
        CTX_END,
    ].join('\n');
}

// Header block: one or more `> Mention · kind · "title"` lines, then a blank
// line, then the rest. Group 1 = header lines, group 2 = remainder.
const MENTION_HEADER_RE = /^((?:>\s*Mention · [a-z]+ · "[^"\n]*"\n)+)\n([\s\S]*)$/;
const MENTION_LINE_RE = />\s*Mention · ([a-z]+) · "([^"\n]*)"/g;

/**
 * Split a persisted user message into its mention chips and the clean body
 * (context section stripped). Returns `mentions: null` for ordinary messages.
 */
export function parseMentionRefs(content: string): { mentions: MentionRef[] | null; body: string } {
    const m = content.match(MENTION_HEADER_RE);
    if (!m) return { mentions: null, body: content };

    const mentions: MentionRef[] = [];
    for (const line of m[1].matchAll(MENTION_LINE_RE)) {
        const kind = line[1] as MentionKind;
        if (KINDS.includes(kind)) mentions.push({ kind, title: line[2] });
    }
    if (mentions.length === 0) return { mentions: null, body: content };

    let body = m[2];
    const ctxIdx = body.indexOf(CTX_START);
    if (ctxIdx !== -1) body = body.slice(0, ctxIdx);
    return { mentions, body: body.trim() };
}
