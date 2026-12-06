import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import CountUp from 'react-countup';
import {
    Copy, Check, User, Clock, MessageSquare, Mic, Activity,
    Wrench, TrendingUp, TrendingDown, Minus, Globe, Facebook,
    Instagram, Zap, HelpCircle,
} from 'lucide-react';
import type { InboxUser, InboxMessage } from '@/supabase/live_inbox';
import { getCloudflareProxiedUrl } from '@/supabase';

interface StatsSidebarProps {
    user: InboxUser | null;
    messages: InboxMessage[];
}

function getGenderIcon(gender?: string | null) {
    switch (gender?.toLowerCase()) {
        case 'male': return { Icon: User, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20' };
        case 'female': return { Icon: User, color: 'text-pink-400', bg: 'bg-pink-500/10', border: 'border-pink-500/20' };
        default: return { Icon: User, color: 'text-neutral-400', bg: 'bg-neutral-700/30', border: 'border-neutral-700' };
    }
}

function getLocaleFlag(locale?: string | null): string {
    if (!locale) return '🏳️';
    const parts = locale.toLowerCase().split('_');
    const region = parts[1] || parts[0];
    const flagMap: Record<string, string> = {
        us: '🇺🇸', gb: '🇬🇧', uk: '🇬🇧', fr: '🇫🇷', de: '🇩🇪', es: '🇪🇸',
        it: '🇮🇹', pt: '🇵🇹', br: '🇧🇷', mx: '🇲🇽', ar: '🇦🇷', ca: '🇨🇦',
        au: '🇦🇺', jp: '🇯🇵', kr: '🇰🇷', cn: '🇨🇳', in: '🇮🇳', id: '🇮🇩',
        ph: '🇵🇭', th: '🇹🇭', vn: '🇻🇳', my: '🇲🇾', sg: '🇸🇬',
    };
    return flagMap[region] || '🏳️';
}

function formatTimezone(tz?: number[] | null): string {
    if (!tz || tz.length === 0) return 'Unknown';
    const offset = tz[0];
    const sign = offset >= 0 ? '+' : '';
    return `GMT${sign}${offset}`;
}

function formatDate(timestamp: string): string {
    const d = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function StatsSidebar({ user, messages }: StatsSidebarProps) {
    const [copied, setCopied] = useState(false);

    const stats = useMemo(() => {
        const totalMessages = messages.length;
        const userMessages = messages.filter(m => m.role === 'user');
        const assistantMessages = messages.filter(m => m.role === 'assistant');

        const positive = userMessages.filter(m => m.sentiment?.toLowerCase() === 'positive').length;
        const negative = userMessages.filter(m => ['negative', 'frustrated'].includes(m.sentiment?.toLowerCase() || '')).length;
        const neutral = userMessages.length - positive - negative;
        const sentimentPct = userMessages.length > 0
            ? Math.round((positive / userMessages.length) * 100)
            : 0;

        const voicesSent = assistantMessages.filter(m => {
            const meta = m.metadata as { voice?: boolean; type?: string; source?: string; mediaType?: string } | null;
            return m.message.includes('[VOICE]') || meta?.voice || meta?.type === 'voice'
                || (meta?.source === 'inbox_manual_reply' && meta?.mediaType === 'audio');
        }).length;

        const toolSet = new Set<string>();
        assistantMessages.forEach(m => {
            if (m.tools_used) {
                m.tools_used.split(',').map(t => t.trim()).filter(Boolean).forEach(t => toolSet.add(t));
            }
        });

        // Asked Owners: count messages with ask_owner tool or knowledge gap metadata
        const askedOwners = messages.filter(m => {
            const meta = m.metadata as { ask_owner?: boolean; knowledge_gap?: boolean; tool?: string } | null;
            return meta?.ask_owner || meta?.knowledge_gap ||
                (m.tools_used && m.tools_used.includes('ask_owner'));
        }).length;

        let voiceChanges = 0;
        const userSentiments = userMessages
            .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
            .map(m => m.sentiment?.toLowerCase() || 'neutral');
        for (let i = 1; i < userSentiments.length; i++) {
            if (userSentiments[i] !== userSentiments[i - 1]) voiceChanges++;
        }

        return {
            totalMessages,
            userMessages: userMessages.length,
            assistantMessages: assistantMessages.length,
            positive, negative, neutral, sentimentPct,
            voicesSent,
            askedOwners,
            toolsCount: toolSet.size,
            topTools: Array.from(toolSet).slice(0, 5),
            voiceChanges,
        };
    }, [messages]);

    const handleCopyPsid = async () => {
        if (!user) return;
        try {
            await navigator.clipboard.writeText(user.psid);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard can fail */ }
    };

    if (!user) {
        return (
            <div className="h-full flex items-center justify-center p-6">
                <div className="text-center">
                    <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
                        <Activity className="w-5 h-5 text-neutral-600" />
                    </div>
                    <p className="text-sm text-neutral-500">Select a conversation to view stats</p>
                </div>
            </div>
        );
    }

    const genderInfo = getGenderIcon(user.gender);
    const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || 'Unknown User';
    const avatarUrl = getCloudflareProxiedUrl(user.profile_pic);

    const timeline = messages
        .slice(-5)
        .reverse()
        .map(m => ({
            id: m.id,
            role: m.role,
            timestamp: m.timestamp,
            text: m.message.slice(0, 60) + (m.message.length > 60 ? '...' : ''),
            tools: m.tools_used ? m.tools_used.split(',').filter(Boolean).length : 0,
        }));

    const stagger = {
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { staggerChildren: 0.06 } },
    };
    const item = {
        hidden: { opacity: 0, y: 12 },
        show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const } },
    };

    return (
        <div className="h-full overflow-y-auto scrollbar-custom p-4 space-y-4">
            <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
                {/* User Profile Card */}
                <motion.div variants={item} className="rounded-2xl bg-neutral-900/40 border border-neutral-800/50 overflow-hidden">
                    <div className="p-4 flex flex-col items-center text-center">
                        <div className="relative mb-3">
                            {avatarUrl ? (
                                <img src={avatarUrl} alt={fullName} className="w-20 h-20 rounded-full object-cover ring-2 ring-neutral-700/50" />
                            ) : (
                                <div className="w-20 h-20 rounded-full bg-neutral-800 flex items-center justify-center ring-2 ring-neutral-700/50">
                                    <User className="w-8 h-8 text-neutral-500" />
                                </div>
                            )}
                            <span className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-neutral-900 flex items-center justify-center ${genderInfo.bg} ${genderInfo.border}`}>
                                <genderInfo.Icon className={`w-3.5 h-3.5 ${genderInfo.color}`} />
                            </span>
                        </div>
                        <h3 className="text-base font-bold text-neutral-100">{fullName}</h3>
                        <button onClick={handleCopyPsid} className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-neutral-500 hover:text-neutral-300 transition-colors">
                            <span className="font-mono">{user.psid.slice(0, 12)}...</span>
                            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        </button>
                    </div>
                    <div className="border-t border-neutral-800/50 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-500">Gender</span>
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md ${genderInfo.bg} ${genderInfo.border} ${genderInfo.color} font-medium capitalize`}>
                                <genderInfo.Icon className="w-3 h-3" />
                                {user.gender || 'Unknown'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-500 flex items-center gap-1.5"><Globe className="w-3 h-3" /> Locale</span>
                            <span className="text-neutral-300 font-medium">{getLocaleFlag(user.locale)} {user.locale || 'Unknown'}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-500 flex items-center gap-1.5"><Clock className="w-3 h-3" /> Timezone</span>
                            <span className="text-neutral-300 font-medium">{formatTimezone(user.timezone)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-500">Platform</span>
                            <span className="inline-flex items-center gap-1 text-neutral-300 font-medium">
                                {user.platform === 'instagram' ? <Instagram className="w-3.5 h-3.5" /> : <Facebook className="w-3.5 h-3.5" />}
                                {user.platform === 'instagram' ? 'Instagram' : 'Facebook'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-500">First seen</span>
                            <span className="text-neutral-300">{formatDate(user.first_seen)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-500">Last seen</span>
                            <span className="text-neutral-300">{formatDate(user.last_seen)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-neutral-500">Messages</span>
                            <span className="text-neutral-300 font-semibold"><CountUp end={user.message_count || 0} duration={1.2} /></span>
                        </div>
                    </div>
                </motion.div>

                {/* Conversation Stats */}
                <motion.div variants={item} className="rounded-2xl bg-neutral-900/40 border border-neutral-800/50 p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-2">
                        <Activity className="w-3.5 h-3.5" /> Conversation Stats
                    </h4>

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs text-neutral-400">Avg Sentiment</span>
                            <span className="text-sm font-bold text-emerald-400"><CountUp end={stats.sentimentPct} duration={1.2} />%</span>
                        </div>
                        <div className="flex h-2 rounded-full overflow-hidden bg-neutral-950 ring-1 ring-white/5">
                            <motion.div className="bg-emerald-500/80 h-full" initial={{ width: 0 }} animate={{ width: `${stats.userMessages > 0 ? (stats.positive / stats.userMessages) * 100 : 0}%` }} transition={{ duration: 0.8, delay: 0.2 }} />
                            <motion.div className="bg-amber-500/80 h-full" initial={{ width: 0 }} animate={{ width: `${stats.userMessages > 0 ? (stats.neutral / stats.userMessages) * 100 : 0}%` }} transition={{ duration: 0.8, delay: 0.3 }} />
                            <motion.div className="bg-rose-500/80 h-full" initial={{ width: 0 }} animate={{ width: `${stats.userMessages > 0 ? (stats.negative / stats.userMessages) * 100 : 0}%` }} transition={{ duration: 0.8, delay: 0.4 }} />
                        </div>
                        <div className="flex justify-between mt-1.5 text-[10px] text-neutral-500">
                            <span className="flex items-center gap-1"><TrendingUp className="w-2.5 h-2.5 text-emerald-500" /> {stats.positive}</span>
                            <span className="flex items-center gap-1"><Minus className="w-2.5 h-2.5 text-amber-500" /> {stats.neutral}</span>
                            <span className="flex items-center gap-1"><TrendingDown className="w-2.5 h-2.5 text-rose-500" /> {stats.negative}</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="p-2.5 rounded-lg bg-neutral-950/40 border border-neutral-800/50">
                            <div className="flex items-center gap-1.5 mb-1"><MessageSquare className="w-3 h-3 text-blue-400/70" /><span className="text-[10px] text-neutral-500">Total Messages</span></div>
                            <span className="text-lg font-bold text-neutral-100"><CountUp end={stats.totalMessages} duration={1.2} /></span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-neutral-950/40 border border-neutral-800/50">
                            <div className="flex items-center gap-1.5 mb-1"><Mic className="w-3 h-3 text-[#c5f04a]/70" /><span className="text-[10px] text-neutral-500">Voices Sent</span></div>
                            <span className="text-lg font-bold text-neutral-100"><CountUp end={stats.voicesSent} duration={1.2} /></span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-neutral-950/40 border border-neutral-800/50">
                            <div className="flex items-center gap-1.5 mb-1"><Wrench className="w-3 h-3 text-amber-400/70" /><span className="text-[10px] text-neutral-500">Tools Used</span></div>
                            <span className="text-lg font-bold text-neutral-100"><CountUp end={stats.toolsCount} duration={1.2} /></span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-neutral-950/40 border border-neutral-800/50">
                            <div className="flex items-center gap-1.5 mb-1"><Zap className="w-3 h-3 text-purple-400/70" /><span className="text-[10px] text-neutral-500">Voice Changes</span></div>
                            <span className="text-lg font-bold text-neutral-100"><CountUp end={stats.voiceChanges} duration={1.2} /></span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-neutral-950/40 border border-neutral-800/50">
                            <div className="flex items-center gap-1.5 mb-1"><HelpCircle className="w-3 h-3 text-rose-400/70" /><span className="text-[10px] text-neutral-500">Asked Owners</span></div>
                            <span className="text-lg font-bold text-neutral-100"><CountUp end={stats.askedOwners} duration={1.2} /></span>
                        </div>
                    </div>

                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-neutral-950/40 border border-neutral-800/50">
                        <span className="text-xs text-neutral-400">Urgence Protocol</span>
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium ${user.is_in_urgence_protocol ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${user.is_in_urgence_protocol ? 'bg-rose-400' : 'bg-emerald-400'} animate-pulse`} />
                            {user.is_in_urgence_protocol ? 'Active' : 'Inactive'}
                        </span>
                    </div>

                    {stats.topTools.length > 0 && (
                        <div className="pt-1">
                            <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Top Tools</span>
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                                {stats.topTools.map((tool, i) => (
                                    <span key={i} className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-neutral-800/50 text-neutral-400 border border-neutral-700/50">{tool}</span>
                                ))}
                            </div>
                        </div>
                    )}
                </motion.div>

                {/* Activity Timeline */}
                <motion.div variants={item} className="rounded-2xl bg-neutral-900/40 border border-neutral-800/50 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-2 mb-3">
                        <Clock className="w-3.5 h-3.5" /> Recent Activity
                    </h4>
                    <div className="space-y-2.5">
                        {timeline.length === 0 ? (
                            <p className="text-xs text-neutral-600 text-center py-2">No activity yet</p>
                        ) : timeline.map((event) => (
                            <div key={event.id} className="flex items-start gap-2.5">
                                <div className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center ${event.role === 'user' ? 'bg-neutral-800 border border-neutral-700' : 'bg-emerald-500/10 border border-emerald-500/20'}`}>
                                    {event.role === 'user' ? <User className="w-3 h-3 text-neutral-400" /> : <MessageSquare className="w-3 h-3 text-emerald-400" />}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[11px] text-neutral-300 leading-snug truncate">{event.text}</p>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        <span className="text-[10px] text-neutral-600">{formatDate(event.timestamp)}</span>
                                        {event.tools > 0 && (
                                            <span className="text-[10px] text-amber-500/70 flex items-center gap-0.5"><Wrench className="w-2.5 h-2.5" /> {event.tools}</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </motion.div>
            </motion.div>
        </div>
    );
}
