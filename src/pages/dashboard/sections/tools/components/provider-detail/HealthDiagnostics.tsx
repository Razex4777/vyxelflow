/**
 * HealthDiagnostics — Animated 3-layer MCP health check panel.
 * Renders inside the Setup tab of ProviderDetail.
 */

import { motion, AnimatePresence } from 'framer-motion';
import {
    Activity, CheckCircle2, XCircle, AlertTriangle,
    Wifi, WifiOff, KeyRound, Server,
} from 'lucide-react';
import CrystalLoader from '../../../../../../global/components/ui/CrystalLoader';
import { cn } from '../../../../../../utils/cn';
import type {
    HealthCheckState,
} from '../../hooks/useConnectionHealth';

// ═══════════════════════════════════════════════════════════════
// SUB-COMPONENTS
// ═══════════════════════════════════════════════════════════════

function StatusIcon({ status }: { status: string }) {
    switch (status) {
        case 'ok':
        case 'healthy':
        case 'loaded':
            return <CheckCircle2 className="w-4 h-4 text-green-400" />;
        case 'error':
        case 'unreachable':
            return <XCircle className="w-4 h-4 text-red-400" />;
        case 'skipped':
        case 'no_config':
        case 'no_key':
            return <AlertTriangle className="w-4 h-4 text-amber-400" />;
        case 'empty':
            return <AlertTriangle className="w-4 h-4 text-amber-400" />;
        default:
            return <Activity className="w-4 h-4 text-neutral-500" />;
    }
}

function StatusBadge({ status }: { status: string }) {
    const colors: Record<string, string> = {
        ok: 'bg-green-500/10 text-green-400 border-green-500/20',
        healthy: 'bg-green-500/10 text-green-400 border-green-500/20',
        loaded: 'bg-green-500/10 text-green-400 border-green-500/20',
        error: 'bg-red-500/10 text-red-400 border-red-500/20',
        unreachable: 'bg-red-500/10 text-red-400 border-red-500/20',
        skipped: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        no_key: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        no_config: 'bg-neutral-500/10 text-neutral-400 border-neutral-500/20',
        empty: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    };

    return (
        <span className={cn(
            'px-2 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-widest',
            colors[status] || colors.empty,
        )}>
            {status.replace('_', ' ')}
        </span>
    );
}

function LayerCard({
    icon: Icon,
    title,
    status,
    latency,
    detail,
    delay,
}: {
    icon: React.ElementType;
    title: string;
    status: string;
    latency?: number;
    detail: string;
    delay: number;
}) {
    return (
        <motion.div
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay }}
            className="flex items-center gap-4 p-4 rounded-2xl border border-white/[0.06] bg-[#111]/80"
        >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/[0.04] border border-white/[0.06] flex-shrink-0">
                <Icon className="w-4 h-4 text-neutral-400" />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-black uppercase tracking-widest text-white">{title}</span>
                    <StatusBadge status={status} />
                </div>
                <p className="text-[11px] text-neutral-500 font-medium truncate">{detail}</p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
                <StatusIcon status={status} />
                {latency !== undefined && latency > 0 && (
                    <span className="text-[10px] font-mono text-neutral-600">{latency}ms</span>
                )}
            </div>
        </motion.div>
    );
}

// ═══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════

interface HealthDiagnosticsProps {
    state: HealthCheckState;
    onRun: (providerName?: string) => void;
    onReset: () => void;
    providerFilter?: string;
}

export function HealthDiagnostics({
    state,
    onRun,
    onReset,
    providerFilter,
}: HealthDiagnosticsProps) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="rounded-[2rem] p-4 sm:p-8 border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] relative overflow-hidden"
        >
            <div className="absolute top-0 left-0 w-72 h-72 bg-emerald-500/[0.03] blur-[80px] rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none" />

            <div className="relative z-10">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 sm:mb-6 gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-emerald-500/10">
                            <Activity className="w-4 h-4 text-emerald-400" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-white uppercase italic tracking-tight">Connection Diagnostics</h3>
                            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-neutral-600 mt-0.5">3-Layer Health Check</p>
                        </div>
                    </div>

                    {state.phase === 'idle' && (
                        <button
                            onClick={() => onRun(providerFilter)}
                            className="px-5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-black uppercase tracking-widest hover:bg-emerald-500/20 hover:shadow-[0_0_20px_-5px_rgba(16,185,129,0.4)] transition-all"
                        >
                            Verify Connection
                        </button>
                    )}
                    {state.phase === 'done' && (
                        <button
                            onClick={onReset}
                            className="px-5 py-2.5 rounded-xl bg-white/[0.04] border border-white/5 text-neutral-400 text-xs font-black uppercase tracking-widest hover:bg-white/[0.08] transition-all"
                        >
                            Re-check
                        </button>
                    )}
                    {state.phase === 'error' && (
                        <button
                            onClick={() => onRun(providerFilter)}
                            className="px-5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-black uppercase tracking-widest hover:bg-red-500/20 transition-all"
                        >
                            Retry
                        </button>
                    )}
                </div>

                <AnimatePresence mode="wait">
                    {/* ── IDLE ── */}
                    {state.phase === 'idle' && (
                        <motion.div
                            key="idle"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="p-8 rounded-2xl border-2 border-dashed border-white/[0.06] text-center"
                        >
                            <Wifi className="w-10 h-10 mx-auto mb-3 text-neutral-700" />
                            <p className="text-sm font-black uppercase tracking-widest text-neutral-600">Ready to verify</p>
                            <p className="text-xs text-neutral-700 mt-1">Click "Verify Connection" to test your MCP gateway, tools, and API keys</p>
                        </motion.div>
                    )}

                    {/* ── CHECKING ── */}
                    {state.phase === 'checking' && (
                        <motion.div
                            key="checking"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="flex flex-col items-center gap-4 py-12"
                        >
                            <CrystalLoader size={32} />
                            <p className="text-sm font-black uppercase tracking-widest text-neutral-400">Running diagnostics...</p>
                            <p className="text-xs text-neutral-600">Checking gateway, tools, and API keys</p>
                        </motion.div>
                    )}

                    {/* ── ERROR ── */}
                    {state.phase === 'error' && (
                        <motion.div
                            key="error"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="p-6 rounded-2xl border border-red-500/20 bg-red-500/[0.04] text-center"
                        >
                            <WifiOff className="w-10 h-10 mx-auto mb-3 text-red-400" />
                            <p className="text-sm font-black text-red-400 uppercase tracking-widest">Diagnostics Failed</p>
                            <p className="text-xs text-neutral-500 mt-2">{state.message}</p>
                        </motion.div>
                    )}

                    {/* ── DONE ── */}
                    {state.phase === 'done' && (
                        <motion.div
                            key="done"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="space-y-3"
                        >
                            {/* Layer 1: Gateway */}
                            <LayerCard
                                icon={Server}
                                title="Gateway"
                                status={state.data.gateway.status}
                                latency={state.data.gateway.latencyMs}
                                detail={
                                    state.data.gateway.status === 'healthy'
                                        ? `Online — ${state.data.gateway.providers} providers, ${state.data.gateway.totalTools} tools registered`
                                        : state.data.gateway.error || 'Gateway unreachable'
                                }
                                delay={0}
                            />

                            {/* Layer 2: User Tools */}
                            <LayerCard
                                icon={KeyRound}
                                title="Your Tools"
                                status={state.data.userTools.status}
                                detail={
                                    state.data.userTools.status === 'loaded'
                                        ? `${state.data.userTools.toolCount} tool(s) loaded and ready`
                                        : state.data.userTools.status === 'empty'
                                            ? 'No tools loaded — enable providers and add API keys'
                                            : state.data.userTools.error || 'Failed to load tools'
                                }
                                delay={0.1}
                            />

                            {/* Layer 3: Per-Provider */}
                            {state.data.providers.length > 0 && (
                                <div className="mt-4 space-y-2">
                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-600 mb-3 pl-1">Provider Health</p>
                                    {state.data.providers
                                        .filter(p => !providerFilter || p.provider === providerFilter)
                                        .map((provider, idx) => (
                                            <motion.div
                                                key={provider.provider}
                                                initial={{ opacity: 0, x: -8 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                transition={{ delay: 0.2 + idx * 0.08 }}
                                                className="flex items-center gap-3 p-3 rounded-xl border border-white/[0.04] bg-white/[0.02] hover:bg-white/[0.04] transition-colors"
                                            >
                                                <StatusIcon status={provider.status} />
                                                <span className="text-xs font-black text-white uppercase tracking-wider flex-shrink-0">{provider.provider}</span>
                                                <span className="text-[11px] text-neutral-500 truncate flex-1">{provider.message}</span>
                                                <div className="flex items-center gap-2 flex-shrink-0">
                                                    <StatusBadge status={provider.status} />
                                                    {provider.latencyMs > 0 && (
                                                        <span className="text-[10px] font-mono text-neutral-600">{provider.latencyMs}ms</span>
                                                    )}
                                                </div>
                                            </motion.div>
                                        ))}
                                </div>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </motion.div>
    );
}
