/**
 * ToolsUtilizationChart
 * Modern radial bar chart — concentric arcs per MCP tool.
 * Sources data from chat_logs for time-based filtering.
 * Filters out protocol names and approval/rejection prefixes.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '@/global/components/ui';
import { supabase } from '@/supabase/core';
import { useEffect, useState } from 'react';
import { Zap, Search, Globe, Code, Database, Wrench, Activity } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════
// TYPES & CONSTANTS
// ═══════════════════════════════════════════════════════════════

interface Props {
    pageId?: string;
    refreshKey?: number;
    duration: Duration;
}

export type Duration = '24h' | '7d' | '30d' | 'year';

interface ToolEntry {
    name: string;
    count: number;
}

const PROTOCOL_NAMES = new Set([
    'anticipatory_soul',
    'anticipatory soul',
    'urgence',
    'anti_spam',
    'engagement',
    'comment_bridge',
    'anticipatory_soul_text',
    'anticipatory soul text',
]);

const STRIP_PREFIXES = ['approval:', 'approved:', 'rejected:', 'pending:'];

const ARC_COLORS = [
    '#8b5cf6', // indigo
    '#c5f04a', // lime
    '#0ea5e9', // sky
    '#f43f5e', // rose
    '#eab308', // yellow
    '#a855f7', // purple
    '#14b8a6', // teal
    '#f97316', // orange
];

const MAX_TOOLS = 8;
const BASE_RADIUS = 84;
const RADIUS_STEP = 10;
const STROKE_WIDTH = 7;

export const DURATION_OPTIONS: { value: Duration; label: string }[] = [
    { value: '24h', label: '24h' },
    { value: '7d', label: '7d' },
    { value: '30d', label: '30d' },
    { value: 'year', label: 'Year' },
];

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function getToolIcon(name: string) {
    const lower = name.toLowerCase();
    if (lower.includes('search') || lower.includes('suggest')) return Search;
    if (lower.includes('scrape') || lower.includes('crawl')) return Globe;
    if (lower.includes('extract') || lower.includes('map')) return Database;
    if (lower.includes('code') || lower.includes('execute')) return Code;
    return Wrench;
}

function cleanToolName(raw: string): string | null {
    let cleaned = raw.trim();
    for (const prefix of STRIP_PREFIXES) {
        if (cleaned.toLowerCase().startsWith(prefix)) {
            cleaned = cleaned.slice(prefix.length).trim();
        }
    }
    cleaned = cleaned.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    return cleaned;
}

function formatToolName(raw: string): string {
    return raw.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function getDateThreshold(duration: Duration): string {
    const now = new Date();
    switch (duration) {
        case '24h': now.setHours(now.getHours() - 24); break;
        case '7d': now.setDate(now.getDate() - 7); break;
        case '30d': now.setDate(now.getDate() - 30); break;
        case 'year': now.setFullYear(now.getFullYear() - 1); break;
    }
    return now.toISOString();
}

export { getDateThreshold };

// ═══════════════════════════════════════════════════════════════
// SKELETON
// ═══════════════════════════════════════════════════════════════

const ToolsSkeleton = () => (
    <div className="flex flex-col items-center justify-center h-56 sm:h-64 gap-6 w-full py-4">
        <div className="relative w-40 h-40 flex items-center justify-center">
            {[0, 1, 2].map((i) => (
                <motion.div
                    key={`skel-ring-${i}`}
                    className="absolute inset-0 rounded-full border-2 border-dashed border-indigo-500/20"
                    style={{
                        width: `${100 - i * 20}%`,
                        height: `${100 - i * 20}%`,
                        margin: 'auto'
                    }}
                    animate={{ rotate: i % 2 === 0 ? 360 : -360 }}
                    transition={{ duration: 15 + i * 5, repeat: Infinity, ease: 'linear' }}
                />
            ))}
            <motion.div 
                className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center shadow-[0_0_15px_rgba(99,102,241,0.2)]"
                animate={{ scale: [0.95, 1.05, 0.95], opacity: [0.6, 1, 0.6] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            >
                <Zap className="w-5 h-5 text-indigo-400" />
            </motion.div>
        </div>
        <div className="flex flex-col items-center gap-2">
            <div className="w-24 h-3 bg-white/5 rounded-md overflow-hidden relative">
                <motion.div 
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                    animate={{ x: ['-100%', '100%'] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                />
            </div>
            <div className="w-32 h-2 bg-white/5 rounded-md overflow-hidden relative">
                 <motion.div 
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                    animate={{ x: ['-100%', '100%'] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
                />
            </div>
        </div>
    </div>
);

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

export const ToolsUtilizationChart = ({ pageId, refreshKey, duration }: Props) => {
    const [toolsData, setToolsData] = useState<ToolEntry[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);
    const [hoveredTool, setHoveredTool] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;

        const fetchTools = async () => {
            if (!pageId) {
                if (!cancelled) setIsLoading(false);
                return;
            }

            if (!cancelled && !hasInitiallyLoaded) setIsLoading(true);

            try {
                const threshold = getDateThreshold(duration);

                const { data: logs, error } = await supabase
                    .from('chat_logs')
                    .select('tools_used')
                    .eq('page_id', pageId)
                    .gte('timestamp', threshold)
                    .not('tools_used', 'is', null) as { data: { tools_used: string | null }[] | null; error: any };

                if (error) {
                    console.error('[ToolsUtilization] Error fetching:', error);
                    if (!cancelled) setToolsData([]);
                    return;
                }
                if (cancelled) return;

                const counts: Record<string, number> = {};
                for (const log of logs || []) {
                    if (!log.tools_used) continue;
                    const cleaned = cleanToolName(log.tools_used);
                    if (!cleaned) continue;

                    const key = cleaned.toLowerCase();
                    if (PROTOCOL_NAMES.has(key)) continue;

                    counts[key] = (counts[key] || 0) + 1;
                }

                const sorted = Object.entries(counts)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, MAX_TOOLS)
                    .map(([name, count]) => ({ name, count }));

                if (!cancelled) {
                    setToolsData(sorted);
                    setHasInitiallyLoaded(true);
                }
            } catch (err) {
                console.error('[ToolsUtilization] Error:', err);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        fetchTools();
        return () => { cancelled = true; };
    }, [pageId, refreshKey, duration]);

    const maxCount = toolsData.length > 0 ? Math.max(...toolsData.map(t => t.count)) : 1;
    const totalCalls = toolsData.reduce((sum, t) => sum + t.count, 0);

    return (
        <Card className="p-5 sm:p-6 bg-[#121319] border border-white/[0.05] relative overflow-hidden group min-h-[400px] flex flex-col">
            {/* Ambient Glowing Background */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-[80px] pointer-events-none opacity-40 group-hover:opacity-70 transition-opacity duration-1000" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-[#c5f04a]/5 rounded-full blur-[60px] pointer-events-none opacity-40 group-hover:opacity-70 transition-opacity duration-1000 delay-100" />

            {/* Grid Pattern */}
            <div className="absolute inset-0 pointer-events-none opacity-[0.015]" style={{ backgroundImage: 'linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)', backgroundSize: '32px 32px' }} />

            {/* Header */}
            <div className="relative z-10 flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#1a1b23] border border-white/10 flex items-center justify-center shadow-inner relative overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/20 to-transparent" />
                        <Zap className="w-4 h-4 text-indigo-400 relative z-10" />
                    </div>
                    <div>
                        <h3 className="text-[15px] font-semibold text-white tracking-tight">MCP Tools Usage</h3>
                        <p className="text-xs text-white/40 mt-0.5">Agent's external tool utilization</p>
                    </div>
                </div>
                
                {/* Status Indicator */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/5 backdrop-blur-md">
                    <motion.div 
                        className="w-1.5 h-1.5 rounded-full bg-[#c5f04a]"
                        animate={{ opacity: [1, 0.4, 1] }}
                        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                    />
                    <span className="text-[10px] font-medium text-white/60 uppercase tracking-wider">Live</span>
                </div>
            </div>

            {/* Content */}
            <div className="relative z-10 flex-1 flex flex-col justify-center">
                <AnimatePresence mode="wait">
                    {isLoading && !hasInitiallyLoaded ? (
                        <motion.div
                            key="skeleton"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.3 }}
                        >
                            <ToolsSkeleton />
                        </motion.div>
                    ) : toolsData.length === 0 ? (
                        <motion.div
                            key="empty"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0 }}
                            className="flex flex-col items-center justify-center h-56 gap-4"
                        >
                            <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                                <Activity className="w-6 h-6 text-white/20" />
                            </div>
                            <div className="text-center">
                                <p className="text-sm font-medium text-white/60">No tool activity</p>
                                <p className="text-xs text-white/30 mt-1">AI hasn't invoked tools yet</p>
                            </div>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="chart"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="flex flex-col"
                        >
                            {/* Radial Bar Chart */}
                            <div className="relative flex items-center justify-center py-2 h-56 sm:h-64">
                                <svg viewBox="0 0 200 200" className="w-56 h-56 sm:w-64 sm:h-64 overflow-visible">
                                    <defs>
                                        {toolsData.map((tool) => (
                                            <filter key={`glow-${tool.name}`} id={`glow-${tool.name}`}>
                                                <feGaussianBlur stdDeviation="3" result="blur" />
                                                <feMerge>
                                                    <feMergeNode in="blur" />
                                                    <feMergeNode in="SourceGraphic" />
                                                </feMerge>
                                            </filter>
                                        ))}
                                    </defs>

                                    <g transform="rotate(-90 100 100)">
                                        {toolsData.map((tool, i) => {
                                            const radius = BASE_RADIUS - i * RADIUS_STEP;
                                            const circumference = 2 * Math.PI * radius;
                                            const pct = tool.count / maxCount;
                                            const isHovered = hoveredTool === tool.name;
                                            const color = ARC_COLORS[i % ARC_COLORS.length];
                                            
                                            // Make the dash array slightly shorter than circumference to have rounded caps not overlapping when full
                                            const safePct = Math.min(pct, 0.999);

                                            return (
                                                <g key={tool.name}>
                                                    {/* Background track */}
                                                    <circle
                                                        cx="100"
                                                        cy="100"
                                                        r={radius}
                                                        fill="none"
                                                        stroke="white"
                                                        strokeWidth={STROKE_WIDTH}
                                                        opacity="0.04"
                                                    />
                                                    {/* Active arc */}
                                                    <motion.circle
                                                        cx="100"
                                                        cy="100"
                                                        r={radius}
                                                        fill="none"
                                                        stroke={color}
                                                        strokeWidth={STROKE_WIDTH}
                                                        strokeLinecap="round"
                                                        strokeDasharray={circumference}
                                                        initial={{ strokeDashoffset: circumference, opacity: 0 }}
                                                        animate={{ 
                                                            strokeDashoffset: circumference * (1 - safePct),
                                                            opacity: hoveredTool ? (isHovered ? 1 : 0.2) : 0.85
                                                        }}
                                                        transition={{ 
                                                            strokeDashoffset: { duration: 1.5, delay: i * 0.1, ease: [0.25, 0.46, 0.45, 0.94] },
                                                            opacity: { duration: 0.3 }
                                                        }}
                                                        filter={isHovered ? `url(#glow-${tool.name})` : undefined}
                                                        style={{ cursor: 'pointer' }}
                                                        onMouseEnter={() => setHoveredTool(tool.name)}
                                                        onMouseLeave={() => setHoveredTool(null)}
                                                    />
                                                </g>
                                            );
                                        })}
                                    </g>

                                    {/* Center: Total calls */}
                                    <motion.text
                                        x="100"
                                        y="95"
                                        textAnchor="middle"
                                        fill="white"
                                        fontSize="36"
                                        fontWeight="800"
                                        fontFamily="system-ui"
                                        initial={{ opacity: 0, scale: 0.8 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        transition={{ delay: 0.5, duration: 0.6, ease: 'easeOut' }}
                                    >
                                        {totalCalls.toLocaleString()}
                                    </motion.text>
                                    <motion.text
                                        x="100"
                                        y="115"
                                        textAnchor="middle"
                                        fill="white"
                                        fontSize="10"
                                        fontWeight="600"
                                        fontFamily="system-ui"
                                        letterSpacing="2"
                                        opacity="0.4"
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 0.4 }}
                                        transition={{ delay: 0.7, duration: 0.6 }}
                                    >
                                        TOTAL CALLS
                                    </motion.text>
                                </svg>

                                {/* Hover tooltip */}
                                <AnimatePresence>
                                    {hoveredTool && (() => {
                                        const tool = toolsData.find(t => t.name === hoveredTool);
                                        if (!tool) return null;
                                        const idx = toolsData.indexOf(tool);
                                        const color = ARC_COLORS[idx % ARC_COLORS.length];
                                        return (
                                            <motion.div 
                                                initial={{ opacity: 0, y: 10, scale: 0.9 }}
                                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                                exit={{ opacity: 0, scale: 0.9 }}
                                                className="absolute top-0 left-1/2 -translate-x-1/2 -mt-4 px-4 py-2 rounded-xl bg-[#1a1b23]/90 backdrop-blur-xl border border-white/10 shadow-2xl pointer-events-none z-20 flex flex-col items-center gap-1"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 10px ${color}` }} />
                                                    <span className="text-[13px] font-bold text-white whitespace-nowrap">
                                                        {formatToolName(tool.name)}
                                                    </span>
                                                </div>
                                                <span className="text-[11px] text-white/60 font-medium">
                                                    {tool.count.toLocaleString()} executions
                                                </span>
                                            </motion.div>
                                        );
                                    })()}
                                </AnimatePresence>
                            </div>

                            {/* Legend grid */}
                            <motion.div 
                                className="relative z-10 mt-8 grid grid-cols-2 gap-x-4 gap-y-3"
                                initial="hidden"
                                animate="visible"
                                variants={{
                                    visible: { transition: { staggerChildren: 0.05, delayChildren: 0.5 } }
                                }}
                            >
                                {toolsData.map((tool, i) => {
                                    const color = ARC_COLORS[i % ARC_COLORS.length];
                                    const Icon = getToolIcon(tool.name);
                                    const isHovered = hoveredTool === tool.name;

                                    return (
                                        <motion.div
                                            key={tool.name}
                                            variants={{
                                                hidden: { opacity: 0, y: 10 },
                                                visible: { opacity: 1, y: 0 }
                                            }}
                                            className="flex items-center gap-2.5 group/item cursor-pointer rounded-lg px-2.5 py-2 -mx-2.5 transition-all duration-300 hover:bg-white/[0.03]"
                                            onMouseEnter={() => setHoveredTool(tool.name)}
                                            onMouseLeave={() => setHoveredTool(null)}
                                        >
                                            <div 
                                                className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors duration-300 relative overflow-hidden"
                                                style={{ backgroundColor: `${color}15` }}
                                            >
                                                <motion.div
                                                    className="absolute inset-0 opacity-0 group-hover/item:opacity-100 transition-opacity duration-300"
                                                    style={{ background: `radial-gradient(circle at center, ${color}40 0%, transparent 70%)` }}
                                                />
                                                <Icon className="w-3.5 h-3.5 relative z-10" style={{ color }} />
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <span className={`text-xs font-medium truncate transition-colors duration-300 ${isHovered ? 'text-white' : 'text-white/70'}`}>
                                                    {formatToolName(tool.name)}
                                                </span>
                                            </div>
                                            <div className="ml-auto flex items-center gap-1.5">
                                                <span className={`text-xs font-bold tabular-nums transition-colors duration-300 ${isHovered ? 'text-white' : 'text-white/50'}`}>
                                                    {tool.count}
                                                </span>
                                            </div>
                                        </motion.div>
                                    );
                                })}
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </Card>
    );
};
