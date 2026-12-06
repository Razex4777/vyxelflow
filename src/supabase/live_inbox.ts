import { supabase } from './core/client';

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

export interface InboxUser {
    psid: string;
    name: string | null;
    first_name?: string | null;
    last_name?: string | null;
    profile_pic: string | null;
    first_seen: string;
    last_seen: string;
    message_count: number;
    locale: string | null;
    gender?: string | null;
    timezone?: number[] | null;
    platform: string;
    last_message?: string;
    last_message_time?: string;
    last_message_role?: 'user' | 'assistant';
    sentiment?: string | null;
    is_in_urgence_protocol: boolean;
    has_pending_approval: boolean;
    is_blacklisted: boolean;
}

export interface InboxMessage {
    id: string;
    page_id: string;
    user_sender_id: string;
    message: string;
    role: 'user' | 'assistant';
    timestamp: string;
    sentiment: string | null;
    message_id: string | null;
    user_reaction: string | null;
    tools_used: string | null;
    metadata: Record<string, unknown> | null;
}

export interface ToolApprovalRequest {
    id: string;
    profile_id: string;
    page_id: string;
    sender_psid: string;
    sender_name: string | null;
    tool_name: string;
    provider_name: string;
    tool_args: Record<string, unknown>;
    ai_reason: string;
    status: 'pending';
    created_at: string;
}

interface MessengerUserProfile {
    psid: string;
    name: string | null;
    first_name?: string | null;
    last_name?: string | null;
    profile_pic: string | null;
    first_seen: string;
    last_seen: string;
    message_count: number;
    locale: string | null;
    gender?: string | null;
    timezone?: number[] | null;
    platform: string;
}

// ═══════════════════════════════════════════════════════════════
// SERVICE
// ═══════════════════════════════════════════════════════════════

export const liveInboxService = {

    /**
     * Get all users for the inbox sidebar.
     * Sources: facebook_page_insights.messenger_users JSONB + chat_logs + protocols + blacklist + approvals
     */
    async getUsersForInbox(pageId: string): Promise<InboxUser[]> {

        // 1) Pull user profiles from the JSONB array in facebook_page_insights
        const { data: insightsRow } = await supabase
            .from('facebook_page_insights')
            .select('messenger_users')
            .eq('page_id', pageId)
            .single();

        const messengerUsers: MessengerUserProfile[] = (insightsRow as any)?.messenger_users || [];
        if (messengerUsers.length === 0) return [];

        // 2) Pull status data in parallel
        const [protocolsRes, blacklistRes, approvalsRes, lastMsgsRes] = await Promise.all([
            supabase.from('protocols').select('urgence').eq('page_id', pageId).single(),
            supabase.from('blacklisted_users').select('user_psid').eq('page_id', pageId),
            supabase.from('tool_approval_queue').select('sender_psid').eq('page_id', pageId).eq('status', 'pending'),
            supabase.from('chat_logs').select('user_sender_id, message, role, timestamp, sentiment').eq('page_id', pageId).order('timestamp', { ascending: false }),
        ]);

        const activeHandovers = ((protocolsRes.data as any)?.urgence?.active_handovers) || {};
        const urgencySet = new Set<string>(Object.keys(activeHandovers));
        const blacklistSet = new Set<string>((blacklistRes.data || []).map((b: any) => b.user_psid));
        const approvalSet = new Set<string>((approvalsRes.data || []).map((a: any) => a.sender_psid));

        // Build a map of last message per user_sender_id
        const lastMsgMap = new Map<string, { message: string; time: string; role: 'user' | 'assistant'; sentiment: string | null }>();
        for (const msg of (lastMsgsRes.data || []) as any[]) {
            if (!lastMsgMap.has(msg.user_sender_id)) {
                lastMsgMap.set(msg.user_sender_id, {
                    message: msg.message,
                    time: msg.timestamp,
                    role: msg.role,
                    sentiment: msg.sentiment,
                });
            }
        }

        // 3) Merge everything into InboxUser[]
        return messengerUsers
            .map((u): InboxUser => ({
                psid: u.psid,
                name: u.name,
                first_name: u.first_name || null,
                last_name: u.last_name || null,
                profile_pic: u.profile_pic,
                first_seen: u.first_seen,
                last_seen: u.last_seen,
                message_count: u.message_count,
                locale: u.locale,
                gender: u.gender || null,
                timezone: u.timezone ?? null,
                platform: u.platform,
                last_message: lastMsgMap.get(u.psid)?.message,
                last_message_time: lastMsgMap.get(u.psid)?.time || u.last_seen,
                last_message_role: lastMsgMap.get(u.psid)?.role,
                sentiment: lastMsgMap.get(u.psid)?.sentiment,
                is_in_urgence_protocol: urgencySet.has(u.psid),
                has_pending_approval: approvalSet.has(u.psid),
                is_blacklisted: blacklistSet.has(u.psid),
            }))
            .sort((a, b) => new Date(b.last_message_time || b.last_seen).getTime() - new Date(a.last_message_time || a.last_seen).getTime());
    },

    /**
     * Get full conversation for a specific user
     */
    async getConversation(pageId: string, psid: string): Promise<InboxMessage[]> {
        const { data, error } = await supabase
            .from('chat_logs')
            .select('*')
            .eq('page_id', pageId)
            .eq('user_sender_id', psid)
            .order('timestamp', { ascending: true });

        if (error) throw error;
        return (data || []) as InboxMessage[];
    },

    /**
     * Get pending tool approvals for a specific user
     */
    async getToolApprovalsForUser(pageId: string, psid: string): Promise<ToolApprovalRequest[]> {
        const { data, error } = await supabase
            .from('tool_approval_queue')
            .select('*')
            .eq('page_id', pageId)
            .eq('sender_psid', psid)
            .eq('status', 'pending')
            .order('created_at', { ascending: false });

        if (error) throw error;
        return (data || []) as ToolApprovalRequest[];
    },

    /**
     * Toggle human takeover — writes to protocols.urgence.active_handovers JSONB
     */
    async toggleUrgenceProtocol(pageId: string, psid: string, add: boolean): Promise<void> {
        const { data: existing } = await supabase
            .from('protocols')
            .select('urgence')
            .eq('page_id', pageId)
            .single();

        const currentUrgence = (existing as any)?.urgence || { enabled: true };
        const currentHandovers: Record<string, { reason: string; timestamp: string }> = currentUrgence.active_handovers || {};

        let updatedHandovers: Record<string, { reason: string; timestamp: string }>;

        if (add) {
            updatedHandovers = {
                ...currentHandovers,
                [psid]: { reason: 'Manual takeover from Live Inbox', timestamp: new Date().toISOString() },
            };
        } else {
            const { [psid]: _, ...rest } = currentHandovers;
            updatedHandovers = rest;
        }

        const { error } = await supabase
            .from('protocols')
            .update({ urgence: { ...currentUrgence, active_handovers: updatedHandovers } } as unknown as never)
            .eq('page_id', pageId);

        if (error) throw error;
    },

    async blacklistUser(pageId: string, psid: string, reason?: string): Promise<void> {
        const { error } = await supabase
            .from('blacklisted_users')
            .upsert(
                { page_id: pageId, user_psid: psid, reason: reason || 'Blocked from Live Inbox', blacklisted_by: 'manual' } as any,
                { onConflict: 'page_id,user_psid' }
            );
        if (error) throw error;
    },

    async unblacklistUser(pageId: string, psid: string): Promise<void> {
        const { error } = await supabase
            .from('blacklisted_users')
            .delete()
            .eq('page_id', pageId)
            .eq('user_psid', psid);
        if (error) throw error;
    },

    /**
     * Delete ALL conversation data for a user — chat logs, tool approvals,
     * urgency handover, voice persona, and the user profile from messenger_users.
     * After this, the user disappears entirely from the inbox sidebar.
     */
    async clearChatHistory(pageId: string, psid: string): Promise<void> {
        console.log(`[Inbox] 🗑️ Clearing ALL data for user ${psid} on page ${pageId}`);

        // Try backend API first (runs with service_role key to bypass RLS and cleanly remove messenger_users)
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const jwt = sessionData?.session?.access_token;

            if (jwt) {
                const res = await fetch('/api/utils?action=clear-history', {
                    method: 'DELETE',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${jwt}`,
                    },
                    body: JSON.stringify({ pageId, userId: psid }),
                });

                if (res.ok) {
                    const json = await res.json();
                    if (json.success) {
                        console.log(`[Inbox] ✅ Backend API cleared user data successfully`);
                        return;
                    }
                }
                console.warn('[Inbox] Backend API clear-history returned non-success, running client fallback');
            }
        } catch (err) {
            console.warn('[Inbox] Failed to call clear-history API, running client fallback:', err);
        }

        // Fallback: Client-side direct DB updates
        // 1) Delete chat logs
        const { error: chatErr } = await supabase
            .from('chat_logs')
            .delete()
            .eq('page_id', pageId)
            .eq('user_sender_id', psid);
        if (chatErr) {
            console.error('[Inbox] Failed to delete chat_logs:', chatErr.message);
            throw chatErr;
        }
        console.log('[Inbox] ✅ Deleted chat_logs');

        // 2) Delete pending tool approvals
        const { error: approvalErr } = await supabase
            .from('tool_approval_queue')
            .delete()
            .eq('page_id', pageId)
            .eq('sender_psid', psid);
        if (approvalErr) {
            console.warn('[Inbox] Failed to delete tool_approval_queue:', approvalErr.message);
        } else {
            console.log('[Inbox] ✅ Deleted tool_approval_queue');
        }

        // 3) Remove from urgency handovers if present
        try {
            const { data: protoRow } = await supabase
                .from('protocols')
                .select('urgence')
                .eq('page_id', pageId)
                .single();

            const urgence = (protoRow as any)?.urgence || {};
            const handovers: Record<string, unknown> = urgence.active_handovers || {};

            if (handovers[psid]) {
                const { [psid]: _removed, ...rest } = handovers;
                const { error: protoErr } = await supabase
                    .from('protocols')
                    .update({ urgence: { ...urgence, active_handovers: rest } } as unknown as never)
                    .eq('page_id', pageId);
                if (protoErr) {
                    console.warn('[Inbox] Failed to remove urgency handover:', protoErr.message);
                } else {
                    console.log('[Inbox] ✅ Removed urgency handover');
                }
            }
        } catch (e) {
            console.warn('[Inbox] Urgency cleanup failed (non-blocking):', e);
        }

        // 4) Remove the user profile from facebook_page_insights.messenger_users JSONB.
        //    This is what actually makes the contact leave the sidebar (the list is
        //    built solely from this array). The old client-side read-modify-write
        //    was silently blocked by RLS on the `authenticated` role, so the ghost
        //    contact stayed. remove_messenger_user_atomic runs SECURITY DEFINER, so
        //    it bypasses RLS and persists even from the browser.
        try {
            const { data: removed, error: rpcErr } = await supabase.rpc('remove_messenger_user_atomic', {
                p_page_id: pageId,
                p_psid: psid,
            } as never);
            if (rpcErr) {
                console.warn('[Inbox] remove_messenger_user_atomic failed:', rpcErr.message);
            } else {
                console.log(`[Inbox] ✅ Removed ${removed ?? 0} entry from messenger_users`);
            }
        } catch (e) {
            console.warn('[Inbox] messenger_users cleanup failed (non-blocking):', e);
        }

        console.log(`[Inbox] 🗑️ Done clearing data for user ${psid}`);
    },

    /**
     * Subscribe to new chat_logs rows in realtime
     */
    subscribeToChatLogs(
        pageId: string,
        psid: string,
        onInsert: (msg: InboxMessage) => void
    ) {
        return supabase
            .channel(`inbox:${pageId}:${psid}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'chat_logs', filter: `page_id=eq.${pageId}` },
                (payload) => {
                    const row = payload.new as Record<string, unknown>;
                    if (row.user_sender_id === psid) {
                        onInsert(row as unknown as InboxMessage);
                    }
                }
            )
            .subscribe();
    },
};
