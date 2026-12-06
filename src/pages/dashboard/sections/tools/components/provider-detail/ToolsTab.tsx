import { motion } from 'framer-motion';
import {
    Package, Globe, RefreshCw, Shield, CheckCircle2, Wrench, ShieldAlert, Power, ShieldCheck, ShieldOff
} from 'lucide-react';
import { cn } from '../../../../../../utils/cn';
import CrystalLoader from '../../../../../../global/components/ui/CrystalLoader';
import type { McpTool } from '../../../../../../supabase/edge_mcp';

// ─── Tools Tab ──────────────────────────────────────────────────────────────

interface ToolsTabProps {
    tools: McpTool[];
    isSSE: boolean;
    isEnabled: boolean;
    isDiscoveringTools: boolean;
    onDiscoverTools: () => void;
    disabledTools: Set<string>;
    onToolToggle: (toolName: string, enabled: boolean) => void;
    securityOverrides: Record<string, 'public' | 'requires_approval'>;
    onSecurityToggle: (toolName: string, level: 'public' | 'requires_approval') => void;
    onBulkSecurityToggle?: (level: 'public' | 'requires_approval') => void;
}

const ToolsTab = ({
    tools,
    isSSE,
    isEnabled,
    isDiscoveringTools,
    onDiscoverTools,
    disabledTools,
    onToolToggle,
    securityOverrides,
    onSecurityToggle,
    onBulkSecurityToggle,
}: ToolsTabProps) => {
    const enabledCount  = tools.filter(t => !disabledTools.has(t.name)).length;
    const disabledCount = tools.length - enabledCount;

    return (
        <div className="space-y-4">
            {/* SSE Discovery Banner */}
            {isSSE && (
                <div className="flex items-center justify-between p-4 rounded-lg border border-blue-500/20 bg-blue-500/5 backdrop-blur-sm">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-md bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                            <Globe className="w-4 h-4 text-blue-400" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold text-blue-400">Live Discovery</p>
                            <p className="text-xs text-neutral-500 mt-0.5">
                                {isDiscoveringTools
                                    ? 'Connecting to SSE servers...'
                                    : tools.length > 0
                                        ? `${tools.length} tool(s) discovered`
                                        : 'Click Refresh to discover tools'
                                }
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onDiscoverTools}
                        disabled={isDiscoveringTools}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20 text-xs font-medium hover:bg-blue-500/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <RefreshCw className={cn('w-3 h-3', isDiscoveringTools && 'animate-spin')} />
                        {isDiscoveringTools ? 'Discovering...' : 'Refresh'}
                    </button>
                </div>
            )}

            {/* Loading state */}
            {isDiscoveringTools && tools.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 rounded-lg border border-dashed border-neutral-800/50 bg-neutral-950/40">
                    <CrystalLoader size={60} />
                    <p className="text-sm font-medium text-neutral-400 mt-4">Discovering tools...</p>
                    <p className="text-xs text-neutral-600 mt-1">Connecting to your SSE servers</p>
                </div>
            )}

            {/* Security + Enable/Disable Summary */}
            {tools.length > 0 && !isDiscoveringTools && (() => {
                const effectiveApprovalCount = tools.filter(t => {
                    const eff = securityOverrides[t.name] ?? t.security_level;
                    return eff === 'requires_approval';
                }).length;
                const effectivePublicCount = tools.length - effectiveApprovalCount;
                return (
                    <div className="flex items-center gap-3 p-3 rounded-lg border border-neutral-800/50 bg-neutral-950/40 backdrop-blur-sm flex-wrap">
                        <Shield className="w-4 h-4 text-blue-400 flex-shrink-0" />
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                            <span className="text-neutral-400 font-medium">{tools.length} tools</span>
                            <span className="text-neutral-700">•</span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                <CheckCircle2 className="w-3 h-3" />
                                {effectivePublicCount} Public
                            </span>
                            {effectiveApprovalCount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                    <ShieldAlert className="w-3 h-3" />
                                    {effectiveApprovalCount} Approval
                                </span>
                            )}
                            {disabledCount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-800/60 text-neutral-500 border border-neutral-700/40">
                                    <Power className="w-3 h-3" />
                                    {disabledCount} Disabled
                                </span>
                            )}
                            {enabledCount > 0 && (
                                <span className="ml-auto text-neutral-600 text-[10px]">
                                    {enabledCount}/{tools.length} active
                                </span>
                            )}
                        </div>
                        {/* Bulk security toggle buttons */}
                        {onBulkSecurityToggle && tools.length > 1 && (
                            <div className="flex items-center gap-1.5 ml-auto">
                                <button
                                    type="button"
                                    onClick={() => onBulkSecurityToggle('public')}
                                    className="group flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all relative"
                                >
                                    <ShieldCheck className="w-3 h-3" />
                                    All Public
                                    <span className="kb-tooltip kb-tooltip-bottom">Set all tools to Public (no approval needed)</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onBulkSecurityToggle('requires_approval')}
                                    className="group flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-all relative"
                                >
                                    <ShieldAlert className="w-3 h-3" />
                                    All Approval
                                    <span className="kb-tooltip kb-tooltip-bottom">Set all tools to Require Approval</span>
                                </button>
                            </div>
                        )}
                    </div>
                );
            })()}

            {/* Empty state */}
            {tools.length === 0 && !isDiscoveringTools ? (
                <div className="text-center py-16 rounded-lg border border-dashed border-neutral-800/50 bg-neutral-950/40">
                    <Package className="w-10 h-10 mx-auto mb-3 text-neutral-700" />
                    <p className="text-sm font-medium text-neutral-500">
                        {isSSE ? 'No tools discovered yet' : 'No tools registered'}
                    </p>
                    <p className="text-xs text-neutral-600 mt-1">
                        {isSSE
                            ? 'Click Refresh to discover tools from this provider'
                            : 'This provider has no tools configured'
                        }
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {tools.map((tool: McpTool, idx: number) => {
                        const isToolDisabled = disabledTools.has(tool.name);
                        const systemLevel = tool.security_level ?? 'public';
                        const effectiveLevel = securityOverrides[tool.name] ?? systemLevel;
                        const isOverridden = tool.name in securityOverrides && securityOverrides[tool.name] !== systemLevel;
                        const isApproval = effectiveLevel === 'requires_approval';

                        return (
                            <motion.div
                                key={tool.name}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.03 }}
                                className={cn(
                                    'group rounded-lg p-4 border backdrop-blur-sm transition-all duration-200',
                                    isToolDisabled
                                        ? 'border-neutral-800/30 bg-neutral-950/20 opacity-60'
                                        : 'border-neutral-800/50 bg-neutral-950/40 hover:border-neutral-700/60',
                                )}
                            >
                                <div className="flex items-start gap-3">
                                    {/* Icon + index */}
                                    <div className="relative flex-shrink-0">
                                        <div className={cn(
                                            'w-9 h-9 rounded-lg flex items-center justify-center border transition-all',
                                            isToolDisabled
                                                ? 'bg-neutral-900/30 border-neutral-800/30'
                                                : 'bg-neutral-900/60 border-neutral-800/50 group-hover:bg-blue-500/10 group-hover:border-blue-500/20',
                                        )}>
                                            <Wrench className={cn(
                                                'w-4 h-4 transition-colors',
                                                isToolDisabled ? 'text-neutral-600' : 'text-neutral-400 group-hover:text-blue-400',
                                            )} />
                                        </div>
                                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center bg-neutral-900 border border-neutral-800/50 text-[9px] font-semibold text-neutral-500">
                                            {idx + 1}
                                        </span>
                                    </div>

                                    {/* Name + description */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                                            <h4 className={cn(
                                                'font-semibold text-sm',
                                                isToolDisabled ? 'text-neutral-500 line-through decoration-neutral-700' : 'text-white',
                                            )}>
                                                {tool.name}
                                            </h4>
                                            {!isToolDisabled && (
                                                <CheckCircle2 className={cn(
                                                    'w-3 h-3 flex-shrink-0',
                                                    isEnabled ? 'text-emerald-400' : 'text-neutral-700',
                                                )} />
                                            )}
                                            {/* Effective security badge */}
                                            <span className={cn(
                                                'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border',
                                                isApproval
                                                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                                    : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
                                            )}>
                                                {isApproval
                                                    ? <><ShieldAlert className="w-2.5 h-2.5" />Approval</>
                                                    : 'Public'
                                                }
                                                {/* Dot = user override active */}
                                                {isOverridden && (
                                                    <span className="w-1 h-1 rounded-full bg-current opacity-60 ml-0.5" />
                                                )}
                                            </span>
                                        </div>
                                        <p className="text-xs leading-relaxed text-neutral-500">
                                            {tool.description || 'No description available'}
                                        </p>
                                        {/* Revert hint when overridden */}
                                        {isOverridden && (
                                            <p className="text-[10px] text-neutral-600 mt-1">
                                                Default: <span className="text-neutral-500">{systemLevel === 'requires_approval' ? 'Approval' : 'Public'}</span>
                                                {' · '}
                                                <button
                                                    type="button"
                                                    onClick={() => onSecurityToggle(tool.name, systemLevel)}
                                                    className="text-neutral-500 hover:text-neutral-300 underline underline-offset-2 transition-colors"
                                                >
                                                    revert
                                                </button>
                                            </p>
                                        )}
                                    </div>

                                    {/* Right controls: shield toggle + power toggle */}
                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                        {!isToolDisabled && isEnabled && (
                                            <button
                                                type="button"
                                                onClick={() => onSecurityToggle(
                                                    tool.name,
                                                    isApproval ? 'public' : 'requires_approval',
                                                )}
                                                className={cn(
                                                    'group w-8 h-8 rounded-lg flex items-center justify-center border transition-all duration-200 relative',
                                                    isApproval
                                                        ? 'bg-amber-500/10 border-amber-500/20 text-amber-400 hover:bg-emerald-500/10 hover:border-emerald-500/20 hover:text-emerald-400'
                                                        : 'bg-neutral-900/40 border-neutral-700/40 text-neutral-600 hover:text-amber-400 hover:border-amber-500/30 hover:bg-amber-500/5',
                                                )}
                                            >
                                                {isApproval
                                                    ? <ShieldCheck className="w-3.5 h-3.5" />
                                                    : <ShieldOff className="w-3.5 h-3.5" />
                                                }
                                                <span className="kb-tooltip kb-tooltip-bottom">{isApproval ? 'Set to Public (no approval needed)' : 'Set to Requires Approval'}</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => isEnabled && onToolToggle(tool.name, isToolDisabled)}
                                            disabled={!isEnabled}
                                            className={cn(
                                                'group w-8 h-8 rounded-lg flex items-center justify-center border transition-all duration-200 relative',
                                                !isEnabled
                                                    ? 'bg-neutral-900/20 border-neutral-800/20 text-neutral-700 cursor-not-allowed'
                                                    : isToolDisabled
                                                        ? 'bg-neutral-900/40 border-neutral-700/40 text-neutral-600 hover:text-emerald-400 hover:border-emerald-500/30 hover:bg-emerald-500/5'
                                                        : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400',
                                            )}
                                        >
                                            <Power className="w-3.5 h-3.5" />
                                            <span className="kb-tooltip kb-tooltip-bottom">{!isEnabled ? 'Enable provider first' : isToolDisabled ? 'Enable tool' : 'Disable tool'}</span>
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default ToolsTab;
