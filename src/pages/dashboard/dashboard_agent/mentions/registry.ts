/**
 * Mentions · provider registry + visual themes
 * ─────────────────────────────────────────────────────────────────────────
 * Single source of truth for which mention kinds exist, in what order they
 * appear in the popover, and how each kind is branded (icon + accent).
 * Adding a new mention kind = one provider file + one entry here.
 */

import { BookOpen, MessageCircle, LayoutGrid, AlertOctagon, HelpCircle, Globe, type LucideIcon } from 'lucide-react';
import { kbMentionProvider } from './providers/kb-provider';
import { conversationMentionProvider } from './providers/conversation-provider';
import { postMentionProvider } from './providers/post-provider';
import { ticketMentionProvider } from './providers/ticket-provider';
import { questionMentionProvider } from './providers/question-provider';
import { websearchMentionProvider } from './providers/websearch-provider';
import type { MentionItem, MentionKind, MentionProvider, MentionSourceContext } from './types';

/** Popover display order — conversations first (most-referenced entity). */
export const MENTION_PROVIDERS: MentionProvider[] = [
    conversationMentionProvider,
    kbMentionProvider,
    postMentionProvider,
    ticketMentionProvider,
    questionMentionProvider,
    websearchMentionProvider,
];

/** Short scope token typed after `@` — `@kb:`, `@conv:`, `@post:`, … */
export const MENTION_TOKENS: Record<MentionKind, string> = {
    conversation: 'conv',
    kb: 'kb',
    post: 'post',
    ticket: 'ticket',
    question: 'question',
    websearch: 'websearch',
};

/**
 * Directive kinds → their single fixed item. A directive mention has no scoped
 * filtering stage: picking the category (or typing its token + space) attaches
 * the item instantly, keeping the rest of the composer line as the message body.
 */
export const DIRECTIVE_ITEMS: Partial<Record<MentionKind, MentionItem>> = Object.fromEntries(
    MENTION_PROVIDERS
        .filter((p) => p.directive && p.directiveItem)
        .map((p) => [p.kind, p.directiveItem!]),
) as Partial<Record<MentionKind, MentionItem>>;

/** True when a kind attaches instantly (single item) rather than opening a picker. */
export function isDirectiveKind(kind: MentionKind): boolean {
    return Boolean(DIRECTIVE_ITEMS[kind]);
}

/** Resolve a typed scope token (including long aliases) back to its kind. */
export function resolveMentionToken(token: string): MentionKind | null {
    const t = token.toLowerCase();
    if (t === 'conversation' || t === 'conv') return 'conversation';
    if (t === 'web' || t === 'websearch' || t === 'search') return 'websearch';
    const entry = (Object.entries(MENTION_TOKENS) as [MentionKind, string][]).find(([, tok]) => tok === t);
    return entry ? entry[0] : null;
}

export interface MentionTheme {
    /** Human label for group headers, chips and bubble cards. */
    label: string;
    icon: LucideIcon;
    /** Accent text color (icon + group header). */
    text: string;
    /** Chip / icon-tile background + border. */
    bg: string;
    border: string;
}

export const MENTION_THEMES: Record<MentionKind, MentionTheme> = {
    conversation: {
        label: 'Conversation',
        icon: MessageCircle,
        text: 'text-sky-400',
        bg: 'bg-sky-500/10',
        border: 'border-sky-500/30',
    },
    kb: {
        label: 'Knowledge Base',
        icon: BookOpen,
        text: 'text-[#c8f534]',
        bg: 'bg-[#c8f534]/10',
        border: 'border-[#c8f534]/30',
    },
    post: {
        label: 'Post',
        icon: LayoutGrid,
        text: 'text-violet-400',
        bg: 'bg-violet-500/10',
        border: 'border-violet-500/30',
    },
    ticket: {
        label: 'Urgence Ticket',
        icon: AlertOctagon,
        text: 'text-rose-400',
        bg: 'bg-rose-500/10',
        border: 'border-rose-500/30',
    },
    question: {
        label: 'Owner Question',
        icon: HelpCircle,
        text: 'text-amber-400',
        bg: 'bg-amber-500/10',
        border: 'border-amber-500/30',
    },
    websearch: {
        label: 'Web Search',
        icon: Globe,
        text: 'text-teal-400',
        bg: 'bg-teal-500/10',
        border: 'border-teal-500/30',
    },
};

/** Fetch every provider's items in parallel; a failing source never blocks the rest. */
export async function fetchAllMentionItems(ctx: MentionSourceContext): Promise<MentionItem[]> {
    const results = await Promise.allSettled(MENTION_PROVIDERS.map((p) => p.fetchItems(ctx)));
    const items: MentionItem[] = [];
    for (const r of results) {
        if (r.status === 'fulfilled') items.push(...r.value);
    }
    return items;
}

/** Resolve the full context block for a selected mention. */
export async function resolveMentionContext(item: MentionItem, ctx: MentionSourceContext): Promise<string> {
    const provider = MENTION_PROVIDERS.find((p) => p.kind === item.kind);
    if (!provider) return '';
    try {
        return await provider.buildContext(item, ctx);
    } catch {
        return `(Context for ${MENTION_THEMES[item.kind].label} "${item.title}" could not be loaded.)`;
    }
}

/** Case-insensitive filter across title / subtitle / meta / keywords. */
export function filterMentionItems(items: MentionItem[], query: string): MentionItem[] {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q) ||
        item.meta?.toLowerCase().includes(q) ||
        item.keywords?.toLowerCase().includes(q),
    );
}
