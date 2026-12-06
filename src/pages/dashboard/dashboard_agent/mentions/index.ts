/**
 * Mentions — @-mention system barrel
 * Composer side: useMentions + MentionSuggestions + MentionChips.
 * Render side:   parseMentionRefs + MentionRefsCard (MessageBubble).
 */

export { useMentions, detectMentionQuery, stripMentionQuery, applyMentionKind, detectDirectiveAutoAttach, type MentionTrigger } from './useMentions';
export { MentionSuggestions } from './MentionSuggestions';
export { MentionChips, MentionRefsCard } from './MentionChips';
export { buildMentionMessage, parseMentionRefs } from './message-format';
export { MENTION_PROVIDERS, MENTION_THEMES, MENTION_TOKENS, DIRECTIVE_ITEMS, isDirectiveKind, resolveMentionToken, filterMentionItems } from './registry';
export type {
    MentionKind,
    MentionItem,
    MentionProvider,
    MentionSourceContext,
    ResolvedMention,
    MentionRef,
} from './types';
