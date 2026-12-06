import { Card } from '@/global/components/ui';
import { supabase } from '@/supabase/core';
import { useEffect, useState, useMemo } from 'react';
import { Duration, getDateThreshold } from './ToolsUtilizationChart';

interface Props {
    pageId?: string;
    refreshKey?: number;
    duration: Duration;
}

interface SentimentLog {
    sentiment: string | null;
}

const RINGS = [
    { key: 'positive', label: 'Positive', color: '#10b981', radius: 82 },
    { key: 'neutral',  label: 'Neutral',  color: '#8b5cf6', radius: 66 },
    { key: 'negative', label: 'Negative', color: '#ef4444', radius: 50 },
] as const;

export const SentimentRingChart = ({ pageId, refreshKey, duration }: Props) => {
    const [sentiments, setSentiments] = useState({
        positive: 0,
        neutral: 0,
        negative: 0,
        isLoading: true,
    });
    const [hoveredRing, setHoveredRing] = useState<string | null>(null);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setMounted(true), 50);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        let cancelled = false;

        const fetchSentiments = async () => {
            if (!pageId) {
                if (!cancelled) setSentiments(prev => ({ ...prev, isLoading: false }));
                return;
            }

            const cacheKey = `cache:sentiments:${pageId}:${duration}`;
            try {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (!cancelled) setSentiments({ ...parsed, isLoading: false });
                } else {
                    if (!cancelled) setSentiments(prev => ({ ...prev, isLoading: true }));
                }
            } catch {
                if (!cancelled) setSentiments(prev => ({ ...prev, isLoading: true }));
            }

            try {
                const threshold = getDateThreshold(duration);

                const { data, error } = await supabase
                    .from('chat_logs')
                    .select('sentiment')
                    .eq('page_id', pageId)
                    .gte('timestamp', threshold);

                if (error) throw error;
                if (cancelled) return;

                const counts = { positive: 0, neutral: 0, negative: 0, unclassified: 0 };
                const logs = data as SentimentLog[] | null;
                (logs || []).forEach(log => {
                    const s = log.sentiment?.toLowerCase();
                    if (s === 'positive') counts.positive++;
                    else if (s === 'negative') counts.negative++;
                    else if (s === 'neutral') counts.neutral++;
                    else if (s) counts.unclassified++;
                });

                const newSentiments = {
                    positive: counts.positive,
                    neutral: counts.neutral + counts.unclassified,
                    negative: counts.negative,
                };

                try {
                    localStorage.setItem(`cache:sentiments:${pageId}:${duration}`, JSON.stringify(newSentiments));
                } catch { }

                if (!cancelled) {
                    setSentiments({ ...newSentiments, isLoading: false });
                }
            } catch (error) {
                console.error('Error fetching sentiments:', error);
                if (!cancelled) setSentiments(prev => ({ ...prev, isLoading: false }));
            }
        };

        fetchSentiments();
        return () => { cancelled = true; };
    }, [pageId, refreshKey, duration]);

    const total = sentiments.positive + sentiments.neutral + sentiments.negative || 1;
    const percentages = useMemo(() => ({
        positive: Math.round((sentiments.positive / total) * 100),
        neutral: Math.round((sentiments.neutral / total) * 100),
        negative: Math.round((sentiments.negative / total) * 100),
    }), [sentiments, total]);

    const rawTotal = sentiments.positive + sentiments.neutral + sentiments.negative;
    const healthScore = rawTotal > 0
        ? Math.round(((sentiments.positive * 100) + (sentiments.neutral * 50)) / rawTotal)
        : 0;

    const sentimentAccent =
        healthScore >= 60 ? '#10b981'
        : healthScore >= 40 ? '#fbbf24'
        : '#ef4444';

    let overallTone = 'NEUTRAL';
    let toneColor = 'text-white/50 bg-white/10 border border-white/20';

    if (percentages.positive > percentages.neutral && percentages.positive > percentages.negative) {
        overallTone = 'OVERALL POSITIVE';
        toneColor = 'text-emerald-300 bg-emerald-500/20 border border-emerald-500/20';
    } else if (percentages.negative > percentages.positive && percentages.negative > percentages.neutral) {
        overallTone = 'OVERALL NEGATIVE';
        toneColor = 'text-red-300 bg-red-500/20 border border-red-500/20';
    }

    const ringData = RINGS.map(ring => ({
        ...ring,
        count: sentiments[ring.key as keyof typeof sentiments] as number,
        percent: percentages[ring.key as keyof typeof percentages],
    }));

    return (
        <Card className="p-5 sm:p-6 bg-[#1a1b23] border border-white/[0.04] relative overflow-hidden">
            {/* Subtle radial gradient backdrop */}
            <div
                className="absolute inset-0 pointer-events-none"
                style={{
                    background: `radial-gradient(circle at 50% 40%, ${sentimentAccent}06 0%, transparent 70%)`,
                }}
            />

            {/* Header */}
            <div className="relative z-10 mb-5 sm:mb-6 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white tracking-tight">
                    Audience Sentiment
                </h3>
                <div className={`text-[10px] px-2.5 py-1 rounded-full font-semibold tracking-wide ${toneColor}`}>
                    {sentiments.isLoading ? 'ANALYZING...' : overallTone}
                </div>
            </div>

            {/* Orbital Ring Chart */}
            <div className="relative flex items-center justify-center py-2">
                {sentiments.isLoading ? (
                    <div className="h-48 flex items-center justify-center">
                        <div className="flex gap-1.5">
                            {[0, 1, 2].map(i => (
                                <div
                                    key={i}
                                    className="w-2 h-2 rounded-full"
                                    style={{
                                        backgroundColor: RINGS[i].color,
                                        opacity: 0.4,
                                        animation: 'pulse 1.2s ease-in-out infinite',
                                        animationDelay: `${i * 0.15}s`,
                                    }}
                                />
                            ))}
                        </div>
                    </div>
                ) : rawTotal === 0 ? (
                    <div className="h-48 flex flex-col items-center justify-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-white/[0.04] flex items-center justify-center border border-white/[0.06]">
                            <svg className="w-5 h-5 text-white/15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                                <circle cx="12" cy="12" r="10" />
                                <path d="M12 8v4M12 16h.01" />
                            </svg>
                        </div>
                        <p className="text-white/25 text-xs tracking-widest uppercase">No sentiment data yet</p>
                    </div>
                ) : (
                    <svg viewBox="0 0 200 200" className="w-48 h-48 sm:w-56 sm:h-56">
                        <defs>
                            {ringData.map(ring => (
                                <filter key={`glow-${ring.key}`} id={`glow-${ring.key}`}>
                                    <feGaussianBlur stdDeviation="3" result="blur" />
                                    <feMerge>
                                        <feMergeNode in="blur" />
                                        <feMergeNode in="SourceGraphic" />
                                    </feMerge>
                                </filter>
                            ))}
                        </defs>

                        <g transform="rotate(-90 100 100)">
                            {ringData.map((ring, i) => {
                                const circumference = 2 * Math.PI * ring.radius;
                                const isHovered = hoveredRing === ring.key;
                                const targetOffset = mounted ? circumference * (1 - ring.percent / 100) : circumference;

                                return (
                                    <g key={ring.key}>
                                        {/* Background track */}
                                        <circle
                                            cx="100"
                                            cy="100"
                                            r={ring.radius}
                                            fill="none"
                                            stroke="white"
                                            strokeWidth="7"
                                            opacity="0.03"
                                        />
                                        {/* Active arc */}
                                        <circle
                                            cx="100"
                                            cy="100"
                                            r={ring.radius}
                                            fill="none"
                                            stroke={ring.color}
                                            strokeWidth="7"
                                            strokeLinecap="round"
                                            strokeDasharray={circumference}
                                            strokeDashoffset={targetOffset}
                                            filter={isHovered ? `url(#glow-${ring.key})` : undefined}
                                            opacity={isHovered ? 1 : 0.8}
                                            style={{
                                                transition: `stroke-dashoffset 1.2s cubic-bezier(0.25, 0.46, 0.45, 0.94) ${i * 200}ms`,
                                                cursor: 'pointer',
                                            }}
                                            onMouseEnter={() => setHoveredRing(ring.key)}
                                            onMouseLeave={() => setHoveredRing(null)}
                                        />
                                    </g>
                                );
                            })}
                        </g>

                        {/* Center: Health Score */}
                        <text
                            x="100"
                            y="93"
                            textAnchor="middle"
                            fill={sentimentAccent}
                            fontSize="32"
                            fontWeight="800"
                            fontFamily="system-ui"
                        >
                            {healthScore}
                        </text>
                        <text
                            x="100"
                            y="112"
                            textAnchor="middle"
                            fill="white"
                            fontSize="8"
                            fontWeight="600"
                            fontFamily="system-ui"
                            letterSpacing="1.5"
                            opacity="0.3"
                        >
                            HEALTH SCORE
                        </text>
                    </svg>
                )}

                {/* Hover tooltip overlay */}
                {hoveredRing && !sentiments.isLoading && rawTotal > 0 && (() => {
                    const ring = ringData.find(r => r.key === hoveredRing);
                    if (!ring) return null;
                    return (
                        <div className="absolute top-1 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-white/10 backdrop-blur-md border border-white/10 text-xs font-bold whitespace-nowrap pointer-events-none"
                            style={{ color: ring.color }}>
                            {ring.label}: {ring.percent}% ({ring.count})
                        </div>
                    );
                })()}
            </div>

            {/* Legend row */}
            {!sentiments.isLoading && rawTotal > 0 && (
                <div className="relative z-10 mt-4 flex items-center justify-center gap-4 sm:gap-5 flex-wrap">
                    {ringData.map(ring => (
                        <div
                            key={ring.key}
                            className="flex items-center gap-1.5 cursor-pointer group"
                            onMouseEnter={() => setHoveredRing(ring.key)}
                            onMouseLeave={() => setHoveredRing(null)}
                        >
                            <span
                                className="w-2 h-2 rounded-full transition-transform duration-200 group-hover:scale-125"
                                style={{ backgroundColor: ring.color, boxShadow: `0 0 6px ${ring.color}40` }}
                            />
                            <span className="text-[11px] text-neutral-400 font-medium group-hover:text-white transition-colors">
                                {ring.label}
                            </span>
                            <span className="text-[11px] text-white font-semibold tabular-nums">
                                {ring.count.toLocaleString()}
                            </span>
                        </div>
                    ))}
                </div>
            )}

            <style>{`
                @keyframes pulse {
                    0%, 100% { opacity: 0.4; transform: scale(1); }
                    50% { opacity: 1; transform: scale(1.3); }
                }
            `}</style>
        </Card>
    );
};
