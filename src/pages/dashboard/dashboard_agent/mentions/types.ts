/**
 * Mentions · shared types
 * ─────────────────────────────────────────────────────────────────────────
 * The @-mention system lets the owner attach live business entities
 * (knowledge-base entries, inbox conversations, posts, urgence tickets,
 * owner-inbox questions) to a message. Each entity family is a
 * `MentionProvider` registered in `registry.ts` — adding a new mention kind
 * is one provider file + one registry entry, nothing else.
 */

import type { FacebookPage } from '@/supabase/types';

/** Machine identifier for each mention family. Also used in the message wire format. */
export type MentionKind = 'kb' | 'conversation' | 'post' | 'ticket' | 'question' | 'websearch';

/** One row in the autocomplete popover — lightweight, list-friendly. */
export interface MentionItem {
    kind: MentionKind;
    /** Stable entity id (kb row id, PSID, post id, ticket id, gap id). */
    id: string;
    /** Primary label shown in the popover and on the chip. */
    title: string;
    /** Secondary line under the title (answer snippet, last message, …). */
    subtitle?: string;
    /** Small right-aligned badge (category, status, post type, …). */
    meta?: string;
    /** Avatar for people-like items (conversations). */
    avatarUrl?: string | null;
    /** Extra searchable text not shown in the UI (tags, psid, hashtags). */
    keywords?: string;
}

/** Everything a provider needs to query its source. */
export interface MentionSourceContext {
    pageId: string;
    /** The full selected page row — post mentions read `feed_cache` from it. */
    page: FacebookPage | null;
}

/** A pluggable mention source. */
export interface MentionProvider {
    kind: MentionKind;
    /**
     * Directive mentions (e.g. Web Search) carry a single fixed item and no
     * scoped filtering stage — picking the category attaches `directiveItem`
     * immediately, and the rest of the composer line stays as the message body.
     */
    directive?: boolean;
    /** The one fixed item for a directive provider (required when `directive`). */
    directiveItem?: MentionItem;
    /** Lightweight list for the autocomplete popover. Must be fast + capped. */
    fetchItems(ctx: MentionSourceContext): Promise<MentionItem[]>;
    /**
     * Full context block injected into the model prompt at send time.
     * May re-query for depth (e.g. a conversation pulls its transcript).
     */
    buildContext(item: MentionItem, ctx: MentionSourceContext): Promise<string>;
}

/** A mention whose context has been resolved and is ready to send. */
export interface ResolvedMention {
    kind: MentionKind;
    title: string;
    context: string;
}

/** Parsed back out of a persisted user message for chip rendering. */
export interface MentionRef {
    kind: MentionKind;
    title: string;
}
