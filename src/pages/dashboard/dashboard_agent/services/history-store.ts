/**
 * History Store — Supabase CRUD for Dashboard Agent Logs
 *
 * Handles loading, saving, and cleaning conversation history
 * from the `dashboard_agent_logs` table.
 */

import { supabase } from '../../../../supabase';
import type {
  DashboardAgentLog,
  DashboardAgentLogInsert,
} from '../../../../supabase/types/dashboard_agent_log.types';
import type { AgentMessage } from '../types';
import { AGENT_CONFIG } from '../types';

// ═══════════════════════════════════════════════════════════════
// ROW <-> MESSAGE CONVERTERS
// ═══════════════════════════════════════════════════════════════

/** Convert a Supabase row into an AgentMessage */
function rowToMessage(row: DashboardAgentLog): AgentMessage {
  // Detect if media_urls contains JSON objects (new MediaAttachment format)
  // or plain strings (legacy blob: URL format)
  let mediaAttachments: import('../types').MediaAttachment[] | undefined;
  let mediaUrls: string[] | undefined;

  if (row.media_urls && row.media_urls.length > 0) {
    const first = row.media_urls[0];
    // New format stores JSON strings like '{"url":"data:...","mimeType":"image/png",...}'
    if (first.startsWith('{')) {
      try {
        mediaAttachments = row.media_urls.map((s) => JSON.parse(s));
      } catch {
        // Fallback to legacy if JSON parse fails
        mediaUrls = row.media_urls;
      }
    } else {
      mediaUrls = row.media_urls;
    }
  }

  // Restore contentBlocks from metadata if persisted
  // This preserves the interleaved text → tool_group rendering on reload
  let contentBlocks: import('../types').ContentBlock[] | undefined;
  if (row.metadata && (row.metadata as any).__contentBlocks) {
    try {
      contentBlocks = (row.metadata as any).__contentBlocks;
    } catch {
      // Silently ignore corrupt metadata
    }
  }

  // Restore flat toolCalls from metadata as a fallback rendering path
  let toolCalls: import('../types').AgentToolCall[] | undefined;
  if (row.metadata && (row.metadata as any).__toolCalls) {
    try {
      toolCalls = (row.metadata as any).__toolCalls;
    } catch {
      // Silently ignore corrupt metadata
    }
  }

  // Restore skills with full content if persisted in metadata
  let skillsUsed: { name: string; content: string; description?: string }[] | undefined;
  if (row.metadata && (row.metadata as any).__skills) {
    try {
      skillsUsed = (row.metadata as any).__skills;
    } catch {
      // Silently ignore corrupt metadata
    }
  } else if (row.skills_used && row.skills_used.length > 0) {
    // Fallback for older messages
    skillsUsed = row.skills_used.map((name) => ({ name, content: 'Skill content not persisted in older messages.' }));
  }

  return {
    id: row.id,
    role: row.role,
    content: row.content,
    mediaUrls,
    mediaAttachments,
    toolsUsed: row.tools_used ? row.tools_used.split(',') : undefined,
    skillsUsed,
    toolCalls,
    contentBlocks,
    metadata: row.metadata,
    createdAt: row.created_at,
  };
}

/** Convert an AgentMessage into a Supabase insert payload */
function messageToRow(
  message: AgentMessage,
  profileId: string,
  pageId: string | null
): DashboardAgentLogInsert {
  // Serialize mediaAttachments as JSON strings into media_urls column
  // This preserves mimeType, fileName, fileType metadata alongside the data URI
  let mediaUrlsForDb: string[] | null = null;

  if (message.mediaAttachments && message.mediaAttachments.length > 0) {
    mediaUrlsForDb = message.mediaAttachments.map((att) => JSON.stringify(att));
  } else if (message.mediaUrls && message.mediaUrls.length > 0) {
    mediaUrlsForDb = message.mediaUrls;
  }

  // Persist contentBlocks inside metadata JSONB so the interleaved
  // text → tool_group rendering survives page reloads and DB round-trips.
  const metadata: Record<string, unknown> = { ...(message.metadata ?? {}) };
  if (message.contentBlocks && message.contentBlocks.length > 0) {
    metadata.__contentBlocks = message.contentBlocks;
  }
  // Also persist flat toolCalls as a fallback rendering path
  if (message.toolCalls && message.toolCalls.length > 0) {
    metadata.__toolCalls = message.toolCalls;
  }
  // Persist full skill objects (including content) to metadata,
  // while saving only names to skills_used for DB column compatibility
  if (message.skillsUsed && message.skillsUsed.length > 0) {
    // SECURITY/PERFORMANCE: Nullify the massive 'content' string to prevent Database bloat
    metadata.__skills = message.skillsUsed.map(s => ({
      name: s.name,
      description: s.description,
      content: '' // Force empty to save DB space
    }));
  }

  return {
    id: message.id,
    profile_id: profileId,
    page_id: pageId,
    role: message.role,
    content: message.content,
    media_urls: mediaUrlsForDb,
    tools_used: message.toolsUsed?.join(',') ?? null,
    skills_used: message.skillsUsed && message.skillsUsed.length > 0 ? message.skillsUsed.map(s => s.name) : null,
    metadata,
  };
}

// ═══════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════

/**
 * Load recent conversation history for a user+page combo.
 * Returns most recent messages (oldest first for chronological display).
 */
export async function loadHistory(
  profileId: string,
  pageId: string | null,
  limit: number = AGENT_CONFIG.historyLimit * 2
): Promise<AgentMessage[]> {
  let query = supabase
    .from('dashboard_agent_logs')
    .select('*')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (pageId) {
    query = query.eq('page_id', pageId);
  } else {
    query = query.is('page_id', null);
  }

  const { data, error } = await query;

  if (error) {
    console.error('[HistoryStore] Failed to load history:', error.message);
    return [];
  }

  // Reverse to get chronological order (oldest first)
  return (data as DashboardAgentLog[]).reverse().map(rowToMessage);
}

/**
 * Save a single message to the database.
 */
export async function saveMessage(
  message: AgentMessage,
  profileId: string,
  pageId: string | null
): Promise<boolean> {
  const row = messageToRow(message, profileId, pageId);

  // Use upsert (on conflict update) so re-persisting during ask_user flow
  // doesn't fail — the message is first saved when the question is shown,
  // then updated when the user answers and finalization completes.
  // @ts-ignore: bypass strict Supabase generic inference
  const { error } = await supabase
    .from('dashboard_agent_logs')
    .upsert(row as any, { onConflict: 'id' });

  if (error) {
    console.error('[HistoryStore] Failed to save message:', error.message);
    return false;
  }

  return true;
}

/**
 * Save multiple messages in a batch (e.g., user + assistant pair).
 */
export async function saveMessages(
  messages: AgentMessage[],
  profileId: string,
  pageId: string | null
): Promise<boolean> {
  if (messages.length === 0) return true;

  const rows = messages.map((m) => messageToRow(m, profileId, pageId));

  // @ts-ignore: bypass strict Supabase generic inference
  const { error } = await supabase
    .from('dashboard_agent_logs')
    .insert(rows as any);

  if (error) {
    console.error('[HistoryStore] Failed to save messages:', error.message);
    return false;
  }

  return true;
}

/**
 * Clear all history for a user+page combo.
 */
export async function clearHistory(
  profileId: string,
  pageId: string | null
): Promise<boolean> {
  let query = supabase
    .from('dashboard_agent_logs')
    .delete()
    .eq('profile_id', profileId);

  if (pageId) {
    query = query.eq('page_id', pageId);
  } else {
    query = query.is('page_id', null);
  }

  const { error } = await query;

  if (error) {
    console.error('[HistoryStore] Failed to clear history:', error.message);
    return false;
  }

  return true;
}

/**
 * Prune old messages — keep only the most recent N per user+page.
 * Called after saving new messages to keep the table lean.
 */
export async function pruneOldMessages(
  profileId: string,
  pageId: string | null,
  keepCount = AGENT_CONFIG.historyLimit * 2
): Promise<void> {
  // Fetch IDs of messages beyond the keep limit
  let query = supabase
    .from('dashboard_agent_logs')
    .select('id')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false })
    .range(keepCount, keepCount + 200); // Batch of old ones

  if (pageId) {
    query = query.eq('page_id', pageId);
  } else {
    query = query.is('page_id', null);
  }

  const { data, error: selectError } = await query;

  if (selectError) {
    console.error('[HistoryStore] Prune select failed:', selectError.message);
    return;
  }

  if (!data || data.length === 0) return;

  const idsToDelete = data.map((row: { id: string }) => row.id);

  const { error } = await supabase
    .from('dashboard_agent_logs')
    .delete()
    .in('id', idsToDelete);

  if (error) {
    console.error('[HistoryStore] Prune failed:', error.message);
  }
}
