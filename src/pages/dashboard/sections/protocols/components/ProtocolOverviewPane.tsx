/**
 * ProtocolOverviewPane — Protocols Home (matches /dashboard design language).
 * ─────────────────────────────────────────────────────────────────────────
 * Mirrors `Overview` (src/pages/dashboard/sections/overview/index.tsx):
 *   • Same surface tokens: bg-[#1a1b23], border-white/[0.04], accent #c5f04a
 *   • Same `Card` wrapper from global UI, same icon-in-pill section headers
 *   • Same xl:col-span-2 + sidebar grid composition
 *   • Same motion-fade entry, same uppercase-tracked stat labels
 *
 * Sections:
 *   1. Header strip       — title, "X/Y active" badge, last activity timestamp
 *   2. Stats Grid (4)     — Active, Plan limit, Actions today, Pages covered
 *   3. Main grid:
 *      Left:  Messenger Stack list, Comment Wall list, Recent Activity log
 *      Right: Coverage donut (per-group), Quick Actions, Tip card
 *
 * Razex Xelite — every visual decision here is a copy of an existing
 * /dashboard primitive. The home is now a citizen of the dashboard, not a
 * weird island.
 */

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
    ArrowUpRight,
    Activity,
    Bot,
    Inbox,
    MessageSquare,
    Plus,
    Settings as SettingsIcon,
    Shield,
    Sparkles,
    Workflow,
    Zap,
} from 'lucide-react';
import { Card } from '../../../../../global/components/ui';
import { cn } from '../../../../../utils/cn';
import { usePage } from '../../../../../global/contexts/PageContext';
import { supabase } from '../../../../../supabase/core/client';
import { PROTOCOLS, type ProtocolDef } from './ProtocolCards';

// ───────────────────────────────────────────────────────────────────────────
// Group definitions — mirror the global Protocols-mode sidebar groupings.
// ───────────────────────────────────────────────────────────────────────────

const GROUPS = [
    {
        id: 'messenger' as const,
        label: 'Messenger Stack',
        sublabel: 'DM intake, escalation & response',
        icon: Inbox,
        keys: ['urgence', 'anti-spam', 'engagement', 'voice', 'anticipatory-soul'],
    },
    {
        id: 'comments' as const,
        label: 'Comment Wall',
        sublabel: 'Public posts → moderation & bridge',
        icon: MessageSquare,
        keys: ['comment-bridge', 'comment-moderation'],
    },
];

interface ProtocolOverviewPaneProps {
    enabledMap: Record<string, boolean>;
    enabledCount: number;
    totalCount: number;
    onSelectProtocol: (key: string) => void;
}

export const ProtocolOverviewPane = ({
    enabledMap,
    enabledCount,
    totalCount,
    onSelectProtocol,
}: ProtocolOverviewPaneProps) => {
    const { pages } = usePage();
    const { actionsToday, lastActivity, recentActivity, loading } = useProtocolActivity();

    const groupCoverage = useMemo(
        () =>
            GROUPS.map((g) => ({
                ...g,
                active: g.keys.filter((k) => enabledMap[k]).length,
                total: g.keys.length,
            })),
        [enabledMap],
    );

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="space-y-5 pb-4 sm:pb-10 overflow-x-hidden"
        >
            <Header
                enabledCount={enabledCount}
                totalCount={totalCount}
                lastActivity={lastActivity}
            />

            <StatsRow
                enabledCount={enabledCount}
                totalCount={totalCount}
                actionsToday={actionsToday}
                pageCount={pages.length}
            />

            {/* Main grid */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 min-w-0">
                {/* Left column */}
                <div className="xl:col-span-2 space-y-5 min-w-0">
                    {groupCoverage.map((g) => (
                        <GroupCard
                            key={g.id}
                            group={g}
                            enabledMap={enabledMap}
                            onSelect={onSelectProtocol}
                        />
                    ))}
                    <RecentActivityCard rows={recentActivity} loading={loading} />
                </div>

                {/* Right sidebar */}
                <div className="space-y-5 min-w-0">
                    <CoverageCard groupCoverage={groupCoverage} enabledCount={enabledCount} totalCount={totalCount} />
                    <QuickActionsCard />
                    <TipCard />
                </div>
            </div>
        </motion.div>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// 1. Header strip — title + active pill + last activity (no banner image)
// ───────────────────────────────────────────────────────────────────────────

const Header = ({
    enabledCount,
    totalCount,
    lastActivity,
}: {
    enabledCount: number;
    totalCount: number;
    lastActivity: Date | null;
}) => {
    const subtitle = lastActivity
        ? `Last activity ${formatRelative(lastActivity)}`
        : 'No activity yet';

    return (
        <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-[#c5f04a]/10 rounded-lg flex-shrink-0">
                        <Shield className="w-5 h-5 text-[#c5f04a]" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                            Protocols
                        </h2>
                        <p className="text-xs text-neutral-500 mt-0.5 truncate">{subtitle}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/[0.08] text-emerald-400 border border-emerald-500/[0.18]">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        {enabledCount} active
                    </span>
                    <span className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.04] text-neutral-400 border border-white/[0.04]">
                        {totalCount} total
                    </span>
                </div>
            </div>
        </Card>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// 2. Stats Row — 4 KPI tiles in the same shape as the dashboard's StatsGrid.
// ───────────────────────────────────────────────────────────────────────────

const StatsRow = ({
    enabledCount,
    totalCount,
    actionsToday,
    pageCount,
}: {
    enabledCount: number;
    totalCount: number;
    actionsToday: number;
    pageCount: number;
}) => {
    const tiles = [
        {
            label: 'Active Protocols',
            value: `${enabledCount}`,
            sub: `of ${totalCount}`,
            icon: Zap,
            tint: '#c5f04a',
        },
        {
            label: 'Pages Covered',
            value: `${pageCount}`,
            sub: pageCount === 1 ? 'page' : 'pages',
            icon: Workflow,
            tint: '#60a5fa',
        },
        {
            label: 'Actions Today',
            value: actionsToday.toLocaleString(),
            sub: 'protocol events',
            icon: Activity,
            tint: '#a78bfa',
        },
        {
            label: 'Health',
            value: `${Math.round((enabledCount / Math.max(totalCount, 1)) * 100)}%`,
            sub: 'coverage',
            icon: Shield,
            tint: '#34d399',
        },
    ];

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {tiles.map((t, i) => (
                <StatTile key={t.label} tile={t} delay={i * 0.05} />
            ))}
        </div>
    );
};

const StatTile = ({
    tile,
    delay,
}: {
    tile: { label: string; value: string; sub: string; icon: typeof Zap; tint: string };
    delay: number;
}) => {
    const Icon = tile.icon;
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay }}
        >
            <Card className="p-4 sm:p-5 bg-[#1a1b23] border-white/[0.04]">
                <div className="flex items-start justify-between mb-3">
                    <div
                        className="p-1.5 rounded-lg"
                        style={{ backgroundColor: `${tile.tint}1A` }}
                    >
                        <Icon className="w-4 h-4" style={{ color: tile.tint }} />
                    </div>
                    <span className="text-[10px] font-semibold tracking-widest uppercase text-neutral-600">
                        {tile.label}
                    </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold text-white tabular-nums tracking-tight">
                        {tile.value}
                    </span>
                    <span className="text-xs font-semibold text-neutral-500">{tile.sub}</span>
                </div>
            </Card>
        </motion.div>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// 3a. GroupCard — header pill + protocol rows (same row vibe as RecentOrders)
// ───────────────────────────────────────────────────────────────────────────

interface GroupCardProps {
    group: {
        id: string;
        label: string;
        sublabel: string;
        icon: typeof Inbox;
        keys: string[];
        active: number;
        total: number;
    };
    enabledMap: Record<string, boolean>;
    onSelect: (key: string) => void;
}

const GroupCard = ({ group, enabledMap, onSelect }: GroupCardProps) => {
    const Icon = group.icon;
    const defs = group.keys
        .map((k) => PROTOCOLS.find((p) => p.key === k))
        .filter(Boolean) as ProtocolDef[];

    return (
        <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04]">
            <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-[#c5f04a]/10 rounded-lg">
                        <Icon className="w-4 h-4 text-[#c5f04a]" />
                    </div>
                    <h3 className="text-base font-bold text-white">{group.label}</h3>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white/[0.04] text-neutral-400 border border-white/[0.04]">
                        {group.active}/{group.total}
                    </span>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-600">
                    {group.sublabel}
                </span>
            </div>

            <div className="space-y-1">
                {defs.map((def) => (
                    <ProtocolRow
                        key={def.key}
                        def={def}
                        enabled={!!enabledMap[def.key]}
                        onClick={() => onSelect(def.key)}
                    />
                ))}
            </div>
        </Card>
    );
};

const ProtocolRow = ({
    def,
    enabled,
    onClick,
}: {
    def: ProtocolDef;
    enabled: boolean;
    onClick: () => void;
}) => {
    const Icon = def.Icon;
    return (
        <motion.button
            whileHover={{ backgroundColor: 'rgba(255,255,255,0.02)' }}
            onClick={onClick}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left group transition-colors"
        >
            <div className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/[0.04] flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4 text-neutral-400 group-hover:text-white transition-colors" />
            </div>
            <div className="min-w-0 flex-1">
                <h4 className="text-sm font-semibold text-white truncate">{def.name}</h4>
                <p className="text-[11px] text-neutral-500 truncate">{def.tagline}</p>
            </div>
            <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
                <span
                    className={cn(
                        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border',
                        enabled
                            ? 'bg-emerald-500/[0.08] text-emerald-400 border-emerald-500/[0.18]'
                            : 'bg-white/[0.04] text-neutral-500 border-white/[0.04]',
                    )}
                >
                    <span
                        className={cn(
                            'w-1 h-1 rounded-full',
                            enabled ? 'bg-emerald-400' : 'bg-neutral-600',
                        )}
                    />
                    {enabled ? 'Active' : 'Off'}
                </span>
            </div>
            <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-white transition-colors flex-shrink-0" />
        </motion.button>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// 3b. Recent Activity — last 5 protocol_logs entries.
// ───────────────────────────────────────────────────────────────────────────

interface ActivityRow {
    id: string;
    pageId: string;
    protocolType: string;
    actionType: string;
    severity: string;
    reason: string;
    createdAt: string;
}

const RecentActivityCard = ({
    rows,
    loading,
}: {
    rows: ActivityRow[];
    loading: boolean;
}) => (
    <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04]">
        <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
                <div className="p-1.5 bg-[#c5f04a]/10 rounded-lg">
                    <Activity className="w-4 h-4 text-[#c5f04a]" />
                </div>
                <h3 className="text-base font-bold text-white">Recent Activity</h3>
            </div>
            <Link
                to="/dashboard/insights/facebook"
                className="text-xs font-semibold text-neutral-500 hover:text-white transition-colors"
            >
                View all
            </Link>
        </div>

        {loading ? (
            <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                    <div
                        key={i}
                        className="h-11 rounded-xl bg-white/[0.02] border border-white/[0.04] animate-pulse"
                    />
                ))}
            </div>
        ) : rows.length === 0 ? (
            <div className="py-8 flex flex-col items-center gap-2">
                <div className="w-10 h-10 rounded-2xl bg-white/[0.04] flex items-center justify-center">
                    <Activity className="w-4 h-4 text-zinc-600" />
                </div>
                <p className="text-sm text-zinc-500">No activity yet</p>
                <p className="text-xs text-zinc-600">Enable a protocol to see events here</p>
            </div>
        ) : (
            <div className="space-y-1">
                {rows.map((r) => (
                    <ActivityLine key={r.id} row={r} />
                ))}
            </div>
        )}
    </Card>
);

const ACTION_ACCENT: Record<string, string> = {
    hide: '#fbbf24',
    delete: '#f87171',
    flag_only: '#60a5fa',
    timeout: '#fbbf24',
    blocked: '#f87171',
    handover: '#a78bfa',
};

const ActivityLine = ({ row }: { row: ActivityRow }) => {
    const accent = ACTION_ACCENT[row.actionType] ?? '#c5f04a';
    return (
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.02] transition-colors">
            <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: accent }}
            />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 w-24 sm:w-28 flex-shrink-0 truncate">
                {row.protocolType.replace(/_/g, ' ')}
            </span>
            <span className="text-xs font-semibold text-neutral-300 truncate flex-1">
                <span style={{ color: accent }}>{row.actionType}</span>
                {row.reason ? <span className="text-neutral-500"> · {row.reason}</span> : null}
            </span>
            <span className="text-[10px] text-neutral-600 flex-shrink-0">
                {formatRelative(new Date(row.createdAt))}
            </span>
        </div>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// 4a. Coverage Card — small donut + per-group breakdown (no big animations).
// ───────────────────────────────────────────────────────────────────────────

const CoverageCard = ({
    groupCoverage,
    enabledCount,
    totalCount,
}: {
    groupCoverage: Array<{ id: string; label: string; active: number; total: number }>;
    enabledCount: number;
    totalCount: number;
}) => {
    const pct = totalCount > 0 ? Math.round((enabledCount / totalCount) * 100) : 0;
    const radius = 32;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (pct / 100) * circumference;
    const color = pct >= 80 ? '#c5f04a' : pct >= 50 ? '#fbbf24' : '#f87171';

    return (
        <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04]">
            <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-[#c5f04a]/10 rounded-lg">
                        <Shield className="w-4 h-4 text-[#c5f04a]" />
                    </div>
                    <h3 className="text-base font-bold text-white">Coverage</h3>
                </div>
            </div>

            <div className="flex items-center gap-4 mb-5">
                <div className="relative w-[80px] h-[80px] flex-shrink-0">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
                        <circle cx="40" cy="40" r={radius} fill="none" stroke="#2a2b33" strokeWidth="6" />
                        <circle
                            cx="40"
                            cy="40"
                            r={radius}
                            fill="none"
                            stroke={color}
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            strokeDashoffset={offset}
                        />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-lg font-bold text-white tabular-nums">{pct}%</span>
                    </div>
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">
                        {enabledCount} of {totalCount} enabled
                    </p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Toggle any protocol to adjust coverage
                    </p>
                </div>
            </div>

            <div className="space-y-3">
                {groupCoverage.map((g) => {
                    const groupPct = g.total > 0 ? Math.round((g.active / g.total) * 100) : 0;
                    return (
                        <div key={g.id}>
                            <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] font-semibold text-neutral-400">{g.label}</span>
                                <span className="text-[10px] font-semibold tabular-nums text-neutral-500">
                                    {g.active}/{g.total}
                                </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/[0.04] overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-[#c5f04a]"
                                    style={{ width: `${groupPct}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </Card>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// 4b. Quick Actions card — mirrors the dashboard CTA buttons.
// ───────────────────────────────────────────────────────────────────────────

const QuickActionsCard = () => {
    const actions = [
        { to: '/dashboard/integration', label: 'Connect a page', icon: Plus },
        { to: '/dashboard/agent', label: 'Open Agent', icon: Bot },
        { to: '/dashboard/general', label: 'AI Settings', icon: SettingsIcon },
    ];
    return (
        <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04]">
            <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-[#c5f04a]/10 rounded-lg">
                        <Zap className="w-4 h-4 text-[#c5f04a]" />
                    </div>
                    <h3 className="text-base font-bold text-white">Quick Actions</h3>
                </div>
            </div>
            <div className="space-y-2">
                {actions.map((a) => {
                    const Icon = a.icon;
                    return (
                        <Link
                            key={a.to}
                            to={a.to}
                            className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] hover:bg-white/[0.04] hover:border-white/[0.08] transition-colors group"
                        >
                            <Icon className="w-4 h-4 text-neutral-400 group-hover:text-[#c5f04a] transition-colors" />
                            <span className="text-sm font-semibold text-white flex-1">{a.label}</span>
                            <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-white transition-colors" />
                        </Link>
                    );
                })}
            </div>
        </Card>
    );
};

// ───────────────────────────────────────────────────────────────────────────
// 4c. Tip card — neutral copy, no animation.
// ───────────────────────────────────────────────────────────────────────────

const TipCard = () => (
    <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04]">
        <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#c5f04a]/10 flex-shrink-0">
                <Sparkles className="w-4 h-4 text-[#c5f04a]" />
            </div>
            <div className="min-w-0">
                <h3 className="text-sm font-bold text-white mb-1">Tip</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                    Combine <span className="text-white font-semibold">Comment Moderation</span> with{' '}
                    <span className="text-white font-semibold">Comment Bridge</span> to scrub spam first,
                    then convert real comments into private DMs automatically.
                </p>
            </div>
        </div>
    </Card>
);

// ───────────────────────────────────────────────────────────────────────────
// Hook — pulls today's actions + 5 most recent protocol_logs entries.
// ───────────────────────────────────────────────────────────────────────────

function useProtocolActivity() {
    const { pages } = usePage();
    const [actionsToday, setActionsToday] = useState(0);
    const [lastActivity, setLastActivity] = useState<Date | null>(null);
    const [recentActivity, setRecentActivity] = useState<ActivityRow[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        if (pages.length === 0) {
            setLoading(false);
            return;
        }
        const pageIds = pages.map((p) => p.page_id);
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);

        (async () => {
            try {
                const [{ count }, { data: rows }] = await Promise.all([
                    supabase
                        .from('protocol_logs')
                        .select('id', { count: 'exact', head: true })
                        .in('page_id', pageIds)
                        .gte('created_at', startOfDay.toISOString()),
                    supabase
                        .from('protocol_logs')
                        .select('id, page_id, protocol_type, action_type, severity, reason, created_at')
                        .in('page_id', pageIds)
                        .order('created_at', { ascending: false })
                        .limit(5),
                ]);
                if (cancelled) return;
                setActionsToday(count ?? 0);
                if (rows && rows.length > 0) {
                    setLastActivity(new Date(rows[0].created_at));
                    setRecentActivity(
                        rows.map((r: any) => ({
                            id: r.id,
                            pageId: r.page_id,
                            protocolType: r.protocol_type ?? 'unknown',
                            actionType: r.action_type ?? '',
                            severity: r.severity ?? 'info',
                            reason: r.reason ?? '',
                            createdAt: r.created_at,
                        })),
                    );
                }
            } catch (err) {
                console.warn('[ProtocolsHome] activity fetch failed:', err);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [pages]);

    return { actionsToday, lastActivity, recentActivity, loading };
}

// ───────────────────────────────────────────────────────────────────────────
// Helpers
// ───────────────────────────────────────────────────────────────────────────

function formatRelative(d: Date): string {
    const diff = Date.now() - d.getTime();
    const sec = Math.round(diff / 1000);
    if (sec < 60) return 'just now';
    const min = Math.round(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.round(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const day = Math.round(hr / 24);
    if (day < 7) return `${day}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
