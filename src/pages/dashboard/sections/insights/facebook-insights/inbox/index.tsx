import { useState, useMemo, useEffect } from 'react';
import { Tooltip } from '@/components/ui/Tooltip';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Info } from 'lucide-react';
import { usePage } from '@/global/contexts/PageContext';
import { useLiveInbox, useConversation, useInboxActions } from '@/hooks/useLiveInbox';
import { getCloudflareProxiedUrl } from '@/supabase';
import SidebarContacts from './components/SidebarContacts';
import ChatWorkspace from './components/ChatWorkspace';
import StatsSidebar from './components/StatsSidebar';

type FilterTab = 'all' | 'urgent' | 'approval';

export default function LiveInbox() {
    const { selectedPageId, selectedPage } = usePage();
    const { userId: urlUserId } = useParams<{ userId?: string }>();
    const navigate = useNavigate();
    const [selectedPsid, setSelectedPsid] = useState<string | null>(urlUserId || null);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterTab, setFilterTab] = useState<FilterTab>('all');
    const [showStatsDrawer, setShowStatsDrawer] = useState(false);

    // Sync URL param → local state on mount / URL change
    useEffect(() => {
        if (urlUserId && urlUserId !== selectedPsid) {
            setSelectedPsid(urlUserId);
        }
    }, [urlUserId]);

    const { users, isLoading: usersLoading, refetch } = useLiveInbox(selectedPageId);
    const { messages, approvals, isLoading: conversationLoading, refetch: refetchConversation, appendLocalMessage, markLocalMessageFailed } =
        useConversation(selectedPageId, selectedPsid);
    const actions = useInboxActions(selectedPageId);

    const selectedUser = useMemo(() =>
        users.find(u => u.psid === selectedPsid) || null,
        [users, selectedPsid]
    );

    const filteredUsers = useMemo(() => {
        let filtered = users;

        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(u =>
                u.name?.toLowerCase().includes(query) ||
                u.psid.includes(query)
            );
        }

        switch (filterTab) {
            case 'urgent':
                filtered = filtered.filter(u => u.is_in_urgence_protocol);
                break;
            case 'approval':
                filtered = filtered.filter(u => u.has_pending_approval);
                break;
        }

        return filtered;
    }, [users, searchQuery, filterTab]);

    const handleSelectUser = (psid: string) => {
        setShowStatsDrawer(false);
        setSelectedPsid(psid);
        // Update URL to reflect selected conversation
        navigate(`/dashboard/insights/facebook/inbox/${psid}`, { replace: true });
    };

    const handleToggleUrgency = async (add: boolean) => {
        if (!selectedPsid) return;
        const ok = await actions.toggleUrgenceProtocol(selectedPsid, add);
        if (ok) refetch();
    };

    const handleBlacklist = async (reason?: string) => {
        if (!selectedPsid) return;
        const ok = await actions.blacklistUser(selectedPsid, reason);
        if (ok) {
            setShowStatsDrawer(false);
            setSelectedPsid(null);
            refetch();
        }
    };

    const handleClearHistory = async () => {
        if (!selectedPsid) return;
        const targetPsid = selectedPsid;
        // Deselect immediately for fast UI response
        setSelectedPsid(null);
        setShowStatsDrawer(false);
        navigate('/dashboard/insights/facebook/inbox', { replace: true });

        const ok = await actions.clearChatHistory(targetPsid);
        if (ok) {
            // Refresh the user list (cleared user is gone from sidebar)
            refetch();
        } else {
            // Revert on error
            setSelectedPsid(targetPsid);
            navigate(`/dashboard/insights/facebook/inbox/${targetPsid}`, { replace: true });
        }
    };

    const handleUnblacklist = async () => {
        if (!selectedPsid) return;
        const ok = await actions.unblacklistUser(selectedPsid);
        if (ok) refetch();
    };

    // ── Optimistic send ──
    // The bubble appears in the stream INSTANTLY; Facebook delivery happens in
    // the background. On failure the bubble is flagged "Not delivered".
    // The display text mirrors inbox-reply's logMessage so the realtime row
    // reconciles (replaces) the optimistic copy instead of duplicating it.
    const handleSendMessage = async (
        psid: string,
        text: string,
        mediaType?: 'image' | 'video' | 'audio',
        mediaBase64?: string,
        mimeType?: string,
    ): Promise<boolean> => {
        if (!selectedPageId) return false;
        const mediaTag = mediaType === 'image' ? '[IMAGE]' : mediaType === 'video' ? '[VIDEO]' : mediaType === 'audio' ? '[VOICE]' : '';
        const display = mediaTag ? (text ? `${text} ${mediaTag}` : mediaTag) : text;
        const optimisticId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        appendLocalMessage({
            id: optimisticId,
            page_id: selectedPageId,
            user_sender_id: psid,
            message: display,
            role: 'assistant',
            timestamp: new Date().toISOString(),
            sentiment: null,
            message_id: null,
            user_reaction: null,
            tools_used: null,
            metadata: { optimistic: true, source: 'inbox_manual_reply' },
        });

        // Fire-and-forget: don't block the input on the API round-trip
        actions.sendMessage(psid, text, mediaType, mediaBase64, mimeType)
            .then(result => {
                if (!result.ok) markLocalMessageFailed(optimisticId, result.error);
            })
            .catch(() => {
                markLocalMessageFailed(optimisticId);
            });

        return true; // input clears immediately
    };

    if (!selectedPageId) {
        return (
            <div className="flex items-center justify-center h-[60vh]">
                <div className="text-center">
                    <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                        <svg className="w-8 h-8 text-amber-500/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <h3 className="text-lg font-bold text-neutral-300 mb-2">No Page Selected</h3>
                    <p className="text-sm text-neutral-400">Select a Facebook page to view the Live Inbox</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-1 w-full h-full min-h-0 rounded-xl overflow-hidden bg-neutral-950/40 border border-neutral-800/50 shadow-lg relative">
            {/* Left: Sidebar Contacts — hidden on mobile if a user is selected */}
            <div className={`w-full lg:w-72 xl:w-80 flex-shrink-0 h-full border-r border-neutral-800/50 ${selectedPsid ? 'hidden lg:flex' : 'flex'}`}>
                <SidebarContacts
                    users={filteredUsers}
                    selectedPsid={selectedPsid}
                    isLoading={usersLoading}
                    searchQuery={searchQuery}
                    filterTab={filterTab}
                    onSearchChange={setSearchQuery}
                    onFilterChange={setFilterTab}
                    onSelectUser={handleSelectUser}
                />
            </div>

            {/* Center: Chat Workspace — hidden on mobile if NO user is selected */}
            <div className={`flex-1 h-full min-w-0 ${!selectedPsid ? 'hidden lg:flex' : 'flex'}`}>
                <ChatWorkspace
                    user={selectedUser}
                    pageId={selectedPageId}
                    allUsers={users}
                    userAvatar={getCloudflareProxiedUrl(selectedUser?.profile_pic || null)}
                    pageAvatar={getCloudflareProxiedUrl(selectedPage?.picture_url || null)}
                    pageName={selectedPage?.page_name || 'Page'}
                    messages={messages}
                    approvals={approvals}
                    isLoading={conversationLoading}
                    onToggleUrgency={handleToggleUrgency}
                    onBlacklist={handleBlacklist}
                    onClearHistory={handleClearHistory}
                    onUnblacklist={handleUnblacklist}
                    onSendMessage={handleSendMessage}
                    isTogglingUrgency={actions.isTogglingUrgency}
                    isBlacklisting={actions.isBlacklisting}
                    isClearing={actions.isClearing}
                    isSending={false /* optimistic send — the bubble IS the feedback, no blocking loader */}
                    onBack={() => {
                        setShowStatsDrawer(false);
                        setSelectedPsid(null);
                        navigate('/dashboard/insights/facebook/inbox', { replace: true });
                    }}
                />
            </div>

            {/* Right: Stats Sidebar — visible on xl+ when a user is selected */}
            {selectedUser && (
                <div className="hidden xl:flex w-72 2xl:w-80 flex-shrink-0 h-full border-l border-neutral-800/50">
                    <StatsSidebar user={selectedUser} messages={messages} />
                </div>
            )}

            {/* Floating info button — visible below xl when a user is selected */}
            {selectedUser && (
                <Tooltip text="View stats">
                <button
                    onClick={() => setShowStatsDrawer(true)}
                    className="xl:hidden absolute top-4 right-4 z-30 w-9 h-9 rounded-lg bg-neutral-900/80 border border-neutral-700 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 backdrop-blur-sm flex items-center justify-center transition-colors"
                >
                    <Info className="w-4 h-4" />
                </button>
                </Tooltip>
            )}

            {/* Stats slide-in drawer — for below xl screens */}
            <AnimatePresence>
                {showStatsDrawer && selectedUser && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="xl:hidden fixed inset-0 z-50 bg-black/60"
                            onClick={() => setShowStatsDrawer(false)}
                        />
                        <motion.div
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                            className="xl:hidden fixed top-0 right-0 bottom-0 z-50 w-full sm:w-80 bg-neutral-950 border-l border-neutral-800/50"
                        >
                            <div className="flex items-center justify-between p-3 border-b border-neutral-800/50">
                                <span className="text-sm font-bold text-neutral-200">Stats & Info</span>
                                <button
                                    onClick={() => setShowStatsDrawer(false)}
                                    className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-neutral-200 flex items-center justify-center transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="h-[calc(100%-49px)]">
                                <StatsSidebar user={selectedUser} messages={messages} />
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
}

