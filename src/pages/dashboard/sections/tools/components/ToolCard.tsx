/**
 * ToolCard.tsx
 * Minimal shadcn-inspired MCP provider card
 */

import { motion } from 'framer-motion';
import { Package, Wrench } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import type { EdgeMcpProvider } from '../../../../../supabase/edge_mcp';
import { getProviderToolCount } from '../hooks/useEdgeMcpTools';

interface ToolCardProps {
    provider: EdgeMcpProvider;
    isEnabled: boolean;
    scope?: 'all' | 'dashboard_agent' | 'outside_agent';
    onClick: () => void;
}

export function ToolCard({ provider, isEnabled, scope, onClick }: ToolCardProps) {
    const toolCount = getProviderToolCount(provider);
    const isBuiltIn = provider.built_in ?? false;
    const displayScope = scope ?? 'all';

    return (
        <motion.div
            role="button"
            tabIndex={0}
            onClick={onClick}
            onKeyDown={(e) => e.key === 'Enter' && onClick()}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ y: -2 }}
            transition={{ duration: 0.2 }}
            className={cn(
                'group relative flex flex-col gap-3 rounded-lg border p-4 cursor-pointer',
                'bg-neutral-950/40 border-neutral-800/50 backdrop-blur-sm',
                'hover:bg-neutral-900/60 hover:border-neutral-700/60',
                'transition-colors duration-200',
            )}
        >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {/* Icon */}
                    <div className={cn(
                        'flex-shrink-0 flex items-center justify-center w-8 h-8 rounded-md',
                        isEnabled ? 'bg-emerald-500/10 border border-emerald-500/20' : 'bg-neutral-800/40 border border-neutral-700/40',
                    )}>
                        <Package className={cn(
                            'w-3.5 h-3.5',
                            isEnabled ? 'text-emerald-400' : 'text-neutral-500',
                        )} />
                    </div>

                    {/* Name */}
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-neutral-200 leading-tight truncate">
                            {provider.display_name}
                        </p>
                    </div>
                </div>

                {/* Status indicator */}
                {isEnabled && (
                    <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5" />
                )}
            </div>

            {/* Badges container */}
            <div className="flex flex-wrap gap-2">
                {isBuiltIn && (
                    <span className="inline-flex items-center w-fit text-[10px] px-2 py-0.5 rounded-md bg-neutral-800/60 text-neutral-400 border border-neutral-700/40">
                        Built-in
                    </span>
                )}
                {displayScope && displayScope !== 'all' && (
                    <span className="inline-flex items-center w-fit text-[10px] px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        {displayScope === 'dashboard_agent' ? 'Dashboard Only' : 'Outside Only'}
                    </span>
                )}
            </div>

            {/* Description */}
            <p className="text-xs text-neutral-500 leading-relaxed line-clamp-2 min-h-[2.5rem]">
                {provider.description || 'No description available'}
            </p>

            {/* Footer */}
            <div className="flex items-center gap-1.5 text-xs text-neutral-600 pt-1 border-t border-neutral-800/40">
                <Wrench className="w-3 h-3" />
                <span>{toolCount} {toolCount !== 1 ? 'tools' : 'tool'}</span>
            </div>
        </motion.div>
    );
}
