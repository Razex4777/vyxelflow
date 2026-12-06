/**
 * ToolsHeader — Clean page header with Orbitron title
 */

import { Wrench } from 'lucide-react';

interface ToolsHeaderProps {
    totalProviders: number;
    enabledProviders: number;
}

export function ToolsHeader({ totalProviders, enabledProviders }: ToolsHeaderProps) {
    return (
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-6">
            <div className="flex items-center gap-3">
                <div className="p-2 bg-neutral-900/60 rounded-lg border border-neutral-800/50">
                    <Wrench className="w-5 h-5 text-neutral-400" />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-neutral-100 tracking-tight" style={{ fontFamily: 'Orbitron, sans-serif' }}>
                        MCP TOOLS
                    </h1>
                    <p className="text-xs text-neutral-500 mt-1">
                        Manage Model Context Protocol providers and tools
                    </p>
                </div>
            </div>

            {/* Active count pill */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-neutral-900/60 text-neutral-300 border border-neutral-800/50">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {enabledProviders} / {totalProviders} active
            </div>
        </div>
    );
}
