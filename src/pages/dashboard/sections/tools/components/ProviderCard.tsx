import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Settings, ArrowRight, Zap } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { getProviderToolCount } from '../hooks/useEdgeMcpTools';
import { getTheme } from '../features/mcp-config';
import type { EdgeMcpProvider } from '../../../../../supabase/edge_mcp';

// ─── ProviderCard ─────────────────────────────────────────────────────────────

export interface ProviderCardProps {
    provider: EdgeMcpProvider;
    index: number;
    isEnabled: boolean;
}

export const ProviderCard = forwardRef<HTMLDivElement, ProviderCardProps>(({ provider, index, isEnabled }, ref) => {
    const navigate = useNavigate();
    const toolCount = getProviderToolCount(provider);
    const name = provider.tool_name.toLowerCase();
    const theme = getTheme(name);

    return (
        <motion.div
            ref={ref}
            layout
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.4, delay: index * 0.05, ease: [0.23, 1, 0.32, 1] }}
            className={cn(
                'group relative flex flex-col gap-5 rounded-2xl p-5 overflow-hidden',
                'bg-neutral-950/60 backdrop-blur-xl border transition-all duration-500',
                'border-white/[0.05] hover:border-white/[0.15] hover:shadow-2xl',
                // Float up slightly
                'hover:-translate-y-1'
            )}
            style={{
                '--glow-from': theme.glowFrom,
                '--glow-to': theme.glowTo,
            } as React.CSSProperties}
        >
            {/* ── Background Glow Effects ── */}
            {/* Top accent line */}
            <div 
                className="absolute top-0 left-0 w-full h-[2px] opacity-30 group-hover:opacity-100 transition-opacity duration-500"
                style={{
                    background: 'linear-gradient(90deg, transparent 0%, var(--glow-from) 50%, transparent 100%)'
                }}
            />
            {/* Radial glow */}
            <div 
                className="absolute -top-24 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full opacity-0 group-hover:opacity-30 blur-[40px] transition-opacity duration-700 pointer-events-none mix-blend-screen"
                style={{ background: 'var(--glow-from)' }}
            />
            {/* Subtle bottom gradient */}
            <div 
                className="absolute inset-0 opacity-0 group-hover:opacity-[0.03] transition-opacity duration-500 pointer-events-none"
                style={{ background: `linear-gradient(135deg, var(--glow-from), var(--glow-to))` }}
            />

            {/* ── Content ── */}
            <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="min-w-0 flex flex-col gap-1">
                        <h3 className="text-base font-bold text-white tracking-tight leading-tight truncate">
                            {provider.display_name || provider.tool_name}
                        </h3>
                        {/* Tool count badge directly under title */}
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-500">
                            <Zap className="w-3 h-3 text-neutral-600 group-hover:text-amber-400/80 transition-colors" />
                            <span>{toolCount} tool{toolCount !== 1 ? 's' : ''}</span>
                        </div>
                    </div>
                </div>

                {/* Active badge */}
                {isEnabled && (
                    <div className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.1)]">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Active</span>
                    </div>
                )}
            </div>

            {/* Description */}
            <p className="relative z-10 text-[13px] text-neutral-400 leading-relaxed line-clamp-2 mt-auto">
                {provider.description || 'Model Context Protocol Provider for AI integrations and external tool execution.'}
            </p>

            {/* Configure button */}
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/dashboard/tools/${name}`);
                }}
                className={cn(
                    "relative z-10 flex items-center justify-center gap-2 mt-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-300",
                    "bg-white/[0.03] border border-white/[0.05] text-neutral-300",
                    "overflow-hidden group/btn hover:text-white hover:border-white/[0.1] hover:bg-white/[0.05]"
                )}
            >
                {/* Button hover gradient overlay */}
                <div 
                    className="absolute inset-0 opacity-0 group-hover/btn:opacity-[0.15] transition-opacity duration-300"
                    style={{ background: `linear-gradient(to right, var(--glow-from), var(--glow-to))` }} 
                />
                
                <Settings className="w-3.5 h-3.5 relative z-10 group-hover/btn:rotate-90 transition-transform duration-500" />
                <span className="relative z-10">Configure Provider</span>
                <ArrowRight className="w-3.5 h-3.5 relative z-10 group-hover/btn:translate-x-1 transition-transform duration-300" />
            </button>
        </motion.div>
    );
});

ProviderCard.displayName = 'ProviderCard';
