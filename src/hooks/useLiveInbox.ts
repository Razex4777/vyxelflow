import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabase/core/client';
import { liveInboxService, type InboxUser, type InboxMessage, type ToolApprovalRequest } from '../supabase/live_inbox';

export function useLiveInbox(pageId: string | null) {
    const [users, setUsers] = useState<InboxUser[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchUsers = useCallback(async () => {
        if (!pageId) {
            setUsers([]);
            setIsLoading(false);
            return;
        }

        try {
            const data = await liveInboxService.getUsersForInbox(pageId);
            setUsers(data);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load users');
        } finally {
            setIsLoading(false);
        }
    }, [pageId]);

    useEffect(() => {
        setIsLoading(true);
        fetchUsers();
        const interval = setInterval(fetchUsers, 30_000);
        return () => clearInterval(interval);
    }, [fetchUsers]);

    return { users, isLoading, error, refetch: fetchUsers };
}

export function useConversation(pageId: string | null, psid: string | null) {
    const [messages, setMessages] = useState<InboxMessage[]>([]);
    const [approvals, setApprovals] = useState<ToolApprovalRequest[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchConversation = useCallback(async () => {
        if (!pageId || !psid) {
            setMessages([]);
            setApprovals([]);
            return;
        }

        setIsLoading(true);
        try {
            const [msgs, apprs] = await Promise.all([
                liveInboxService.getConversation(pageId, psid),
                liveInboxService.getToolApprovalsForUser(pageId, psid),
            ]);
            setMessages(msgs);
            setApprovals(apprs);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load conversation');
        } finally {
            setIsLoading(false);
        }
    }, [pageId, psid]);

    useEffect(() => {
        fetchConversation();
    }, [fetchConversation]);

    // Realtime subscription for new messages
    useEffect(() => {
        if (!pageId || !psid) return;

        const channel = liveInboxService.subscribeToChatLogs(pageId, psid, (msg) => {
            setMessages((prev) => {
                // Deduplicate by id to prevent duplicates from concurrent fetch + realtime
                if (prev.some(m => m.id === msg.id)) return prev;
                // Reconcile optimistic bubble: the persisted row replaces the
                // local copy appended at send-time (matched by role + text).
                const optimisticIdx = prev.findIndex(m =>
                    (m.metadata as { optimistic?: boolean } | null)?.optimistic === true &&
                    m.role === msg.role &&
                    m.message === msg.message
                );
                if (optimisticIdx !== -1) {
                    const next = [...prev];
                    next[optimisticIdx] = msg;
                    return next;
                }
                return [...prev, msg];
            });
        });

        return () => { channel.unsubscribe(); };
    }, [pageId, psid]);

    /** Optimistic send support — append a local bubble instantly (before the API round-trip). */
    const appendLocalMessage = useCallback((msg: InboxMessage) => {
        setMessages(prev => [...prev, msg]);
    }, []);

    /** Mark an optimistic bubble as failed (send API returned an error). */
    const markLocalMessageFailed = useCallback((id: string, errorMsg?: string) => {
        setMessages(prev => prev.map(m =>
            m.id === id
                ? { ...m, metadata: { ...(m.metadata || {}), optimistic: false, failed: true, errorMsg } }
                : m
        ));
    }, []);

    return { messages, approvals, isLoading, error, refetch: fetchConversation, appendLocalMessage, markLocalMessageFailed };
}

export function useInboxActions(pageId: string | null) {
    const [isTogglingUrgency, setIsTogglingUrgency] = useState(false);
    const [isBlacklisting, setIsBlacklisting] = useState(false);
    const [isClearing, setIsClearing] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const toggleUrgenceProtocol = useCallback(async (psid: string, add: boolean): Promise<boolean> => {
        if (!pageId) return false;
        setIsTogglingUrgency(true);
        setActionError(null);
        try {
            await liveInboxService.toggleUrgenceProtocol(pageId, psid, add);
            return true;
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Failed to toggle urgency');
            return false;
        } finally { setIsTogglingUrgency(false); }
    }, [pageId]);

    const blacklistUser = useCallback(async (psid: string, reason?: string): Promise<boolean> => {
        if (!pageId) return false;
        setIsBlacklisting(true);
        setActionError(null);
        try {
            await liveInboxService.blacklistUser(pageId, psid, reason);
            return true;
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Failed to block user');
            return false;
        } finally { setIsBlacklisting(false); }
    }, [pageId]);

    const unblacklistUser = useCallback(async (psid: string): Promise<boolean> => {
        if (!pageId) return false;
        setIsBlacklisting(true);
        setActionError(null);
        try {
            await liveInboxService.unblacklistUser(pageId, psid);
            return true;
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Failed to unblock user');
            return false;
        } finally { setIsBlacklisting(false); }
    }, [pageId]);

    const clearChatHistory = useCallback(async (psid: string): Promise<boolean> => {
        if (!pageId) return false;
        setIsClearing(true);
        setActionError(null);
        try {
            await liveInboxService.clearChatHistory(pageId, psid);
            return true;
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Failed to clear history');
            return false;
        } finally { setIsClearing(false); }
    }, [pageId]);

    const sendMessage = useCallback(async (
        psid: string,
        text: string,
        mediaType?: 'image' | 'video' | 'audio',
        mediaBase64?: string,
        mimeType?: string,
    ): Promise<{ ok: boolean; error?: string }> => {
        if (!pageId) return { ok: false };
        setIsSending(true);
        setActionError(null);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const jwt = sessionData?.session?.access_token;
            if (!jwt) { setActionError('Not authenticated'); return { ok: false, error: 'Not authenticated' }; }
            const res = await fetch('/api/messenger/inbox-reply', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${jwt}` },
                body: JSON.stringify({ pageId, psid, text: text || undefined, mediaType, mediaBase64, mimeType }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) { setActionError(json.error || 'Failed to send message'); return { ok: false, error: json.error }; }
            return { ok: true };
        } catch (err) { setActionError(err instanceof Error ? err.message : 'Failed to send message'); return { ok: false, error: err instanceof Error ? err.message : 'Unknown error' }; }
        finally { setIsSending(false); }
    }, [pageId]);

    return {
        toggleUrgenceProtocol,
        blacklistUser,
        unblacklistUser,
        clearChatHistory,
        sendMessage,
        isTogglingUrgency,
        isBlacklisting,
        isClearing,
        isSending,
        actionError,
    };
}
