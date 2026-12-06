/**
 * Mention provider · Web Search (directive)
 * ─────────────────────────────────────────────────────────────────────────
 * Unlike the entity providers (kb / conversation / post / …) this one attaches
 * no business data — it attaches an *instruction*. Selecting `@websearch` tells
 * the AI to actively reach for its live SearXNG-powered search tools
 * (vyxel_web_search, vyxel_news_search, …) instead of answering from memory.
 *
 * It is page-independent: web search is always available, so `fetchItems`
 * returns its single item regardless of the selected page.
 */

import type { MentionItem, MentionProvider } from '../types';

/** The one and only web-search directive item. Stable id for de-duping. */
const WEBSEARCH_ITEM: MentionItem = {
    kind: 'websearch',
    id: 'websearch',
    title: 'Web Search',
    subtitle: 'Let the AI search the live web to answer this',
    meta: 'Live',
    keywords: 'web search google research news internet lookup find realtime latest',
};

/** The directive injected into the model prompt when web search is attached. */
const WEBSEARCH_DIRECTIVE = [
    'The user explicitly requested LIVE WEB SEARCH for this message.',
    'You MUST use your search tools to ground your answer in current, real-world data — do not rely on memory alone.',
    'Pick the best tool(s) for the intent and search proactively:',
    '  • vyxel_web_search — general lookups, research, "find me…" (20+ engines)',
    '  • vyxel_news_search — latest news, breaking updates, current events',
    '  • vyxel_science_search — academic papers, studies, citations',
    '  • vyxel_it_search — code, packages, libraries, docs, errors',
    '  • vyxel_image_search / vyxel_video_search — visual or video results',
    '  • vyxel_social_search — Reddit / HN / community discussions',
    '  • vyxel_maps_search — places, businesses, addresses',
    'Chain with vyxel_read_page to open the most relevant result for full detail.',
    'If the first query returns weak results, silently refine and search again.',
].join('\n');

export const websearchMentionProvider: MentionProvider = {
    kind: 'websearch',

    // A directive, not an entity picker: one fixed item, attaches on pick.
    directive: true,
    directiveItem: WEBSEARCH_ITEM,

    async fetchItems(): Promise<MentionItem[]> {
        return [WEBSEARCH_ITEM];
    },

    async buildContext(): Promise<string> {
        return WEBSEARCH_DIRECTIVE;
    },
};
