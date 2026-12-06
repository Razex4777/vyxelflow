import { useState, useEffect, useCallback } from 'react';
import { OverviewHeroMetrics } from './components/OverviewHeroMetrics';
import { SentimentRingChart } from './components/SentimentRingChart';
import { ToolsUtilizationChart } from './components/ToolsUtilizationChart';
import { ContentPerformance } from './components/ContentPerformance';
import { HotTopics } from './components/HotTopics';
import { LastConversations } from './components/LastConversations';
import { RefreshCw, Component } from 'lucide-react';
import { usePage } from '@/global/contexts/PageContext';
import { supabase } from '@/supabase/core';
import { Duration, DURATION_OPTIONS } from './components/ToolsUtilizationChart';

const FacebookInsightsOverview = () => {
    const { selectedPage } = usePage();
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [duration, setDuration] = useState<Duration>('7d');

    // Realtime subscription — auto-refresh all components when insights row updates
    const bumpRefresh = useCallback(() => setRefreshKey(prev => prev + 1), []);

    useEffect(() => {
        if (!selectedPage?.page_id) return;

        const channel = supabase
            .channel(`insights:${selectedPage.page_id}`)
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'facebook_page_insights',
                    filter: `page_id=eq.${selectedPage.page_id}`,
                },
                bumpRefresh
            )
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'facebook_page_insights',
                    filter: `page_id=eq.${selectedPage.page_id}`,
                },
                bumpRefresh
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [selectedPage?.page_id, bumpRefresh]);

    const handleRefresh = () => {
        setIsRefreshing(true);
        setRefreshKey(prev => prev + 1);
        setTimeout(() => setIsRefreshing(false), 1500);
    };

    if (!selectedPage) {
        return (
            <div className="flex flex-col items-center justify-center p-12 text-center h-[60vh] animate-in fade-in zoom-in-95 duration-500">
                <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mb-6 border border-white/10 shadow-[0_0_30px_rgba(255,255,255,0.05)]">
                    <Component className="w-8 h-8 text-white/30" />
                </div>
                <h2 className="text-xl font-orbitron font-bold text-white mb-3 tracking-wide">Select a Page</h2>
                <p className="text-white/60 font-inter max-w-sm leading-relaxed">
                    Choose a connected Facebook page from your dashboard navigation to view and unlock its specialized intelligence and AI metrics.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-10 overflow-x-hidden animate-in fade-in duration-500">
            {/* Header Section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-white tracking-tight">Facebook Intelligence</h1>
                    <p className="text-neutral-500 text-sm mt-1 font-medium">
                        Real-time analytics for <span className="text-white font-medium">{selectedPage.page_name || 'Selected Page'}</span> across AI automation, audience engagement, and post performance.
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    {/* Duration Selector */}
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-[#202128] border border-white/[0.04]">
                        {DURATION_OPTIONS.map(opt => (
                            <button
                                key={opt.value}
                                onClick={() => setDuration(opt.value)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${duration === opt.value
                                    ? 'bg-[#c5f04a]/10 text-[#c5f04a] shadow-sm border border-[#c5f04a]/20'
                                    : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
                                    }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={handleRefresh}
                        disabled={isRefreshing}
                        className="flex items-center gap-2 px-4 py-2 bg-[#202128] hover:bg-[#252630] border border-white/[0.04] rounded-xl text-neutral-300 transition-all text-sm disabled:opacity-50 hover:shadow-[0_0_15px_rgba(197,240,74,0.05)]"
                    >
                        <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                        {isRefreshing ? 'Syncing...' : 'Sync'}
                    </button>
                </div>
            </div>

            {/* Hero Metrics (Top Level Stats) */}
            <OverviewHeroMetrics pageId={selectedPage.page_id} refreshKey={refreshKey} duration={duration} />

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 min-w-0">
                {/* Left Column - Main Content */}
                <div className="xl:col-span-2 space-y-6 min-w-0">
                    <ContentPerformance />
                    <LastConversations pageId={selectedPage.page_id} refreshKey={refreshKey} duration={duration} />
                    <HotTopics pageId={selectedPage.page_id} refreshKey={refreshKey} duration={duration} />
                    <ToolsUtilizationChart pageId={selectedPage.page_id} refreshKey={refreshKey} duration={duration} />
                </div>

                {/* Right Sidebar */}
                <div className="space-y-6 min-w-0">
                    <SentimentRingChart pageId={selectedPage.page_id} refreshKey={refreshKey} duration={duration} />
                </div>
            </div>
        </div>
    );
};

export default FacebookInsightsOverview;
