/**
 * LastConversations
 * Shows recent messenger conversations on the Overview tab,
 * with clickable rows that deep-link to /inbox/:userId.
 */

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    MessageSquare,
    ArrowRight,
    Bot,
    User,
    AlertTriangle
} from 'lucide-react';
import { supabase, getCloudflareProxiedUrl } from '@/supabase/core';

interface RecentConversation {
    psid: string;
    name: string | null;
    profile_pic: string | null;
    last_message: string;
    last_message_time: string;
    role: 'user' | 'assistant';
    sentiment: string | null;
}

import { Duration, getDateThreshold } from './ToolsUtilizationChart';

interface LastConversationsProps {
    pageId: string;
    refreshKey: number;
    duration: Duration;
}

const SENTIMENT_COLORS: Record<string, string> = {
    positive: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
    neutral: 'bg-sky-500/15 text-sky-400 border-sky-500/20',
    negative: 'bg-rose-500/15 text-rose-400 border-rose-500/20',
};

const MAX_CONVERSATIONS = 8;

function getInitials(name: string | null): string {
    if (!name) return '?';
    return name
        .split(' ')
        .filter(Boolean)
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
}

function timeAgo(dateStr: string): string {
    const now = Date.now();
    const diff = now - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60_000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

interface ChatLogRow {
    user_sender_id: string;
    message: string;
    role: string;
    timestamp: string;
    sentiment: string | null;
}

export function LastConversations({ pageId, refreshKey, duration }: LastConversationsProps) {
    const [conversations, setConversations] = useState<RecentConversation[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isError, setIsError] = useState(false);
    const navigate = useNavigate();

    const fetchRecent = useCallback(async () => {
        if (!pageId) {
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        setIsError(false);

        try {
            const threshold = getDateThreshold(duration);

            const { data: logs, error: logsError } = await supabase
                .from('chat_logs')
                .select('user_sender_id, message, role, timestamp, sentiment')
                .eq('page_id', pageId)
                .gte('timestamp', threshold)
                .order('timestamp', { ascending: false })
                .limit(200);

            if (logsError) throw logsError;

            if (!logs || logs.length === 0) {
                setConversations([]);
                return;
            }

            const userMap = new Map<string, ChatLogRow>();
            for (const log of logs as ChatLogRow[]) {
                if (!userMap.has(log.user_sender_id)) {
                    userMap.set(log.user_sender_id, log);
                }
            }

            const { data: insightsRow, error: insightsError } = await supabase
                .from('facebook_page_insights')
                .select('messenger_users')
                .eq('page_id', pageId)
                .single();

            if (insightsError && insightsError.code !== 'PGRST116') {
                console.warn('[LastConversations] Non-critical insights error:', insightsError);
            }

            const messengerUsers: any[] = (insightsRow as any)?.messenger_users || [];
            const profileMap = new Map<string, any>();
            for (const u of messengerUsers) {
                profileMap.set(u.psid, u);
            }

            const merged: RecentConversation[] = [];
            for (const [psid, log] of userMap) {
                const profile = profileMap.get(psid);
                merged.push({
                    psid,
                    name: profile?.name || null,
                    profile_pic: profile?.profile_pic || null,
                    last_message: log.message,
                    last_message_time: log.timestamp,
                    role: log.role as 'user' | 'assistant',
                    sentiment: log.sentiment,
                });
                if (merged.length >= MAX_CONVERSATIONS) break;
            }

            setConversations(merged);
        } catch (err) {
            console.error('[LastConversations] Error fetching:', err);
            setIsError(true);
        } finally {
            setIsLoading(false);
        }
    }, [pageId, duration]);

    useEffect(() => {
        let cancelled = false;

        const doFetch = async () => {
            if (!pageId) {
                if (!cancelled) setIsLoading(false);
                return;
            }
            if (!cancelled) {
                setIsLoading(true);
                setIsError(false);
            }

            try {
                const threshold = getDateThreshold(duration);

                const { data: logs, error: logsError } = await supabase
                    .from('chat_logs')
                    .select('user_sender_id, message, role, timestamp, sentiment')
                    .eq('page_id', pageId)
                    .gte('timestamp', threshold)
                    .order('timestamp', { ascending: false })
                    .limit(200);

                if (logsError) throw logsError;
                if (cancelled) return;

                if (!logs || logs.length === 0) {
                    if (!cancelled) setConversations([]);
                    return;
                }

                const userMap = new Map<string, ChatLogRow>();
                for (const log of logs as ChatLogRow[]) {
                    if (!userMap.has(log.user_sender_id)) {
                        userMap.set(log.user_sender_id, log);
                    }
                }

                const { data: insightsRow, error: insightsError } = await supabase
                    .from('facebook_page_insights')
                    .select('messenger_users')
                    .eq('page_id', pageId)
                    .single();

                if (insightsError && insightsError.code !== 'PGRST116') {
                    console.warn('[LastConversations] Non-critical insights error:', insightsError);
                }
                if (cancelled) return;

                const messengerUsers: any[] = (insightsRow as any)?.messenger_users || [];
                const profileMap = new Map<string, any>();
                for (const u of messengerUsers) {
                    profileMap.set(u.psid, u);
                }

                const merged: RecentConversation[] = [];
                for (const [psid, log] of userMap) {
                    const profile = profileMap.get(psid);
                    merged.push({
                        psid,
                        name: profile?.name || null,
                        profile_pic: profile?.profile_pic || null,
                        last_message: log.message,
                        last_message_time: log.timestamp,
                        role: log.role as 'user' | 'assistant',
                        sentiment: log.sentiment,
                    });
                    if (merged.length >= MAX_CONVERSATIONS) break;
                }

                if (!cancelled) {
                    setConversations(merged);
                }
            } catch (err) {
                console.error('[LastConversations] Error fetching:', err);
                if (!cancelled) {
                    setIsError(true);
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        };

        doFetch();
        return () => { cancelled = true; };
    }, [pageId, refreshKey, duration]);

    const handleGoToConversation = (psid: string) => {
        navigate(`/dashboard/insights/facebook/inbox/${psid}`);
    };

    return (
        <div className="bg-[#202128] border border-white/[0.06] rounded-2xl p-5">
            {/* Header */}
            <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
                        <MessageSquare className="w-4 h-4 text-violet-400" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-white font-inter">Last Conversations</h3>
                        <p className="text-xs text-white/40 font-inter">Recent messenger activity</p>
                    </div>
                </div>
                <button
                    onClick={() => navigate('/dashboard/insights/facebook/inbox')}
                    className="flex items-center gap-1.5 text-xs text-violet-400 hover:text-violet-300 transition-colors font-inter group"
                >
                    View Inbox
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </button>
            </div>

            {/* Content */}
            {isLoading ? (
                <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] animate-pulse">
                            <div className="w-10 h-10 rounded-full bg-white/5" />
                            <div className="flex-1 space-y-2">
                                <div className="h-3 w-24 rounded bg-white/5" />
                                <div className="h-2.5 w-40 rounded bg-white/5" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : isError ? (
                <div className="text-center py-8">
                    <AlertTriangle className="w-8 h-8 text-rose-500/40 mx-auto mb-3" />
                    <p className="text-sm text-white/40 font-inter mb-4"> Failed to load conversations </p>
                    <button
                        onClick={() => fetchRecent()}
                        className="px-4 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-xs font-inter font-medium text-white/60 transition-all"
                    >
                        Try Again
                    </button>
                </div>
            ) : conversations.length === 0 ? (
                <div className="text-center py-8">
                    <MessageSquare className="w-8 h-8 text-white/10 mx-auto mb-3" />
                    <p className="text-sm text-white/30 font-inter">No conversations yet</p>
                </div>
            ) : (
                <div className="space-y-1">
                    {conversations.map((conv) => (
                        <button
                            key={conv.psid}
                            onClick={() => handleGoToConversation(conv.psid)}
                            className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/[0.04] transition-all group text-left"
                        >
                            {/* Avatar */}
                            <div className="relative w-10 h-10 shrink-0">
                                {conv.profile_pic ? (
                                    <>
                                        <img
                                            src={getCloudflareProxiedUrl(conv.profile_pic) || conv.profile_pic}
                                            alt={conv.name || 'User'}
                                            className="w-10 h-10 rounded-full object-cover border border-white/10"
                                            onError={(e) => {
                                                e.currentTarget.style.display = 'none';
                                                const fallback = e.currentTarget.parentElement?.querySelector('.avatar-fallback') as HTMLElement;
                                                if (fallback) fallback.classList.remove('hidden');
                                            }}
                                        />
                                        <div className="avatar-fallback w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[10px] font-medium text-white/40 hidden">
                                            {getInitials(conv.name)}
                                        </div>
                                    </>
                                ) : (
                                    <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[10px] font-medium text-white/40">
                                        {getInitials(conv.name)}
                                    </div>
                                )}
                            </div>

                            {/* Info */}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-medium text-white/90 truncate font-inter tracking-tight">
                                        {conv.name || conv.psid.slice(0, 10) + '…'}
                                    </span>
                                    {conv.sentiment && (
                                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium border shrink-0 ${SENTIMENT_COLORS[conv.sentiment] || SENTIMENT_COLORS.neutral}`}>
                                            {conv.sentiment}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                    {conv.role === 'assistant' ? (
                                        <Bot className="w-3 h-3 text-violet-400/60 shrink-0" />
                                    ) : (
                                        <User className="w-3 h-3 text-white/30 shrink-0" />
                                    )}
                                    <p className="text-[11px] text-white/40 truncate font-inter">
                                        {conv.last_message.length > 50
                                            ? conv.last_message.slice(0, 50) + '…'
                                            : conv.last_message}
                                    </p>
                                </div>
                            </div>

                            {/* Timestamp & Arrow */}
                            <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className="text-[9px] text-white/25 font-mono">
                                    {timeAgo(conv.last_message_time)}
                                </span>
                                <ArrowRight className="w-3 h-3 text-white/5 group-hover:text-violet-400/40 transition-colors" />
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
