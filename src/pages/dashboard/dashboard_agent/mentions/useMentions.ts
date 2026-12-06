/**
 * useMentions — state machine for the @-mention composer flow
 * ─────────────────────────────────────────────────────────────────────────
 * Owns: trigger detection (`@query` at the caret end), item loading with a
 * short-lived cache, the selected-mention chips, and final message assembly
 * (resolving each mention's full context at send time).
 */

import { useCallback, useRef, useState } from 'react';
import { usePage } from '@/global/contexts/PageContext';
import { fetchAllMentionItems, resolveMentionContext, resolveMentionToken, isDirectiveKind, DIRECTIVE_ITEMS, MENTION_TOKENS } from './registry';
import { buildMentionMessage } from './message-format';
import type { MentionItem, MentionKind, MentionSourceContext, ResolvedMention } from './types';

/** How long a fetched item list stays fresh before the next popover re-fetches. */
const CACHE_TTL_MS = 60_000;

// Matches a trailing mention token in two shapes:
//   `@query`        → category-picker stage (group 2 = query, group 1 empty)
//   `@kind:query`   → scoped stage (group 1 = kind token, group 2 = query)
// `@` must be at start or after whitespace; query is capped so a stray @ far
// back in prose never hijacks the composer.
const TRIGGER_RE = /(?:^|\s)@(?:(kb|conv|conversation|post|ticket|question|web|websearch|search):)?([^@\n:]{0,40})$/i;

export interface MentionTrigger {
    /** Scoped kind once the user picked/typed `@kb:` etc. — null while picking. */
    kind: MentionKind | null;
    query: string;
}

/** Extract the active mention trigger from the composer text, or null if none. */
export function detectMentionQuery(value: string): MentionTrigger | null {
    const m = value.match(TRIGGER_RE);
    if (!m) return null;
    return { kind: m[1] ? resolveMentionToken(m[1]) : null, query: m[2] };
}

/** Remove the trailing `@…` / `@kind:…` token after an item is picked. */
export function stripMentionQuery(value: string): string {
    return value.replace(TRIGGER_RE, (full) => (full.startsWith('@') ? '' : full[0]));
}

/** Replace the trailing `@query` with a scoped `@kind:` after a category is picked. */
export function applyMentionKind(value: string, kind: MentionKind): string {
    return value.replace(TRIGGER_RE, (full) =>
        `${full.startsWith('@') ? '' : full[0]}@${MENTION_TOKENS[kind]}:`,
    );
}

// @web and @websearch are explicit directive tokens that auto-attach after
// whitespace anywhere in the message. The bare @search alias is too close to
// ordinary English prose, so it only auto-attaches at the very start of the
// message (the common "directive prefix" case). `\b` before the trailing
// space prevents "@webby " and "@searching " from matching.
//   Group 1 = leading whitespace (or empty for ^) before @web/@websearch
//   Group 2 = @web | @websearch directive name
//   Group 3 = @search directive name (start-of-message only)
const DIRECTIVE_AUTOATTACH_RE = /(^|\s)@(web|websearch)\b[ \t]|^@(search)\b[ \t]/i;

/**
 * If the text contains a finished directive token (e.g. `@websearch `), return
 * the item to attach plus the text with that token removed. Null otherwise.
 */
export function detectDirectiveAutoAttach(
    value: string,
): { item: MentionItem; nextText: string } | null {
    const m = value.match(DIRECTIVE_AUTOATTACH_RE);
    if (!m) return null;
    // Group 2 holds @web/@websearch; group 3 holds the start-only @search alias.
    const dirName = m[2] ?? m[3];
    if (!dirName) return null;
    const kind = resolveMentionToken(dirName);
    if (!kind || !isDirectiveKind(kind)) return null;
    const item = DIRECTIVE_ITEMS[kind];
    if (!item) return null;
    // Drop the "@token " span; the leading char (start or space) stays so
    // surrounding words keep their spacing. For the start-only @search form
    // there is no leading char to preserve.
    const nextText = value.replace(DIRECTIVE_AUTOATTACH_RE, (_full, pre: string | undefined) => pre ?? '');
    return { item, nextText };
}

export function useMentions() {
    const { selectedPageId, selectedPage } = usePage();
    const [mentionQuery, setMentionQuery] = useState<MentionTrigger | null>(null);
    const [items, setItems] = useState<MentionItem[]>([]);
    const [isLoadingItems, setIsLoadingItems] = useState(false);
    const [selectedMentions, setSelectedMentions] = useState<MentionItem[]>([]);
    const cacheRef = useRef<{ pageId: string; items: MentionItem[]; at: number } | null>(null);

    const sourceCtx: MentionSourceContext = {
        pageId: selectedPageId ?? '',
        page: selectedPage,
    };
    // Ref so async loads / send-time resolution never read a stale page.
    const ctxRef = useRef(sourceCtx);
    ctxRef.current = sourceCtx;

    /** Load every provider's items (cached for CACHE_TTL_MS per page). */
    const loadItems = useCallback(async () => {
        const ctx = ctxRef.current;
        const cache = cacheRef.current;
        if (cache && cache.pageId === ctx.pageId && Date.now() - cache.at < CACHE_TTL_MS) {
            setItems(cache.items);
            return;
        }
        setIsLoadingItems(true);
        try {
            const fetched = await fetchAllMentionItems(ctx);
            cacheRef.current = { pageId: ctx.pageId, items: fetched, at: Date.now() };
            setItems(fetched);
        } finally {
            setIsLoadingItems(false);
        }
    }, []);

    /** Called on every composer change — opens/filters/closes the popover. */
    const syncWithInput = useCallback((value: string) => {
        const trigger = detectMentionQuery(value);
        setMentionQuery((prev) => {
            if (trigger !== null && prev === null) void loadItems();
            return trigger;
        });
    }, [loadItems]);

    const closeMentions = useCallback(() => setMentionQuery(null), []);

    const addMention = useCallback((item: MentionItem) => {
        setSelectedMentions((prev) =>
            prev.some((m) => m.kind === item.kind && m.id === item.id) ? prev : [...prev, item],
        );
        setMentionQuery(null);
    }, []);

    const removeMention = useCallback((item: MentionItem) => {
        setSelectedMentions((prev) => prev.filter((m) => !(m.kind === item.kind && m.id === item.id)));
    }, []);

    const clearMentions = useCallback(() => setSelectedMentions([]), []);

    /**
     * Resolve every selected mention's context and compose the outgoing
     * message. Failed contexts degrade to a placeholder line — never blocks send.
     */
    const buildMessageWithMentions = useCallback(async (userText: string, mentions: MentionItem[]): Promise<string> => {
        if (mentions.length === 0) return userText;
        const resolved: ResolvedMention[] = await Promise.all(
            mentions.map(async (item) => ({
                kind: item.kind,
                title: item.title,
                context: await resolveMentionContext(item, ctxRef.current),
            })),
        );
        return buildMentionMessage(userText, resolved);
    }, []);

    return {
        /** Non-null while the popover is open; the text typed after `@`. */
        mentionQuery,
        items,
        isLoadingItems,
        selectedMentions,
        syncWithInput,
        closeMentions,
        addMention,
        removeMention,
        clearMentions,
        buildMessageWithMentions,
    };
}
