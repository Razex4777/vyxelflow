import { Users, Bot, Clock, Zap } from 'lucide-react';
import { Card } from '@/global/components/ui';
import { supabase } from '@/supabase/core';
import { useEffect, useState } from 'react';
import { Duration, getDateThreshold } from './ToolsUtilizationChart';

interface Props {
    pageId?: string;
    refreshKey?: number;
    duration: Duration;
}

interface HeroLog {
    user_sender_id: string | null;
    role: string | null;
    tools_used: any | null;
}

export const OverviewHeroMetrics = ({ pageId, refreshKey, duration }: Props) => {
    const [stats, setStats] = useState({
        uniqueUsers: 0,
        messagesHandled: 0,
        toolActions: 0,
        isLoading: false
    });

    useEffect(() => {
        let cancelled = false;

        const fetchStats = async () => {
            if (!pageId) {
                if (!cancelled) setStats(prev => ({ ...prev, isLoading: false }));
                return;
            }

            // Quick load from cache
            const cacheKey = `cache:heroMetrics:${pageId}:${duration}`;
            try {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (!cancelled) setStats(parsed);
                } else {
                    if (!cancelled) setStats(prev => ({ ...prev, isLoading: true }));
                }
            } catch {
                if (!cancelled) setStats(prev => ({ ...prev, isLoading: true }));
            }

            try {
                const threshold = getDateThreshold(duration);

                // Query chat_logs for time-based metrics
                const { data, error } = await supabase
                    .from('chat_logs')
                    .select('user_sender_id, role, tools_used')
                    .eq('page_id', pageId)
                    .gte('timestamp', threshold);

                if (error) throw error;
                if (cancelled) return;

                const logs = data as HeroLog[] | null;

                const uniqueUsers = new Set();
                let messagesHandled = 0;
                let toolActions = 0;

                (logs || []).forEach(log => {
                    if (log.user_sender_id) uniqueUsers.add(log.user_sender_id);
                    if (log.role === 'assistant') messagesHandled++;
                    if (log.tools_used) toolActions++;
                });

                const newStats = {
                    uniqueUsers: uniqueUsers.size,
                    messagesHandled,
                    toolActions,
                    isLoading: false
                };

                // Cache the fresh data
                try {
                    localStorage.setItem(cacheKey, JSON.stringify(newStats));
                } catch { }

                if (!cancelled) {
                    setStats(newStats);
                }
            } catch (error) {
                console.error('Error fetching hero metrics:', error);
                if (!cancelled) {
                    setStats(prev => ({ ...prev, isLoading: false }));
                }
            }
        };

        fetchStats();
        return () => { cancelled = true; };
    }, [pageId, refreshKey, duration]);

    // Time Saved by AI: 2 minutes per message handled
    const timeSavedMinutes = stats.messagesHandled * 2;
    const hours = timeSavedMinutes / 60;
    const timeSavedDisplay = timeSavedMinutes >= 60
        ? `${hours % 1 === 0 ? hours.toFixed(0) : hours.toFixed(1)} hrs`
        : `${timeSavedMinutes} min`;

    // AI Conversion Rate: (tool actions / unique users) * 100, capped at 100%
    const rawRate = stats.uniqueUsers > 0
        ? (stats.toolActions / stats.uniqueUsers) * 100
        : 0;
    const conversionRate = Math.min(Math.round(rawRate), 100);

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 min-w-0">
            <MetricCard
                title="Unique Users Engaged"
                value={stats.isLoading ? '...' : stats.uniqueUsers.toLocaleString()}
                subtext="Total unique interactions"
                icon={<Users className="w-5 h-5 text-[#c5f04a]" />}
            />

            <MetricCard
                title="Messages Handled (AI)"
                value={stats.isLoading ? '...' : stats.messagesHandled.toLocaleString()}
                subtext="Total automated responses"
                icon={<Bot className="w-5 h-5 text-[#c5f04a]" />}
            />

            <MetricCard
                title="Time Saved by AI"
                value={stats.isLoading ? '...' : timeSavedDisplay}
                subtext="Estimated manual effort saved"
                icon={<Clock className="w-5 h-5 text-[#c5f04a]" />}
            />

            <MetricCard
                title="AI Conversion Rate"
                value={stats.isLoading ? '...' : `${conversionRate}%`}
                subtext="Users triggering tool actions"
                icon={<Zap className="w-5 h-5 text-[#c5f04a]" />}
            />
        </div>
    );
};

const MetricCard = ({ title, value, subtext, icon }: any) => {
    return (
        <Card className="p-5 sm:p-6 bg-[#1a1b23] border border-white/[0.04] shadow-[0_2px_20px_-4px_rgba(197,240,74,0.08)] hover:shadow-[0_4px_30px_-4px_rgba(197,240,74,0.15)] relative overflow-hidden group transition-all duration-300">
            <div className="absolute inset-0 bg-gradient-to-tr from-[#c5f04a]/0 to-[#c5f04a]/[0.02] opacity-0 group-hover:opacity-100 transition-opacity" />

            <div className="flex items-start justify-between relative z-10">
                <div>
                    <p className="text-neutral-500 text-xs uppercase tracking-widest font-medium mb-1">
                        {title}
                    </p>
                    <div className="flex items-baseline gap-2">
                        <h3 className="text-3xl font-bold text-white tracking-tight">
                            {value}
                        </h3>
                    </div>
                    <p className="text-neutral-500 text-xs font-medium mt-2">
                        {subtext}
                    </p>
                </div>

                <div className="p-3 rounded-xl bg-[#c5f04a]/[0.06] border border-[#c5f04a]/10 shadow-[0_0_20px_rgba(197,240,74,0.05)]">
                    {icon}
                </div>
            </div>
        </Card>
    );
};
