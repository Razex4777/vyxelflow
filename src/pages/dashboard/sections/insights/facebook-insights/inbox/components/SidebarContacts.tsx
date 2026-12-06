import { useRef, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Clock, ShieldOff } from 'lucide-react';
import type { InboxUser } from '@/supabase/live_inbox';
import { getCloudflareProxiedUrl } from '@/supabase';

interface SidebarContactsProps {
    users: InboxUser[];
    selectedPsid: string | null;
    isLoading: boolean;
    searchQuery: string;
    filterTab: 'all' | 'urgent' | 'approval';
    onSearchChange: (query: string) => void;
    onFilterChange: (tab: 'all' | 'urgent' | 'approval') => void;
    onSelectUser: (psid: string) => void;
}

function formatTimeAgo(timestamp?: string): string {
    if (!timestamp) return '';

    const now = new Date();
    const time = new Date(timestamp);
    const diff = Math.floor((now.getTime() - time.getTime()) / 1000);

    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

function getInitials(name: string | null): string {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return parts.map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

export default function SidebarContacts({
    users,
    selectedPsid,
    isLoading,
    searchQuery,
    filterTab,
    onSearchChange,
    onFilterChange,
    onSelectUser
}: SidebarContactsProps) {
    const prevUsersRef = useRef<Record<string, string>>({});
    const [pulsedPsids, setPulsedPsids] = useState<Set<string>>(new Set());

    // Detect new messages by comparing last_message_time
    useEffect(() => {
        const newPulses = new Set<string>();
        users.forEach(u => {
            const prevTime = prevUsersRef.current[u.psid];
            if (prevTime && u.last_message_time && prevTime !== u.last_message_time && u.last_message_role === 'user') {
                newPulses.add(u.psid);
            }
        });
        // Update ref with current times
        const nextRef: Record<string, string> = {};
        users.forEach(u => { nextRef[u.psid] = u.last_message_time || ''; });
        prevUsersRef.current = nextRef;

        if (newPulses.size > 0) {
            setPulsedPsids(newPulses);
            const timer = setTimeout(() => setPulsedPsids(new Set()), 2000);
            return () => clearTimeout(timer);
        }
    }, [users]);
    return (
        <div className="w-full lg:w-80 flex-shrink-0 flex flex-col border-r border-neutral-800/50 bg-transparent">
            <div className="p-4 border-b border-neutral-800/50 bg-neutral-900/20 backdrop-blur-sm">
                <div className="relative mb-3">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                    <input
                        type="text"
                        placeholder="Search users..."
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 text-sm rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-200 placeholder:text-neutral-500 focus:ring-1 focus:ring-neutral-700 focus:border-neutral-700 outline-none transition-all"
                    />
                </div>

                <div className="flex gap-1 p-1 bg-neutral-950/50 rounded-lg border border-neutral-800/50">
                    {(['all', 'urgent', 'approval'] as const).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => onFilterChange(tab)}
                            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${filterTab === tab
                                ? 'bg-neutral-800 text-neutral-100 shadow-sm ring-1 ring-neutral-700/50'
                                : 'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800/50'
                                }`}
                        >
                            {tab === 'all' ? 'All' : tab === 'urgent' ? 'Urgent' : 'Approvals'}
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto">
                {isLoading ? (
                    <div className="p-4 space-y-3">
                        {[...Array(5)].map((_, i) => (
                            <div key={i} className="animate-pulse flex items-center gap-3 p-3 rounded-xl bg-neutral-900/30">
                                <div className="w-10 h-10 rounded-full bg-neutral-800" />
                                <div className="flex-1 space-y-2">
                                    <div className="h-3 w-24 rounded bg-neutral-800" />
                                    <div className="h-2 w-16 rounded bg-neutral-800" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : users.length === 0 ? (
                    <div className="p-8 text-center">
                        <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-neutral-900 flex items-center justify-center border border-neutral-800">
                            <Clock className="w-4 h-4 text-neutral-500" />
                        </div>
                        <p className="text-sm text-neutral-500">No conversations yet</p>
                    </div>
                ) : (
                    <div className="p-2">
                        {users.map((user) => {
                            const isPulsing = pulsedPsids.has(user.psid);
                            return (
                            <motion.button
                                key={user.psid}
                                onClick={() => onSelectUser(user.psid)}
                                animate={isPulsing ? {
                                    boxShadow: [
                                        '0 0 0 0 rgba(197,240,74,0)',
                                        '0 0 0 4px rgba(197,240,74,0.15)',
                                        '0 0 0 0 rgba(197,240,74,0)',
                                    ],
                                } : { boxShadow: '0 0 0 0 rgba(0,0,0,0)' }}
                                transition={{ duration: 1.5, repeat: isPulsing ? 2 : 0 }}
                                className={`group w-full flex items-center gap-3 p-2.5 rounded-lg transition-all text-left mb-1 ${selectedPsid === user.psid
                                    ? 'bg-neutral-800/80 shadow-sm ring-1 ring-neutral-700/50'
                                    : 'hover:bg-neutral-900/50 border border-transparent'
                                    } ${user.is_blacklisted ? 'opacity-50' : ''}`}
                            >
                                <div className="relative flex-shrink-0">
                                    {user.profile_pic ? (
                                        <img
                                            src={getCloudflareProxiedUrl(user.profile_pic) || user.profile_pic}
                                            alt={user.name || ''}
                                            className="w-10 h-10 rounded-full object-cover ring-2 ring-neutral-800/50"
                                        />
                                    ) : (
                                        <div className="w-10 h-10 rounded-full bg-neutral-800 flex items-center justify-center text-sm font-semibold text-neutral-400 ring-2 ring-neutral-800/50">
                                            {getInitials(user.name)}
                                        </div>
                                    )}

                                    {user.is_in_urgence_protocol && (
                                        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-rose-500 rounded-full animate-pulse border border-[#121212]" />
                                    )}
                                    {user.has_pending_approval && !user.is_in_urgence_protocol && (
                                        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-amber-500 rounded-full border border-[#121212]" />
                                    )}
                                    {user.is_blacklisted && !user.is_in_urgence_protocol && !user.has_pending_approval && (
                                        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-neutral-500 rounded-full border border-[#121212]" />
                                    )}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className={`text-[13px] font-semibold truncate ${user.is_blacklisted ? 'line-through text-neutral-500' : 'text-neutral-200'}`}>
                                            {user.name || 'Unknown User'}
                                        </span>
                                        {user.is_blacklisted && (
                                            <ShieldOff className="w-3 h-3 text-neutral-500 flex-shrink-0" />
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-neutral-500 mt-0.5">
                                        <span className="truncate">
                                            {user.last_message || 'No messages yet'}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex-shrink-0 text-[10px] font-medium text-neutral-600 tracking-wide uppercase">
                                    {user.last_message_time && formatTimeAgo(user.last_message_time)}
                                </div>
                            </motion.button>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="p-3 border-t border-neutral-800/50 text-[10px] font-medium tracking-wider text-neutral-600 uppercase text-center bg-neutral-950/20">
                {users.length} conversation{users.length !== 1 ? 's' : ''}
            </div>
        </div>
    );
}
