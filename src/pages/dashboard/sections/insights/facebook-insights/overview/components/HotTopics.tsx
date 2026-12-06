import { Card } from '@/global/components/ui';
import { supabase } from '@/supabase/core';
import { useEffect, useState } from 'react';
import CrystalLoader from '@/global/components/ui/CrystalLoader';
import {
    ShoppingCart, HelpCircle, Wrench, CreditCard,
    Star, MessageCircle, AlertTriangle, ShieldBan, Flame
} from 'lucide-react';

// ── Intent Taxonomy ──

interface IntentConfig {
    label: string;
    icon: React.ReactNode;
    color: string;       // Tailwind text color
    barColor: string;    // Tailwind bg color for the bar
}

const INTENT_CONFIG: Record<string, IntentConfig> = {
    'Lead/Sales': { label: 'Leads & Sales', icon: <ShoppingCart className="w-3.5 h-3.5" />, color: 'text-emerald-400', barColor: 'bg-emerald-500' },
    'Inquiry/Info': { label: 'Inquiries', icon: <HelpCircle className="w-3.5 h-3.5" />, color: 'text-blue-400', barColor: 'bg-blue-500' },
    'Support/Issue': { label: 'Support Issues', icon: <Wrench className="w-3.5 h-3.5" />, color: 'text-orange-400', barColor: 'bg-orange-500' },
    'Account/Billing': { label: 'Account & Billing', icon: <CreditCard className="w-3.5 h-3.5" />, color: 'text-violet-400', barColor: 'bg-violet-500' },
    'Feedback/Review': { label: 'Feedback & Reviews', icon: <Star className="w-3.5 h-3.5" />, color: 'text-amber-400', barColor: 'bg-amber-500' },
    'General/Greeting': { label: 'General Chat', icon: <MessageCircle className="w-3.5 h-3.5" />, color: 'text-sky-400', barColor: 'bg-sky-500' },
    'Urgent': { label: 'Urgent', icon: <AlertTriangle className="w-3.5 h-3.5" />, color: 'text-red-400', barColor: 'bg-red-500' },
    'Spam/Junk': { label: 'Spam & Junk', icon: <ShieldBan className="w-3.5 h-3.5" />, color: 'text-zinc-400', barColor: 'bg-zinc-500' },
};

const DEFAULT_CONFIG: IntentConfig = {
    label: 'Other',
    icon: <MessageCircle className="w-3.5 h-3.5" />,
    color: 'text-white/50',
    barColor: 'bg-white/30',
};

// ── Component ──

import { Duration, getDateThreshold } from './ToolsUtilizationChart';

// ... (config remains same)

interface IntentLog {
    metadata: {
        intent?: string;
    };
}

interface Props {
    pageId?: string;
    refreshKey?: number;
    duration: Duration;
}

export const HotTopics = ({ pageId, refreshKey, duration }: Props) => {
    const [topics, setTopics] = useState<Record<string, number>>({});
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        const fetchTopics = async () => {
            if (!pageId) {
                if (!cancelled) setIsLoading(false);
                return;
            }

            const cacheKey = `cache:hotTopics:${pageId}:${duration}`;
            try {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (!cancelled) {
                        setTopics(parsed);
                        setIsLoading(false);
                    }
                } else {
                    if (!cancelled) setIsLoading(true);
                }
            } catch {
                if (!cancelled) setIsLoading(true);
            }

            try {
                const threshold = getDateThreshold(duration);
                const { data, error } = await supabase
                    .from('chat_logs')
                    .select('metadata')
                    .eq('page_id', pageId)
                    .eq('role', 'user')
                    .not('metadata', 'is', null)
                    .gte('timestamp', threshold);

                if (error) throw error;
                if (cancelled) return;

                const logs = data as IntentLog[];
                const distribution: Record<string, number> = {};
                (logs || []).forEach(log => {
                    const intent = log.metadata?.intent;
                    if (intent) {
                        distribution[intent] = (distribution[intent] || 0) + 1;
                    }
                });

                try {
                    localStorage.setItem(`cache:hotTopics:${pageId}:${duration}`, JSON.stringify(distribution));
                } catch { }

                if (!cancelled) {
                    setTopics(distribution);
                }
            } catch (error) {
                console.error('Error fetching topics:', error);
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        };

        fetchTopics();
        return () => { cancelled = true; };
    }, [pageId, refreshKey, duration]);

    // Sort entries by count descending
    const sorted = Object.entries(topics)
        .filter(([, count]) => count > 0)
        .sort(([, a], [, b]) => b - a);

    const maxCount = sorted.length > 0 ? sorted[0][1] : 1;
    const totalMessages = sorted.reduce((sum, [, count]) => sum + count, 0);

    return (
        <Card className="p-5 bg-[#202128] border border-white/10 relative overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-orange-400" />
                    <h3 className="text-sm font-orbitron font-bold text-white tracking-wide">
                        Hot Topics
                    </h3>
                </div>
                {totalMessages > 0 && (
                    <span className="text-[10px] font-mono text-white/30">
                        {totalMessages} classified
                    </span>
                )}
            </div>

            {/* Loading */}
            {isLoading && (
                <div className="flex items-center justify-center py-10">
                    <CrystalLoader size={60} />
                </div>
            )}

            {/* Empty */}
            {!isLoading && sorted.length === 0 && (
                <div className="text-center py-10">
                    <Flame className="w-6 h-6 text-white/10 mx-auto mb-2" />
                    <p className="text-xs text-white/30 font-inter">
                        No intent data yet. Topics appear as conversations are analyzed.
                    </p>
                </div>
            )}

            {/* Bar chart */}
            {!isLoading && sorted.length > 0 && (
                <div className="space-y-3">
                    {sorted.map(([intent, count], index) => {
                        const config = INTENT_CONFIG[intent] || DEFAULT_CONFIG;
                        const percentage = Math.round((count / totalMessages) * 100);
                        const barWidth = Math.max(4, Math.round((count / maxCount) * 100));

                        return (
                            <div
                                key={intent}
                                className="group"
                                style={{ animationDelay: `${index * 60}ms` }}
                            >
                                <div className="flex items-center justify-between mb-1">
                                    <div className={`flex items-center gap-2 ${config.color}`}>
                                        {config.icon}
                                        <span className="text-xs font-inter font-medium text-white/80">
                                            {config.label}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[11px] font-mono text-white/40">
                                            {count}
                                        </span>
                                        <span className={`text-[10px] font-mono font-medium ${config.color}`}>
                                            {percentage}%
                                        </span>
                                    </div>
                                </div>
                                <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full rounded-full ${config.barColor} opacity-70 group-hover:opacity-100 transition-all duration-700 ease-out`}
                                        style={{ width: `${barWidth}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </Card>
    );
};
