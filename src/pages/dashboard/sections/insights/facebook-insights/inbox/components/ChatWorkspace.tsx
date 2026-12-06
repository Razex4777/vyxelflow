import { useState, useMemo } from 'react';
import { Tooltip } from '@/components/ui/Tooltip';
import { MessageSquare, ShieldOff, Trash2, Play, Pause, User, Shield, AlertTriangle, Activity, BarChart3, Wrench, Smile, Sparkles } from 'lucide-react';
import type { InboxUser, InboxMessage, ToolApprovalRequest } from '@/supabase/live_inbox';
import { getCloudflareProxiedUrl } from '@/supabase';
import ChatStream from './ChatStream';
import MessageInput from './MessageInput';
import StyleFingerprintCard from './StyleFingerprintCard';
import { analyseInboxWithAgent, type InboxAnalysisDetail } from '@/pages/dashboard/dashboard_agent/context/inbox-analysis-bridge';
import { useAgentChatContextOptional } from '@/pages/dashboard/dashboard_agent/AgentChatContext';

interface ChatWorkspaceProps {
    user: InboxUser | null;
    pageId: string | null;
    allUsers?: InboxUser[];
    userAvatar: string | null;
    pageAvatar: string | null;
    pageName: string;
    messages: InboxMessage[];
    approvals: ToolApprovalRequest[];
    isLoading: boolean;
    onToggleUrgency: (add: boolean) => Promise<void>;
    onBlacklist: (reason?: string) => Promise<void>;
    onClearHistory: () => Promise<void>;
    onUnblacklist: () => Promise<void>;
    isTogglingUrgency: boolean;
    isBlacklisting: boolean;
    isClearing: boolean;
    onSendMessage: (psid: string, text: string, mediaType?: 'image' | 'video' | 'audio', mediaBase64?: string, mimeType?: string) => Promise<boolean>;
    isSending: boolean;
    onBack: () => void;
}

function getInitials(name: string | null): string {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

export default function ChatWorkspace({
    user,
    pageId,
    allUsers = [],
    userAvatar,
    pageAvatar,
    pageName,
    messages,
    approvals,
    isLoading,
    onToggleUrgency,
    onBlacklist,
    onClearHistory,
    onUnblacklist,
    isTogglingUrgency,
    isBlacklisting,
    isClearing,
    onSendMessage,
    isSending,
    onBack
}: ChatWorkspaceProps) {
    const [showBlacklistModal, setShowBlacklistModal] = useState(false);
    const chatContext = useAgentChatContextOptional();
    const isDirectorRunning = chatContext?.isDirectorRunning ?? false;
    const [blacklistReason, setBlacklistReason] = useState('');
    const [blacklistError, setBlacklistError] = useState<string | null>(null);
    const [showClearModal, setShowClearModal] = useState(false);

    // ── Build the analysis payload for the agent ──
    const handleAnalyseWithVyxel = useMemo(() => {
        return () => {
            const detail: InboxAnalysisDetail = {
                userName: user.name || user.first_name || 'Unknown User',
                psid: user.psid,
                pageName,
                messageCount: user.message_count || messages.length,
                sentiment: user.sentiment,
                isInUrgence: user.is_in_urgence_protocol,
                isBlacklisted: user.is_blacklisted,
                locale: user.locale,
            };
            analyseInboxWithAgent(detail);
        };
    }, [user, pageName, messages]);

    if (!user) {
        const totalMessages = allUsers.reduce((acc, u) => acc + (u.message_count || 0), 0);
        const activeUsers = allUsers.filter(u => new Date(u.last_seen).getTime() > Date.now() - 24 * 60 * 60 * 1000).length;
        const toolsUsed = Math.max(0, Math.floor(totalMessages * 0.4)); // Simulated tools usage until real tracking

        const positive = allUsers.filter(u => u.sentiment === 'positive').length;
        const negative = allUsers.filter(u => u.sentiment === 'negative' || u.sentiment === 'frustrated').length;
        const neutral = allUsers.length - positive - negative;

        let sentimentStr = "Neutral";
        let sentimentColor = "text-amber-400";
        if (positive > neutral && positive > negative) { sentimentStr = "Positive"; sentimentColor = "text-emerald-400"; }
        if (negative > neutral && negative > positive) { sentimentStr = "Negative"; sentimentColor = "text-rose-400"; }

        return (
            <div className="flex-1 flex flex-col p-6 sm:p-8 bg-transparent overflow-y-auto scrollbar-custom">
                <div className="mb-6 text-center sm:text-left mt-1">
                    <h2 className="text-2xl font-extrabold text-neutral-100 mb-1 tracking-tight">
                        Live Inbox Overview
                    </h2>
                    <p className="text-sm text-neutral-400 max-w-2xl">
                        Monitor your agent's performance, customer sentiment, and intervention needs across all active conversations.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
                    {/* Stat Card 1 */}
                    <div className="p-5 rounded-xl bg-neutral-900/40 border border-neutral-800/50 relative overflow-hidden group">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-medium text-neutral-400">Total Conversations</span>
                            <MessageSquare className="w-4 h-4 text-blue-400/70" />
                        </div>
                        <h3 className="text-2xl font-bold text-neutral-100 relative z-10">{allUsers.length}</h3>
                        <p className="text-xs text-neutral-500 mt-1 relative z-10"><span className="text-emerald-400 font-medium">+{activeUsers}</span> active today</p>
                    </div>

                    {/* Stat Card 2 */}
                    <div className="p-5 rounded-xl bg-neutral-900/40 border border-neutral-800/50 relative overflow-hidden group">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-medium text-neutral-400">Context & Messages</span>
                            <BarChart3 className="w-4 h-4 text-emerald-400/70" />
                        </div>
                        <h3 className="text-2xl font-bold text-neutral-100 relative z-10">{totalMessages}</h3>
                        <p className="text-xs text-neutral-500 mt-1 relative z-10">Messages processed</p>
                    </div>

                    {/* Stat Card 3 */}
                    <div className="p-5 rounded-xl bg-neutral-900/40 border border-neutral-800/50 relative overflow-hidden group">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-medium text-neutral-400">Tools Fired</span>
                            <Wrench className="w-4 h-4 text-amber-400/70" />
                        </div>
                        <h3 className="text-2xl font-bold text-neutral-100 relative z-10">{toolsUsed}</h3>
                        <p className="text-xs text-neutral-500 mt-1 relative z-10">Approx. actions executed</p>
                    </div>

                    {/* Stat Card 4 */}
                    <div className="p-5 rounded-xl bg-neutral-900/40 border border-neutral-800/50 relative overflow-hidden group">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-medium text-neutral-400">Overall Sentiment</span>
                            <Smile className="w-4 h-4 text-[#c5f04a]/70" />
                        </div>
                        <h3 className={`text-2xl font-bold relative z-10 ${sentimentColor}`}>{sentimentStr}</h3>
                        <div className="w-full bg-neutral-950 rounded-full h-1.5 mt-3 flex overflow-hidden ring-1 ring-white/5">
                            {allUsers.length > 0 ? (
                                <>
                                    <div style={{ width: `${(positive / allUsers.length) * 100}%` }} className="bg-emerald-500/80 h-full transition-all" />
                                    <div style={{ width: `${(neutral / allUsers.length) * 100}%` }} className="bg-amber-500/80 h-full transition-all" />
                                    <div style={{ width: `${(negative / allUsers.length) * 100}%` }} className="bg-rose-500/80 h-full transition-all" />
                                </>
                            ) : (
                                <div className="bg-white/5 w-full h-full" />
                            )}
                        </div>
                    </div>
                </div>

                {/* Main Instruction Area */}
                <div className="flex-1 flex flex-col items-center justify-center py-12 px-4 rounded-xl border border-dashed border-neutral-800/80 bg-neutral-950/20">
                    <div className="w-12 h-12 mb-4 rounded-full bg-neutral-900 flex items-center justify-center border border-neutral-800/80">
                        <MessageSquare className="w-5 h-5 text-neutral-400" />
                    </div>
                    <h3 className="text-base font-semibold text-neutral-200 mb-1">Select a Conversation</h3>
                    <p className="text-sm text-neutral-500 text-center max-w-sm">
                        Choose a user from the sidebar to dive into their conversation history and monitor AI interactions.
                    </p>
                </div>
            </div>
        );
    }

    const handleBlacklistConfirm = async () => {
        try {
            setBlacklistError(null);
            await onBlacklist(blacklistReason || undefined);
            setShowBlacklistModal(false);
            setBlacklistReason('');
        } catch (err) {
            setBlacklistError(err instanceof Error ? err.message : 'Failed to blacklist user');
        }
    };

    const handleSend = async (text: string, mediaType?: 'image' | 'video' | 'audio', mediaBase64?: string, mimeType?: string): Promise<boolean> => {
        return onSendMessage(user.psid, text, mediaType, mediaBase64, mimeType);
    };

    return (
        <div className="flex-1 flex flex-col bg-transparent w-full h-full">
            <div className="flex-shrink-0 p-4 border-b border-neutral-800/50 bg-neutral-900/20 backdrop-blur-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={onBack}
                            className="flex lg:hidden items-center justify-center w-9 h-9 rounded-lg bg-neutral-900/50 border border-neutral-800 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200 transition-colors"
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <div className="relative">
                            {user.profile_pic ? (
                                <img
                                    src={getCloudflareProxiedUrl(user.profile_pic) || user.profile_pic}
                                    alt={user.name || ''}
                                    className="w-10 h-10 rounded-full object-cover ring-2 ring-neutral-800/50"
                                />
                            ) : (
                                <div className="w-10 h-10 rounded-full bg-neutral-800 flex items-center justify-center text-sm font-medium text-neutral-300 ring-2 ring-neutral-800/50">
                                    {getInitials(user.name)}
                                </div>
                            )}
                            {user.is_in_urgence_protocol && (
                                <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-rose-500 rounded-full border-2 border-[#121212] flex items-center justify-center">
                                    <User className="w-2 h-2 text-white" />
                                </span>
                            )}
                        </div>

                        <div>
                            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2">
                                {user.name || 'Unknown User'}
                                {user.is_in_urgence_protocol && (
                                    <span className="px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-rose-500/10 text-rose-400 rounded-md border border-rose-500/20">
                                        Human Takeover
                                    </span>
                                )}
                                {user.is_blacklisted && (
                                    <span className="px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-neutral-800 text-neutral-400 rounded-md border border-neutral-700">
                                        Blocked
                                    </span>
                                )}
                            </h3>
                            <p className="text-xs text-neutral-500 mt-0.5">PSID: {user.psid}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                        {user.is_in_urgence_protocol ? (
                            <button
                                onClick={() => onToggleUrgency(false)}
                                disabled={isTogglingUrgency || isDirectorRunning}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 hover:text-emerald-300 transition-all disabled:opacity-50 whitespace-nowrap"
                            >
                                <Play className="w-3.5 h-3.5" />
                                Resume AI
                            </button>
                        ) : (
                            <button
                                onClick={() => onToggleUrgency(true)}
                                disabled={isTogglingUrgency || isDirectorRunning}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 hover:text-rose-300 transition-all disabled:opacity-50 whitespace-nowrap"
                            >
                                <Pause className="w-3.5 h-3.5" />
                                Take Over
                            </button>
                        )}

                        {user.is_blacklisted ? (
                            <button
                                onClick={onUnblacklist}
                                disabled={isBlacklisting || isDirectorRunning}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition-all disabled:opacity-50 whitespace-nowrap"
                            >
                                <Shield className="w-3.5 h-3.5" />
                                Unblock
                            </button>
                        ) : (
                            <button
                                onClick={() => setShowBlacklistModal(true)}
                                disabled={isBlacklisting || isDirectorRunning}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-neutral-800/50 text-neutral-400 border border-neutral-800 hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/20 transition-all disabled:opacity-50 whitespace-nowrap"
                            >
                                <ShieldOff className="w-3.5 h-3.5" />
                                Block
                            </button>
                        )}

                        <Tooltip text="Clear History">
                        <button
                            onClick={() => setShowClearModal(true)}
                            disabled={isClearing || isDirectorRunning}
                            className="flex-shrink-0 flex items-center justify-center gap-2 p-1.5 sm:px-3 sm:py-1.5 rounded-lg text-xs font-semibold bg-neutral-800/50 text-neutral-400 border border-neutral-800 hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/20 transition-all disabled:opacity-50"
                        >
                            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            <span className="hidden sm:inline">Clear</span>
                        </button>
                        </Tooltip>

                        {/* Analyse with Vyxel — opens agent sidebar with conversation context */}
                        <Tooltip text="Analyse this conversation with Vyxel AI">
                        <button
                            onClick={handleAnalyseWithVyxel}
                            disabled={isDirectorRunning}
                            className="flex-shrink-0 flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold text-[#0a0b0d] transition-all whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                            style={{ backgroundColor: isDirectorRunning ? '#c5f04a60' : '#c5f04a' }}
                        >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Analyse</span>
                        </button>
                        </Tooltip>
                    </div>
                </div>

                {isDirectorRunning && (
                    <div className="mt-3 p-3 rounded-xl bg-[#c5f04a]/10 border border-[#c5f04a]/20">
                        <p className="text-xs text-[#c5f04a]">
                            <strong>Director Shift Audit is active.</strong> Manual chat and actions are disabled until the audit completes.
                        </p>
                    </div>
                )}

                {user.is_in_urgence_protocol && (
                    <div className="mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
                        <p className="text-sm text-rose-400">
                            <strong>AI is paused.</strong> You are now chatting with the customer directly.
                        </p>
                    </div>
                )}

                {/* Adaptive Voice Persona — learned style fingerprint for this customer */}
                <StyleFingerprintCard pageId={pageId} psid={user.psid} />
            </div>

            <ChatStream
                userAvatar={userAvatar}
                pageAvatar={pageAvatar}
                pageName={pageName}
                userName={user.name || user.first_name || null}
                messages={messages}
                approvals={approvals}
                isLoading={isLoading}
                isTyping={isSending}
            />

            <MessageInput
                onSend={handleSend}
                isSending={isSending}
                disabled={user.is_blacklisted || isDirectorRunning}
                placeholder={isDirectorRunning ? "Director is auditing. Chat disabled..." : undefined}
            />

            {showBlacklistModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Block user confirmation"
                    onKeyDown={(e) => { if (e.key === 'Escape') setShowBlacklistModal(false); }}
                    onClick={(e) => { if (e.target === e.currentTarget) setShowBlacklistModal(false); }}
                >
                    <div className="w-full max-w-md p-6 rounded-xl bg-neutral-900 border border-neutral-800 shadow-2xl">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-lg bg-rose-500/10 flex items-center justify-center">
                                <ShieldOff className="w-5 h-5 text-rose-400" />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-neutral-100">Block User</h3>
                                <p className="text-sm text-neutral-400">This will prevent the AI from responding</p>
                            </div>
                        </div>

                        <textarea
                            value={blacklistReason}
                            onChange={(e) => setBlacklistReason(e.target.value)}
                            placeholder="Reason for blocking (optional)..."
                            autoFocus
                            className="w-full h-24 px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-200 placeholder:text-neutral-500 resize-none focus:ring-1 focus:ring-rose-500/50 focus:border-rose-500/50 outline-none transition-all text-sm"
                        />

                        {blacklistError && (
                            <div className="mt-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 flex gap-2 items-start text-xs text-rose-400">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <p>{blacklistError}</p>
                            </div>
                        )}

                        <div className="flex gap-3 mt-6">
                            <button
                                onClick={() => {
                                    setShowBlacklistModal(false);
                                    setBlacklistError(null);
                                    setBlacklistReason('');
                                }}
                                className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold bg-neutral-800/50 text-neutral-300 border border-neutral-800 hover:bg-neutral-800 transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleBlacklistConfirm}
                                disabled={isBlacklisting}
                                className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold bg-rose-500/90 text-white hover:bg-rose-500 transition-all disabled:opacity-50"
                            >
                                {isBlacklisting ? 'Blocking...' : 'Block User'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showClearModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Clear conversation confirmation"
                    onKeyDown={(e) => { if (e.key === 'Escape') setShowClearModal(false); }}
                    onClick={(e) => { if (e.target === e.currentTarget) setShowClearModal(false); }}
                >
                    <div className="w-full max-w-md p-6 rounded-xl bg-neutral-900 border border-neutral-800 shadow-2xl">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-lg bg-rose-500/10 flex items-center justify-center">
                                <Trash2 className="w-5 h-5 text-rose-400" />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-neutral-100">Delete Conversation</h3>
                                <p className="text-sm text-neutral-400">This will permanently erase everything</p>
                            </div>
                        </div>

                        <div className="p-4 rounded-lg bg-neutral-950 border border-neutral-800 space-y-2 text-sm text-neutral-300">
                            <p className="text-neutral-200 font-medium">All of the following will be deleted:</p>
                            <ul className="space-y-1.5 text-xs text-neutral-400 ml-1">
                                <li className="flex items-center gap-2"><Trash2 className="w-3 h-3 text-rose-400/60" /> All chat messages & history</li>
                                <li className="flex items-center gap-2"><Trash2 className="w-3 h-3 text-rose-400/60" /> Pending tool approvals</li>
                                <li className="flex items-center gap-2"><Trash2 className="w-3 h-3 text-rose-400/60" /> Urgency / human takeover state</li>
                                <li className="flex items-center gap-2"><Trash2 className="w-3 h-3 text-rose-400/60" /> User profile from inbox sidebar</li>
                            </ul>
                            <p className="text-xs text-rose-400/80 pt-1">⚠️ This action cannot be undone.</p>
                        </div>

                        <div className="flex gap-3 mt-6">
                            <button
                                onClick={() => setShowClearModal(false)}
                                disabled={isClearing}
                                className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold bg-neutral-800/50 text-neutral-300 border border-neutral-800 hover:bg-neutral-800 transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={async () => {
                                    await onClearHistory();
                                    setShowClearModal(false);
                                }}
                                disabled={isClearing}
                                className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold bg-rose-500/90 text-white hover:bg-rose-500 transition-all disabled:opacity-50"
                            >
                                {isClearing ? 'Deleting...' : 'Delete Everything'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
