import { CHAT_CONFIG } from '../config.js';
import { getRecentNegativeCount, checkNegativeDominance } from '../../services/supabase.js';

// ============================================
// TYPES
// ============================================

export interface UserBehaviorContext {
  consecutiveNegative: number;
  sentimentStats: {
    positive: number;
    neutral: number;
    negative: number;
    total: number;
  };
  warningLevel: 'safe' | 'caution' | 'warning' | 'danger';
  messagesUntilBlock: number | null;
  thresholds: {
    consecutive: number;
    dominance: number; // percentage (0-1)
  };
}

// ============================================
// MAIN FUNCTION
// ============================================

/**
 * Build user behavior context for AI
 * Returns null if auto-blacklist is disabled
 */
export async function buildUserBehaviorContext(
  pageId: string,
  userPsid: string,
  autoBlacklistEnabled: boolean
): Promise<UserBehaviorContext | null> {
  if (!autoBlacklistEnabled) {
    return null;
  }

  try {
    const historyLimit = CHAT_CONFIG.historyLimit;
    const { antiSpam } = CHAT_CONFIG;

    // Dynamic thresholds based on history limit
    // Consecutive: 50% of history limit (min 3)
    const consecutiveThreshold = Math.max(antiSpam.minConsecutiveThreshold, Math.ceil(historyLimit * antiSpam.consecutiveRatio));
    // Dominance: 70% of messages in window
    const dominanceThreshold = antiSpam.dominanceThreshold;

    // Get consecutive negative count and sentiment stats in parallel
    const [consecutiveNegative, dominanceResult] = await Promise.all([
      getRecentNegativeCount(pageId, userPsid, consecutiveThreshold + 2),
      checkNegativeDominance(pageId, userPsid, historyLimit)
    ]);

    const { stats } = dominanceResult;

    // Calculate warning level
    const warningLevel = calculateWarningLevel(consecutiveNegative, stats, consecutiveThreshold, dominanceThreshold);

    // Calculate messages until block (based on consecutive)
    const messagesUntilBlock = consecutiveNegative >= Math.floor(consecutiveThreshold * 0.6)
      ? Math.max(0, consecutiveThreshold - consecutiveNegative)
      : null;

    return {
      consecutiveNegative,
      sentimentStats: stats,
      warningLevel,
      messagesUntilBlock,
      thresholds: {
        consecutive: consecutiveThreshold,
        dominance: dominanceThreshold
      }
    };
  } catch (err) {
    console.warn('[UserBehavior] Failed to build context:', err);
    return null;
  }
}

/**
 * Calculate warning level based on user behavior
 */
function calculateWarningLevel(
  consecutiveNegative: number,
  stats: { positive: number; neutral: number; negative: number; total: number },
  consecutiveThreshold: number,
  dominanceThreshold: number
): 'safe' | 'caution' | 'warning' | 'danger' {
  const negativityRatio = stats.total > 0 ? stats.negative / stats.total : 0;
  const { antiSpam } = CHAT_CONFIG;

  // Danger: Almost at threshold (consecutive or ratio)
  if (consecutiveNegative >= consecutiveThreshold - 1 || (stats.total >= antiSpam.minMessagesForDominance && negativityRatio >= dominanceThreshold - antiSpam.dangerZoneOffset)) {
    return 'danger';
  }

  // Warning: Approaching threshold
  if (consecutiveNegative >= Math.ceil(consecutiveThreshold * 0.6) || (stats.total >= antiSpam.minMessagesForDominance && negativityRatio >= antiSpam.warningRatio)) {
    return 'warning';
  }

  // Caution: Early negative signs
  if (consecutiveNegative >= 2 || (stats.total >= 2 && negativityRatio >= 0.4)) {
    return 'caution';
  }

  return 'safe';
}

/**
 * Format user behavior context for system prompt injection
 */
export function formatUserBehaviorForPrompt(ctx: UserBehaviorContext): string {
  const lines: string[] = [
    '===============================================================================',
    'USER BEHAVIOR STATUS (Anti-Spam System)',
    '==============================================================================='
  ];

  // Warning level indicator
  const levelEmoji = {
    safe: '🟢',
    caution: '🟡',
    warning: '🟠',
    danger: '🔴'
  };

  lines.push(`Status: ${levelEmoji[ctx.warningLevel]} ${ctx.warningLevel.toUpperCase()}`);

  // Sentiment breakdown
  if (ctx.sentimentStats.total > 0) {
    const negativityRatio = ctx.sentimentStats.negative / ctx.sentimentStats.total;
    const negativityPercent = Math.round(negativityRatio * 100);
    const thresholdPercent = Math.round(ctx.thresholds.dominance * 100);

    lines.push(`Recent messages: ${ctx.sentimentStats.positive} positive, ${ctx.sentimentStats.neutral} neutral, ${ctx.sentimentStats.negative} negative`);
    lines.push(`Current Negativity: ${negativityPercent}% (Auto-block threshold: ${thresholdPercent}%)`);
  }

  // Consecutive negative warning
  if (ctx.consecutiveNegative > 0) {
    lines.push(`Consecutive negative messages: ${ctx.consecutiveNegative}/${ctx.thresholds.consecutive}`);
  }

  // Actionable instruction for the AI model
  lines.push('');
  lines.push('INSTRUCTION FOR AI:');

  if (ctx.warningLevel === 'danger') {
    lines.push('🚨 CRITICAL: This user is officially in the "Danger Zone". They are extremely close to being auto-blacklisted by the system.');
    lines.push(`- They are only ${ctx.messagesUntilBlock || 1} negative message(s) away from a total block.`);
    lines.push('- ACTION: You MUST explicitly warn the user that their current tone/behavior is leading to an automatic block.');
    lines.push('- ACTION: Attempt a final de-escalation. Be extremely patient but firm about the system boundaries.');
  } else if (ctx.warningLevel === 'warning') {
    lines.push('🟠 NOTICE: User behavior is deteriorating.');
    lines.push('- ACTION: Try to shift the conversation back to a positive/helpful tone.');
    lines.push('- ACTION: Address their frustration directly but stay professional.');
  } else if (ctx.warningLevel === 'caution') {
    lines.push('🟡 NOTE: Slight negativity detected.');
    lines.push('- ACTION: Keep answers brief and helpful to avoid further friction.');
  } else {
    lines.push('🟢 Information: User behavior is normal/safe.');
  }

  return lines.join('\n');
}
