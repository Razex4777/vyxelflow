/**
 * Chat Logs Mutation Operations (save, update, cleanup)
 */

import { getSupabaseClient } from './client.js';
import type { ChatLogInsert } from './types/index.js';

export async function saveChatMessage(log: ChatLogInsert): Promise<boolean> {
  try {
    const { error } = await getSupabaseClient()
      .from('chat_logs')
      .insert(log);

    if (error) {
      console.error('[DB] Save failed:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[DB] Exception:', err);
    return false;
  }
}

/**
 * Save chat message with sentiment (for user messages)
 */
export async function saveChatMessageWithSentiment(
  log: ChatLogInsert,
  sentiment: 'positive' | 'neutral' | 'negative' | null
): Promise<boolean> {
  try {
    const { error } = await getSupabaseClient()
      .from('chat_logs')
      .insert({ ...log, sentiment });

    if (error) {
      console.error('[DB] Save with sentiment failed:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[DB] Exception:', err);
    return false;
  }
}

/**
 * Update a chat log with user reaction
 */
export async function updateMessageReaction(messageId: string, reaction: string | null): Promise<boolean> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('chat_logs')
      .update({ user_reaction: reaction })
      .eq('message_id', messageId)
      .select('id');

    if (error) {
      console.error('[DB] updateMessageReaction failed:', error.message);
      return false;
    }

    if (!data || data.length === 0) {
      console.warn(`[DB] updateMessageReaction: No message found with message_id ${messageId}`);
      return false;
    }

    console.log(`[DB] Reaction ${reaction ? `set to ${reaction}` : 'removed'} for message ${messageId}`);
    return true;
  } catch (err) {
    console.error('[DB] updateMessageReaction exception:', err);
    return false;
  }
}

/**
 * Cleanup old chat messages beyond the limit (FIFO)
 */
export async function cleanupOldMessages(pageId: string, senderId: string, limit: number): Promise<void> {
  try {
    const { error } = await getSupabaseClient().rpc('cleanup_old_chat_messages', {
      p_page_id: pageId,
      p_sender_id: senderId,
      p_limit: limit
    });

    if (error) {
      console.error('[DB] cleanupOldMessages RPC failed:', error.message);
      const isMissingFunction =
        error.code === '42883' ||
        error.code === 'PGRST202' ||
        error.message?.toLowerCase().includes('function');

      if (isMissingFunction) {
        console.log('[DB] RPC function not found, using fallback cleanup');
        await cleanupOldMessagesFallback(pageId, senderId, limit);
        return;
      }
      throw new Error(`cleanupOldMessages RPC error: ${error.message}`);
    }
  } catch (err) {
    console.error('[DB] cleanupOldMessages exception:', err);
    throw err;
  }
}

async function cleanupOldMessagesFallback(pageId: string, senderId: string, limit: number): Promise<void> {
  const { count, error: countError } = await getSupabaseClient()
    .from('chat_logs')
    .select('*', { count: 'exact', head: true })
    .eq('page_id', pageId)
    .eq('user_sender_id', senderId);

  if (countError || count === null) return;
  if (count <= limit) return;

  const toDelete = count - limit;
  const { data: oldMessages, error: selectError } = await getSupabaseClient()
    .from('chat_logs')
    .select('id')
    .eq('page_id', pageId)
    .eq('user_sender_id', senderId)
    .order('timestamp', { ascending: true })
    .limit(toDelete);

  if (selectError || !oldMessages?.length) return;

  const idsToDelete = oldMessages.map(m => m.id);
  await getSupabaseClient()
    .from('chat_logs')
    .delete()
    .in('id', idsToDelete);

  console.log(`[DB] Cleaned up ${toDelete} old messages`);
}

/**
 * Delete all chat history for a specific user on a page
 * Also cleans up associated storage files (generated images, inputs)
 */
export async function deleteUserChatHistory(pageId: string, userPsid: string): Promise<number> {
  try {
    const client = getSupabaseClient();

    // 1. Delete chat logs from database
    const { data, error } = await client
      .from('chat_logs')
      .delete()
      .eq('page_id', pageId)
      .eq('user_sender_id', userPsid)
      .select('id');

    if (error) {
      console.error('[DB] deleteUserChatHistory chat_logs failed:', error.message);
    }

    const deletedCount = data?.length || 0;
    console.log(`[DB] 🗑️ Deleted ${deletedCount} chat messages for user ${userPsid}`);

    // 2. Delete pending tool approvals
    try {
      const { error: approvalErr } = await client
        .from('tool_approval_queue')
        .delete()
        .eq('page_id', pageId)
        .eq('sender_psid', userPsid);
      if (approvalErr) {
        console.warn('[DB] Failed to delete tool_approval_queue:', approvalErr.message);
      } else {
        console.log('[DB] ✅ Deleted tool_approval_queue for user');
      }
    } catch (e) {
      console.warn('[DB] Tool approval queue cleanup exception:', e);
    }

    // 3. Remove user from urgence handovers (protocols.urgence.active_handovers)
    try {
      const { data: protoRow } = await client
        .from('protocols')
        .select('urgence')
        .eq('page_id', pageId)
        .single();

      const urgence = (protoRow as any)?.urgence || {};
      const handovers: Record<string, unknown> = urgence.active_handovers || {};

      if (handovers[userPsid]) {
        const { [userPsid]: _removed, ...rest } = handovers;
        const { error: protoErr } = await client
          .from('protocols')
          .update({ urgence: { ...urgence, active_handovers: rest } } as any)
          .eq('page_id', pageId);
        if (protoErr) {
          console.warn('[DB] Failed to remove urgency handover:', protoErr.message);
        } else {
          console.log('[DB] ✅ Removed urgency handover for user');
        }
      }
    } catch (e) {
      console.warn('[DB] Urgence cleanup exception:', e);
    }

    // 4. Delete voice persona if table exists
    try {
      await client
        .from('voice_personas')
        .delete()
        .eq('page_id', pageId)
        .eq('psid', userPsid);
    } catch (e) {
      // non-fatal
    }

    // 5. Delete knowledge gaps tickets for this user
    try {
      await client
        .from('knowledge_gaps')
        .delete()
        .eq('page_id', pageId)
        .eq('psid', userPsid);
    } catch (e) {
      // non-fatal
    }

    // 6. REMOVE user profile from facebook_page_insights.messenger_users JSONB array.
    //    The sidebar is built SOLELY from this array, so this is THE step that
    //    makes the contact disappear. Uses the atomic remove_messenger_user_atomic
    //    RPC (single UPDATE, no read-modify-write) instead of the old
    //    SELECT→filter-in-JS→UPDATE, which raced the tr_upsert_messenger_user_insight
    //    trigger and left ghost "No messages yet" contacts behind.
    try {
      const { data: removed, error: rpcErr } = await client.rpc('remove_messenger_user_atomic', {
        p_page_id: pageId,
        p_psid: userPsid,
      });
      if (rpcErr) {
        console.error('[DB] remove_messenger_user_atomic failed:', rpcErr.message);
      } else {
        console.log(`[DB] ✅ Removed ${removed ?? 0} entry from messenger_users for ${userPsid}`);
      }
    } catch (e) {
      console.warn('[DB] messenger_users cleanup exception:', e);
    }

    // 7. Clean up storage files for this user (fire and forget)
    deleteUserStorageFiles(client, userPsid).catch(err => {
      console.warn('[DB] Storage cleanup failed (non-blocking):', err);
    });

    return deletedCount;
  } catch (err) {
    console.error('[DB] deleteUserChatHistory exception:', err);
    return 0;
  }
}

/**
 * Delete all storage files for a user (generated images + inputs)
 * Bucket: ai-images, Paths: generated/{userId}/, inputs/{userId}/
 */
async function deleteUserStorageFiles(client: ReturnType<typeof getSupabaseClient>, userId: string): Promise<void> {
  const bucket = 'ai-images';
  const folders = [`generated/${userId}`, `inputs/${userId}`];

  for (const folder of folders) {
    try {
      let allFilePaths: string[] = [];
      let hasMore = true;
      let offset = 0;
      const limit = 100;

      while (hasMore) {
        const { data: files, error: listError } = await client.storage
          .from(bucket)
          .list(folder, {
            limit,
            offset,
            sortBy: { column: 'name', order: 'asc' }
          });

        if (listError) {
          console.warn(`[Storage] Failed to list ${folder} at offset ${offset}:`, listError.message);
          hasMore = false;
          continue;
        }

        if (!files || files.length === 0) {
          hasMore = false;
          continue;
        }

        // Build full paths and accumulate
        const paths = files.map(f => `${folder}/${f.name}`);
        allFilePaths = [...allFilePaths, ...paths];

        if (files.length < limit) {
          hasMore = false;
        } else {
          offset += limit;
        }
      }

      if (allFilePaths.length === 0) {
        continue;
      }

      // Delete all collected files in one go
      const { error: deleteError } = await client.storage
        .from(bucket)
        .remove(allFilePaths);

      if (deleteError) {
        console.warn(`[Storage] Failed to delete files in ${folder}:`, deleteError.message);
      } else {
        console.log(`[Storage] 🗑️ Deleted ${allFilePaths.length} files from ${folder}`);
      }
    } catch (err) {
      console.warn(`[Storage] Exception cleaning ${folder}:`, err);
    }
  }
}
