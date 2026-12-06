/**
 * Sentiment Analysis Database Operations
 */

import { getSupabaseClient } from './client.js';

/**
 * Update sentiment for an existing message
 */
export async function updateMessageSentiment(
  messageId: string,
  sentiment: 'positive' | 'neutral' | 'negative'
): Promise<boolean> {
  try {
    const { error } = await getSupabaseClient()
      .from('chat_logs')
      .update({ sentiment })
      .eq('message_id', messageId);

    if (error) {
      console.error('[DB] updateMessageSentiment failed:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[DB] Exception:', err);
    return false;
  }
}

/**
 * Get sentiment statistics for a page (database-side aggregation)
 */
export async function getPageSentimentStats(pageId: string): Promise<{
  positive: number;
  neutral: number;
  negative: number;
  total: number;
}> {
  try {
    const client = getSupabaseClient();

    const [positiveResult, neutralResult, negativeResult] = await Promise.all([
      client
        .from('chat_logs')
        .select('*', { count: 'exact', head: true })
        .eq('page_id', pageId)
        .eq('role', 'user')
        .eq('sentiment', 'positive'),
      client
        .from('chat_logs')
        .select('*', { count: 'exact', head: true })
        .eq('page_id', pageId)
        .eq('role', 'user')
        .eq('sentiment', 'neutral'),
      client
        .from('chat_logs')
        .select('*', { count: 'exact', head: true })
        .eq('page_id', pageId)
        .eq('role', 'user')
        .eq('sentiment', 'negative')
    ]);

    if (positiveResult.error || neutralResult.error || negativeResult.error) {
      console.error('[DB] getPageSentimentStats count query failed');
      return { positive: 0, neutral: 0, negative: 0, total: 0 };
    }

    const positive = positiveResult.count || 0;
    const neutral = neutralResult.count || 0;
    const negative = negativeResult.count || 0;

    return { positive, neutral, negative, total: positive + neutral + negative };
  } catch (err) {
    console.error('[DB] Exception:', err);
    return { positive: 0, neutral: 0, negative: 0, total: 0 };
  }
}

/**
 * Get sentiment stats per user for a page
 */
export async function getUserSentimentStats(pageId: string, userId: string): Promise<{
  positive: number;
  neutral: number;
  negative: number;
  total: number;
  dominantSentiment: 'positive' | 'neutral' | 'negative' | null;
}> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('chat_logs')
      .select('sentiment')
      .eq('page_id', pageId)
      .eq('user_sender_id', userId)
      .eq('role', 'user')
      .not('sentiment', 'is', null);

    if (error) {
      console.error('[DB] getUserSentimentStats failed:', error.message);
      return { positive: 0, neutral: 0, negative: 0, total: 0, dominantSentiment: null };
    }

    const stats = { positive: 0, neutral: 0, negative: 0, total: 0 };
    (data || []).forEach(row => {
      stats.total++;
      if (row.sentiment === 'positive') stats.positive++;
      else if (row.sentiment === 'neutral') stats.neutral++;
      else if (row.sentiment === 'negative') stats.negative++;
    });

    let dominantSentiment: 'positive' | 'neutral' | 'negative' | null = null;
    if (stats.total > 0) {
      if (stats.positive >= stats.neutral && stats.positive >= stats.negative) {
        dominantSentiment = 'positive';
      } else if (stats.negative >= stats.neutral) {
        dominantSentiment = 'negative';
      } else {
        dominantSentiment = 'neutral';
      }
    }

    return { ...stats, dominantSentiment };
  } catch (err) {
    console.error('[DB] Exception:', err);
    return { positive: 0, neutral: 0, negative: 0, total: 0, dominantSentiment: null };
  }
}

/**
 * Get count of recent consecutive negative messages for a user
 */
export async function getRecentNegativeCount(
  pageId: string,
  userPsid: string,
  limit: number = 10
): Promise<number> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('chat_logs')
      .select('sentiment')
      .eq('page_id', pageId)
      .eq('user_sender_id', userPsid)
      .eq('role', 'user')
      .not('sentiment', 'is', null)
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[DB] getRecentNegativeCount failed:', error.message);
      return 0;
    }

    let consecutiveNegative = 0;
    for (const row of data || []) {
      if (row.sentiment === 'negative') {
        consecutiveNegative++;
      } else {
        break;
      }
    }

    return consecutiveNegative;
  } catch (err) {
    console.warn('[DB] getRecentNegativeCount exception:', err);
    return 0;
  }
}

/**
 * Check if 'negative' sentiment is dominant in recent history
 */
export async function checkNegativeDominance(
  pageId: string,
  userPsid: string,
  limit: number
): Promise<{ isDominant: boolean; stats: { positive: number; neutral: number; negative: number; total: number } }> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('chat_logs')
      .select('sentiment')
      .eq('page_id', pageId)
      .eq('user_sender_id', userPsid)
      .eq('role', 'user')
      .not('sentiment', 'is', null)
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[DB] checkNegativeDominance failed:', error.message);
      return { isDominant: false, stats: { positive: 0, neutral: 0, negative: 0, total: 0 } };
    }

    const stats = { positive: 0, neutral: 0, negative: 0, total: 0 };

    (data || []).forEach(row => {
      stats.total++;
      if (row.sentiment === 'positive') stats.positive++;
      else if (row.sentiment === 'neutral') stats.neutral++;
      else if (row.sentiment === 'negative') stats.negative++;
    });

    const isDominant =
      stats.total > 0 &&
      stats.negative > stats.positive &&
      stats.negative > stats.neutral;

    return { isDominant, stats };
  } catch (err) {
    console.warn('[DB] checkNegativeDominance exception:', err);
    return { isDominant: false, stats: { positive: 0, neutral: 0, negative: 0, total: 0 } };
  }
}
