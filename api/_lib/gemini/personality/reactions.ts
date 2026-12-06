/**
 * AI Reaction System
 * Defines how the AI should analyze messages and suggest reactions
 */

export type ReactionType = 'like' | 'love' | 'smile' | 'wow' | 'sad' | 'angry' | 'none';

export interface ReactionConfig {
  type: ReactionType;
  emoji: string;
  fbReaction: string;
  triggers: string[];
  sentiment: 'positive' | 'negative' | 'neutral' | 'surprise';
}

export const REACTION_CONFIGS: Record<ReactionType, ReactionConfig> = {
  like: {
    type: 'like',
    emoji: '👍',
    fbReaction: '👍',
    triggers: ['ok', 'okay', 'good', 'thanks', 'merci', 'شكرا', 'مليح', 'واش راك'],
    sentiment: 'positive'
  },
  love: {
    type: 'love',
    emoji: '❤️',
    fbReaction: '❤️',
    triggers: ['love', 'amazing', 'perfect', 'excellent', 'best', 'حبيت', 'روعة', 'ممتاز', 'يعطيك الصحة'],
    sentiment: 'positive'
  },
  smile: {
    type: 'smile',
    emoji: '😊',
    fbReaction: '😊',
    triggers: ['haha', 'lol', 'funny', 'nice', 'cool', 'هههه', 'ضحكتني', 'زين'],
    sentiment: 'positive'
  },
  wow: {
    type: 'wow',
    emoji: '😮',
    fbReaction: '😮',
    triggers: ['wow', 'amazing', 'incredible', 'really', 'serious', 'واو', 'معقول', 'بصح'],
    sentiment: 'surprise'
  },
  sad: {
    type: 'sad',
    emoji: '😢',
    fbReaction: '😢',
    triggers: ['sad', 'sorry', 'unfortunately', 'problem', 'issue', 'حزين', 'مشكل', 'للأسف'],
    sentiment: 'negative'
  },
  angry: {
    type: 'angry',
    emoji: '😠',
    fbReaction: '😠',
    triggers: ['angry', 'bad', 'terrible', 'worst', 'hate', 'زعفان', 'خايب', 'ماشي مليح'],
    sentiment: 'negative'
  },
  none: {
    type: 'none',
    emoji: '',
    fbReaction: '',
    triggers: [],
    sentiment: 'neutral'
  }
};

/**
 * Get reaction instructions for the AI system prompt
 */
export function getReactionInstructions(enabled: boolean, probability: number): string {
  if (!enabled || probability <= 0) {
    return '';
  }

  return `
═══════════════════════════════════════════════════════════════════════════════
MESSAGE REACTIONS (ENABLED - ${probability}% probability)
═══════════════════════════════════════════════════════════════════════════════

You can react to customer messages with emojis. Analyze the message sentiment
and suggest an appropriate reaction.

REACTION RULES:
1. Only suggest a reaction when it feels natural and appropriate
2. Match the reaction to the message sentiment
3. Don't react to every message - be selective

AVAILABLE REACTIONS:
- 👍 (like)  → Acknowledgment, agreement, simple thanks
- ❤️ (love)  → Appreciation, compliments, positive feedback
- 😊 (smile) → Humor, friendly messages, casual greetings
- 😮 (wow)   → Surprise, impressive news, unexpected info
- 😢 (sad)   → Sympathy, problems, unfortunate situations
- 😠 (angry) → AVOID - only for extreme cases of shared frustration

RESPONSE FORMAT:
When you want to react, add this at the END of your response on a new line:
[REACT:emoji_name]

Examples:
- Customer says "شكرا بزاف!" → End with [REACT:love]
- Customer says "ok merci" → End with [REACT:like]
- Customer shares good news → End with [REACT:wow]
- Customer has a problem → End with [REACT:sad] (show empathy)

IMPORTANT:
- The [REACT:...] tag will be removed from the visible response
- Only use: like, love, smile, wow, sad (avoid angry)
- If unsure, don't react - it's better to skip than react inappropriately
`;
}

/**
 * Parse reaction from AI response
 * Returns the reaction type and cleaned response text
 */
export function parseReactionFromResponse(response: string): { 
  text: string; 
  reaction: ReactionType | null;
} {
  const reactionMatch = response.match(/\[REACT:(like|love|smile|wow|sad|angry)\]/i);
  
  if (!reactionMatch) {
    return { text: response, reaction: null };
  }

  const reaction = reactionMatch[1].toLowerCase() as ReactionType;
  const cleanedText = response.replace(/\[REACT:(like|love|smile|wow|sad|angry)\]/gi, '').trim();

  return { text: cleanedText, reaction };
}

/**
 * Get the Facebook reaction string for API
 */
export function getFacebookReaction(reaction: ReactionType): string | null {
  if (reaction === 'none' || !REACTION_CONFIGS[reaction]) {
    return null;
  }
  return REACTION_CONFIGS[reaction].fbReaction;
}
