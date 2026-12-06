/**
 * Context Fetcher — Supabase Queries for Enriched Agent Context
 *
 * Queries Supabase tables to build a rich context for the dashboard AI agent.
 * 
 * REMOVED (now served by built-in tools):
 * - Chatbot settings → vyxel_manage_chatbot
 * - Protocols config → vyxel_toggle_protocol (action: "list")
 * - MCP provider list → vyxel_list_providers
 *
 * KEPT:
 * - Analytics (Layer 6 — unique data in system prompt)
 * - Activity (Layer 7 — recent conversations, notifications, blacklist)
 * - Custom prompt (Layer 9 — minimal fetch for system prompt injection)
 */

import { supabase } from '../../../../supabase/core/client';
import type {
  EnrichedContext,
  AnalyticsContext,
  ActivityContext,
  RecentConversationUser,
  RecentNotification,
  BlacklistedUserSummary,
  CustomPromptContext,
  ConversationThread,
  ConversationMessage,
} from '../types';

// ═══════════════════════════════════════════════════════════════
// INDIVIDUAL FETCHERS
// ═══════════════════════════════════════════════════════════════

/**
 * Fetch custom prompt + language/style/temperature from chatbot_settings.
 * These are injected into the system prompt for dashboard agent alignment
 * with the Messenger agent's personality behavior.
 */
async function fetchCustomPrompt(pageId: string): Promise<CustomPromptContext | null> {
  try {
    const { data, error } = await supabase
      .from('chatbot_settings' as any)
      .select('system_prompt_custom, is_custom_prompt_enabled, preferred_language, conversation_style, temperature')
      .eq('page_id', pageId)
      .single() as any;

    if (error || !data) return null;

    return {
      text: data.system_prompt_custom ?? null,
      enabled: data.is_custom_prompt_enabled ?? false,
      preferredLanguage: data.preferred_language ?? undefined,
      conversationStyle: data.conversation_style ?? undefined,
      temperature: data.temperature ?? undefined,
    };
  } catch {
    return null;
  }
}
async function fetchLiveVoice(pageId: string): Promise<string | undefined> {
  try {
    const { data, error } = await supabase
      .from('protocols')
      .select('config')
      .eq('page_id', pageId)
      .eq('protocol_type', 'engagement')
      .single() as any;

    if (error || !data || !data.config) return undefined;

    // Config should have tts_voice property
    return data.config.tts_voice as string | undefined;
  } catch (err) {
    console.warn('[context-fetcher] Failed to fetch live voice from protocols:', err);
    return undefined;
  }
}

async function fetchAnalytics(pageId: string): Promise<AnalyticsContext | null> {
  try {
    const { data, error } = await supabase
      .from('facebook_page_insights' as any)
      .select('*')
      .eq('page_id', pageId)
      .single() as any;

    if (error || !data) return null;

    return {
      totalAiMessages: data.total_ai_messages ?? 0,
      uniqueUsersCount: data.unique_users_count ?? 0,
      sentimentPositive: data.sentiment_positive ?? 0,
      sentimentNeutral: data.sentiment_neutral ?? 0,
      sentimentNegative: data.sentiment_negative ?? 0,
      topicsDistribution: data.topics_distribution ?? {},
      protocolUtilization: data.protocol_utilization ?? {},
      protocolUrgence: data.protocol_urgence ?? 0,
      protocolAntiSpam: data.protocol_anti_spam ?? 0,
    };
  } catch (err) {
    console.warn('[context-fetcher] Failed to fetch analytics:', err);
    return null;
  }
}

async function fetchActivity(pageId: string, userId: string): Promise<ActivityContext | null> {
  try {
    // Phase 1: Run conversations, notifications, and blacklisted in parallel
    const [conversationsResult, notificationsResult, blacklistedResult] = await Promise.all([
      fetchRecentConversations(pageId),
      fetchRecentNotifications(userId, pageId),
      fetchBlacklistedUsers(pageId),
    ]);

    // Phase 2: Fetch full conversation threads for the 3 recent users
    // (needs PSIDs from phase 1, so runs sequentially after it)
    const conversationThreads = await fetchConversationThreads(pageId, conversationsResult);

    return {
      recentConversations: conversationsResult,
      conversationThreads,
      unreadNotificationsCount: notificationsResult.unreadCount,
      recentNotifications: notificationsResult.notifications,
      blacklistedUsers: blacklistedResult,
    };
  } catch (err) {
    console.warn('[context-fetcher] Failed to fetch activity:', err);
    return null;
  }
}

async function fetchRecentConversations(pageId: string): Promise<RecentConversationUser[]> {
  try {
    // Run chat_logs + messenger_users lookup in parallel
    const [chatResult, insightsResult] = await Promise.all([
      supabase
        .from('chat_logs' as any)
        .select('user_sender_id, message, timestamp, sentiment')
        .eq('page_id', pageId)
        .eq('role', 'user')
        .order('timestamp', { ascending: false })
        .limit(50) as any,
      // messenger_users in facebook_page_insights maps PSIDs → names
      supabase
        .from('facebook_page_insights' as any)
        .select('messenger_users')
        .eq('page_id', pageId)
        .single() as any,
    ]);

    const chatData = chatResult.data;
    if (chatResult.error || !chatData || chatData.length === 0) return [];

    // Build PSID → name map from messenger_users
    const psidNameMap = new Map<string, string>();
    const messengerUsers = insightsResult.data?.messenger_users;
    if (Array.isArray(messengerUsers)) {
      for (const user of messengerUsers) {
        if (user.psid && user.name) {
          psidNameMap.set(String(user.psid), String(user.name));
        }
      }
    }

    // Group by user_sender_id, take the 3 most recent distinct users
    const userMap = new Map<string, {
      lastMessage: string;
      lastTimestamp: string;
      messageCount: number;
    }>();

    for (const row of chatData as any[]) {
      if (userMap.size >= 3 && !userMap.has(row.user_sender_id)) continue;

      const existing = userMap.get(row.user_sender_id);
      if (existing) {
        existing.messageCount++;
      } else {
        userMap.set(row.user_sender_id, {
          lastMessage: row.message?.substring(0, 200) ?? '',
          lastTimestamp: row.timestamp,
          messageCount: 1,
        });
      }
    }

    return Array.from(userMap.entries()).map(([psid, info]) => ({
      userPsid: psid,
      userName: psidNameMap.get(psid) ?? null,
      lastMessage: info.lastMessage,
      lastTimestamp: info.lastTimestamp,
      messageCount: info.messageCount,
    }));
  } catch {
    return [];
  }
}

/**
 * Fetch full conversation threads for the last 3 recent users.
 * Returns both user AND assistant messages (last 15 per user),
 * ordered chronologically so the agent can follow the conversation flow.
 */
async function fetchConversationThreads(
  pageId: string,
  recentUsers: RecentConversationUser[]
): Promise<ConversationThread[]> {
  if (recentUsers.length === 0) return [];

  const psids = recentUsers.map((u) => u.userPsid);

  try {
    const { data, error } = await supabase
      .from('chat_logs' as any)
      .select('user_sender_id, message, role, timestamp, sentiment, tools_used')
      .eq('page_id', pageId)
      .in('user_sender_id', psids)
      .order('timestamp', { ascending: false })
      .limit(45) as any; // 15 msgs × 3 users max

    if (error || !data || data.length === 0) return [];

    // Group messages by user
    const userMsgMap = new Map<string, ConversationMessage[]>();
    for (const row of data as any[]) {
      const psid = row.user_sender_id;
      if (!userMsgMap.has(psid)) userMsgMap.set(psid, []);
      const msgs = userMsgMap.get(psid)!;
      if (msgs.length >= 15) continue; // Cap at 15 per user
      msgs.push({
        role: row.role,
        message: row.message?.substring(0, 300) ?? '',
        timestamp: row.timestamp,
        sentiment: row.sentiment ?? null,
        toolsUsed: row.tools_used ?? null,
      });
    }

    // Build threads in the same order as recentUsers, reverse messages to chronological
    return recentUsers
      .filter((u) => userMsgMap.has(u.userPsid))
      .map((u) => ({
        userPsid: u.userPsid,
        userName: u.userName,
        messages: userMsgMap.get(u.userPsid)!.reverse(),
      }));
  } catch {
    return [];
  }
}

async function fetchRecentNotifications(
  userId: string,
  pageId: string
): Promise<{ unreadCount: number; notifications: RecentNotification[] }> {
  try {
    const [countResult, recentResult] = await Promise.all([
      supabase
        .from('notifications' as any)
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_read', false)
        .or(`page_id.eq.${pageId},page_id.is.null`) as any,
      supabase
        .from('notifications' as any)
        .select('type, title, body, severity, created_at')
        .eq('user_id', userId)
        .or(`page_id.eq.${pageId},page_id.is.null`)
        .order('created_at', { ascending: false })
        .limit(5) as any,
    ]);

    const unreadCount = countResult.count ?? 0;
    const notifications: RecentNotification[] = ((recentResult.data ?? []) as any[]).map((n: any) => ({
      type: n.type,
      title: n.title,
      body: n.body?.substring(0, 150) ?? '',
      severity: n.severity,
      createdAt: n.created_at,
    }));

    return { unreadCount, notifications };
  } catch {
    return { unreadCount: 0, notifications: [] };
  }
}

async function fetchBlacklistedUsers(pageId: string): Promise<BlacklistedUserSummary[]> {
  try {
    const { data, error } = await supabase
      .from('blacklisted_users' as any)
      .select('user_psid, reason, created_at')
      .eq('page_id', pageId)
      .order('created_at', { ascending: false })
      .limit(10) as any;

    if (error || !data) return [];

    return (data as any[]).map((u: any) => ({
      userPsid: u.user_psid,
      reason: u.reason,
      createdAt: u.created_at,
    }));
  } catch {
    return [];
  }
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════

/**
 * Fetch all enriched context for the selected page.
 * Runs all queries in parallel for speed.
 *
 * Fetches: analytics, activity, custom prompt (minimal).
 * Removed: chatbot settings, protocols, MCP providers (now served by tools).
 */
export async function fetchEnrichedContext(
  pageId: string,
  userId: string
): Promise<EnrichedContext> {
  // ⏱️ TIMING: Track context fetching
  const tContextStart = performance.now();
  console.log(`[TIMING-CONTEXT] 📊 Fetching enriched context for page ${pageId}...`);

  const [analytics, activity, customPrompt, liveVoice] = await Promise.all([
    fetchAnalytics(pageId),
    fetchActivity(pageId, userId),
    fetchCustomPrompt(pageId),
    fetchLiveVoice(pageId),
  ]);

  const tContextEnd = performance.now();
  console.log(`[TIMING-CONTEXT] ✅ Enriched context fetched in ${(tContextEnd - tContextStart).toFixed(2)}ms`);

  return { analytics, activity, customPrompt, liveVoice };
}
