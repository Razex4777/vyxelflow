/**
 * useConversationSessions — Loads ALL agent history and groups into sessions
 *
 * A "session" is a cluster of messages separated by a 30-minute silence gap.
 * Computes per-session and global stats for the Conversation History Browser.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { usePage } from '../../../../global/contexts/PageContext';
import { supabase } from '../../../../supabase/core/client';
import { loadHistory } from '../services/history-store';
import type { AgentMessage } from '../types';

// ═══════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════

/** 30 minutes of silence = new session */
const SESSION_GAP_MS = 30 * 60 * 1000;
/** Max messages to fetch for the history browser */
const HISTORY_BROWSER_LIMIT = 500;

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface ConversationSession {
  id: string;
  startedAt: string;
  endedAt: string;
  messages: AgentMessage[];
  messageCount: number;
  userMessageCount: number;
  assistantMessageCount: number;
  toolsUsed: string[];
  toolCallCount: number;
  skillsUsed: string[];
  skillCallCount: number;
  durationMs: number;
  /** First user message text (truncated) */
  preview: string;
}

export interface HistoryStatsData {
  totalSessions: number;
  totalMessages: number;
  totalToolCalls: number;
  uniqueToolsUsed: number;
  avgSessionDurationMs: number;
  avgMessagesPerSession: number;
  longestSessionMs: number;
  totalUserMessages: number;
  totalAssistantMessages: number;
  /** Total skill activations across all messages */
  totalSkillActivations: number;
  /** Number of distinct skills used */
  uniqueSkillsUsed: number;
  /** Top skill names (up to 5) sorted by frequency */
  topSkillNames: string[];
  /** Total tokens consumed by the dashboard agent (from token_usage table) */
  totalTokensConsumed: number;
  /** Input tokens portion */
  inputTokensConsumed: number;
  /** Output tokens portion */
  outputTokensConsumed: number;
}

export type DateGroup = 'Today' | 'Yesterday' | 'This Week' | 'Older';

export interface GroupedSessions {
  label: DateGroup;
  sessions: ConversationSession[];
}

export interface UseConversationSessionsReturn {
  sessions: ConversationSession[];
  groupedSessions: GroupedSessions[];
  stats: HistoryStatsData;
  isLoading: boolean;
  error: string | null;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  reload: () => Promise<void>;
}

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function isSameDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

export function getDateGroup(dateStr: string): DateGroup {
  const date = new Date(dateStr);
  const now = new Date();

  if (isSameDay(date, now)) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(date, yesterday)) return 'Yesterday';

  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  if (date > weekAgo) return 'This Week';

  return 'Older';
}

export function formatDuration(ms: number): string {
  if (ms < 60_000) return '< 1m';
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMins = minutes % 60;
  return remainingMins > 0 ? `${hours}h ${remainingMins}m` : `${hours}h`;
}

export function formatTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildSession(messages: AgentMessage[]): ConversationSession {
  const start = new Date(messages[0].createdAt).getTime();
  const end = new Date(messages[messages.length - 1].createdAt).getTime();

  const allTools = messages.flatMap((m) => m.toolsUsed || []).filter(Boolean);
  const allSkills = messages.flatMap((m) => {
    if (!m.skillsUsed) return [];
    return m.skillsUsed.map(s => {
      if (!s) return null;
      if (typeof s === 'string') return s;
      if (typeof s === 'object' && 'name' in s) return (s as any).name;
      return null;
    }).filter(Boolean);
  });
  const firstUserMsg = messages.find((m) => m.role === 'user');

  return {
    id: messages[0].id,
    startedAt: messages[0].createdAt,
    endedAt: messages[messages.length - 1].createdAt,
    messages,
    messageCount: messages.length,
    userMessageCount: messages.filter((m) => m.role === 'user').length,
    assistantMessageCount: messages.filter((m) => m.role === 'assistant').length,
    toolsUsed: [...new Set(allTools)],
    toolCallCount: allTools.length,
    skillsUsed: [...new Set(allSkills)],
    skillCallCount: allSkills.length,
    durationMs: end - start,
    preview: firstUserMsg?.content?.slice(0, 120) || 'No message',
  };
}

function groupMessagesIntoSessions(messages: AgentMessage[]): ConversationSession[] {
  if (messages.length === 0) return [];

  const sorted = [...messages].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const sessions: ConversationSession[] = [];
  let currentBatch: AgentMessage[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prevTime = new Date(sorted[i - 1].createdAt).getTime();
    const currTime = new Date(sorted[i].createdAt).getTime();

    if (currTime - prevTime > SESSION_GAP_MS) {
      sessions.push(buildSession(currentBatch));
      currentBatch = [sorted[i]];
    } else {
      currentBatch.push(sorted[i]);
    }
  }

  if (currentBatch.length > 0) {
    sessions.push(buildSession(currentBatch));
  }

  // Newest first
  return sessions.reverse();
}

function computeStats(
  sessions: ConversationSession[],
  tokenData?: { total: number; input: number; output: number }
): HistoryStatsData {
  const tokens = tokenData || { total: 0, input: 0, output: 0 };

  if (sessions.length === 0) {
    return {
      totalSessions: 0,
      totalMessages: 0,
      totalToolCalls: 0,
      uniqueToolsUsed: 0,
      avgSessionDurationMs: 0,
      avgMessagesPerSession: 0,
      longestSessionMs: 0,
      totalUserMessages: 0,
      totalAssistantMessages: 0,
      totalSkillActivations: 0,
      uniqueSkillsUsed: 0,
      topSkillNames: [],
      totalTokensConsumed: tokens.total,
      inputTokensConsumed: tokens.input,
      outputTokensConsumed: tokens.output,
    };
  }

  const totalMessages = sessions.reduce((s, sess) => s + sess.messageCount, 0);
  const allTools = sessions.flatMap((s) => s.toolsUsed);
  const totalToolCalls = sessions.reduce((s, sess) => s + sess.toolCallCount, 0);
  const totalDuration = sessions.reduce((s, sess) => s + sess.durationMs, 0);

  // Skill stats: count total activations and find top skills by frequency
  const allSkillNames = sessions.flatMap((s) => s.skillsUsed);
  const totalSkillActivations = sessions.reduce((s, sess) => s + sess.skillCallCount, 0);
  const skillFrequency: Record<string, number> = {};
  for (const name of allSkillNames) {
    skillFrequency[name] = (skillFrequency[name] || 0) + 1;
  }
  const topSkillNames = Object.entries(skillFrequency)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name]) => name);

  return {
    totalSessions: sessions.length,
    totalMessages,
    totalToolCalls,
    uniqueToolsUsed: new Set(allTools).size,
    avgSessionDurationMs: totalDuration / sessions.length,
    avgMessagesPerSession: Math.round((totalMessages / sessions.length) * 10) / 10,
    longestSessionMs: Math.max(...sessions.map((s) => s.durationMs)),
    totalUserMessages: sessions.reduce((s, sess) => s + sess.userMessageCount, 0),
    totalAssistantMessages: sessions.reduce((s, sess) => s + sess.assistantMessageCount, 0),
    totalSkillActivations,
    uniqueSkillsUsed: new Set(allSkillNames).size,
    topSkillNames,
    totalTokensConsumed: tokens.total,
    inputTokensConsumed: tokens.input,
    outputTokensConsumed: tokens.output,
  };
}

function groupByDate(sessions: ConversationSession[]): GroupedSessions[] {
  const groups: Record<DateGroup, ConversationSession[]> = {
    Today: [],
    Yesterday: [],
    'This Week': [],
    Older: [],
  };

  for (const session of sessions) {
    const group = getDateGroup(session.startedAt);
    groups[group].push(session);
  }

  const order: DateGroup[] = ['Today', 'Yesterday', 'This Week', 'Older'];
  return order
    .filter((label) => groups[label].length > 0)
    .map((label) => ({ label, sessions: groups[label] }));
}

/** Extract user ID from Supabase local cache (synchronous) */
function getCachedUserId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed?.user?.id) return parsed.user.id;
      }
    }
  } catch { /* ignore */ }
  return null;
}

// ═══════════════════════════════════════════════════════════════
// HOOK
// ═══════════════════════════════════════════════════════════════

const sessionCache: Record<string, ConversationSession[]> = {};
const sessionLoadedPaths: Record<string, boolean> = {};
const globalTokenData = { total: 0, input: 0, output: 0 };
let tokenDataLoaded = false;

export function useConversationSessions(): UseConversationSessionsReturn {
  const [profileId] = useState<string | null>(() => getCachedUserId());
  const { selectedPageId } = usePage();
  const cacheKey = `${profileId}_${selectedPageId || 'global'}`;

  const [allSessions, setAllSessions] = useState<ConversationSession[]>(sessionCache[cacheKey] || []);
  const [isLoading, setIsLoading] = useState(!sessionLoadedPaths[cacheKey]);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [tokenData, setTokenData] = useState<{ total: number; input: number; output: number }>(globalTokenData);

  /** Fetch token usage from the token_usage table (dashboard_agent source only) */
  const fetchTokenUsage = useCallback(async () => {
    if (!profileId) return;
    try {
      const { data, error: tokenErr } = await supabase
        .from('token_usage')
        .select('input_tokens, output_tokens, total_tokens')
        .eq('user_id', profileId)
        .eq('source', 'dashboard_agent');

      if (tokenErr) {
        console.warn('[useConversationSessions] Token usage fetch failed:', tokenErr.message);
        return;
      }

      const rows = (data as { input_tokens: number; output_tokens: number; total_tokens: number }[]) || [];
      const totals = rows.reduce(
        (acc, r) => ({
          total: acc.total + (r.total_tokens || 0),
          input: acc.input + (r.input_tokens || 0),
          output: acc.output + (r.output_tokens || 0),
        }),
        { total: 0, input: 0, output: 0 }
      );
      
      globalTokenData.total = totals.total;
      globalTokenData.input = totals.input;
      globalTokenData.output = totals.output;
      tokenDataLoaded = true;
      
      setTokenData(totals);
    } catch (err) {
      console.warn('[useConversationSessions] Token usage error:', err);
    }
  }, [profileId]);

  const fetchSessions = useCallback(async () => {
    if (!profileId) {
      setAllSessions([]);
      setIsLoading(false);
      return;
    }

    if (!sessionLoadedPaths[cacheKey]) {
      setIsLoading(true);
    }
    setError(null);

    try {
      const messages = await loadHistory(profileId, selectedPageId, HISTORY_BROWSER_LIMIT);
      const sessions = groupMessagesIntoSessions(messages);
      
      sessionCache[cacheKey] = sessions;
      sessionLoadedPaths[cacheKey] = true;
      
      setAllSessions(sessions);
    } catch (err) {
      console.error('[useConversationSessions] Failed to load:', err);
      setError('Failed to load conversation history');
      setAllSessions([]);
    } finally {
      setIsLoading(false);
    }
  }, [profileId, selectedPageId]);

  // Auto-fetch on mount and when context changes
  useEffect(() => {
    fetchSessions();
    fetchTokenUsage();
  }, [fetchSessions, fetchTokenUsage]);

  // ── Supabase Realtime — auto-refresh when new messages arrive ──
  const fetchSessionsRef = useRef(fetchSessions);
  fetchSessionsRef.current = fetchSessions;
  const fetchTokenUsageRef = useRef(fetchTokenUsage);
  fetchTokenUsageRef.current = fetchTokenUsage;
  const profileIdRef = useRef(profileId);

  // Keep ref updated
  useEffect(() => {
    profileIdRef.current = profileId;
  }, [profileId]);

  useEffect(() => {
    // Get user ID reliably from Supabase auth
    const setupRealtime = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const userId = user?.id || profileIdRef.current;
      if (!userId) return;

      const channelName = `history_browser_${userId}_${selectedPageId || 'global'}`;
      const channel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'dashboard_agent_logs',
            filter: `profile_id=eq.${userId}`,
          },
          (payload) => {
            const recPageId = payload.new
              ? (payload.new as Record<string, unknown>).page_id
              : (payload.old as Record<string, unknown>).page_id;
            if (selectedPageId && recPageId !== selectedPageId) return;
            if (!selectedPageId && recPageId) return;

            fetchSessionsRef.current();
            fetchTokenUsageRef.current();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'token_usage',
            filter: `user_id=eq.${userId}`,
          },
          () => {
            fetchTokenUsageRef.current();
          }
        )
        .subscribe();

      return () => { supabase.removeChannel(channel); };
    };

    const cleanupPromise = setupRealtime();

    return () => {
      cleanupPromise.then(cleanup => cleanup?.());
    };
  }, [selectedPageId]); // Re-run when selectedPageId changes

  // Filter sessions by search query
  const filteredSessions = useMemo(() => {
    if (!searchQuery.trim()) return allSessions;

    const q = searchQuery.toLowerCase();
    return allSessions.filter((session) => {
      // Search in preview text
      if (session.preview.toLowerCase().includes(q)) return true;
      // Search in all message contents
      return session.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [allSessions, searchQuery]);

  // Group filtered sessions by date
  const groupedSessions = useMemo(() => {
    return groupByDate(filteredSessions);
  }, [filteredSessions]);

  // Stats computed from ALL sessions (not filtered) + live token data
  const stats = useMemo(() => computeStats(allSessions, tokenData), [allSessions, tokenData]);

  return {
    sessions: filteredSessions,
    groupedSessions,
    stats,
    isLoading,
    error,
    searchQuery,
    setSearchQuery,
    reload: fetchSessions,
  };
}
