/**
 * ToolsGrid.tsx
 * Clean grid of MCP provider cards with Skills-style page transitions
 */

import { motion, AnimatePresence } from 'framer-motion';
import { ToolCard } from './ToolCard';
import type { EdgeMcpProvider, McpUserConfig } from '../../../../../supabase/edge_mcp';

interface ToolsGridProps {
    providers: EdgeMcpProvider[];
    userConfig: McpUserConfig | null;
    onClickProvider: (provider: EdgeMcpProvider) => void;
    /** Unique key for AnimatePresence page transitions */
    pageKey: string;
    /** Slide direction: 1 = forward, -1 = backward */
    direction: number;
}

export function ToolsGrid({ providers, userConfig, onClickProvider, pageKey, direction }: ToolsGridProps) {
    if (providers.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-16 text-center">
                <p className="text-sm text-neutral-400">No tools found</p>
                <p className="text-xs text-neutral-600 mt-1">Try adjusting your filters</p>
            </div>
        );
    }

    return (
        <div className="overflow-hidden w-full min-h-[400px] mb-2">
            <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                    key={pageKey}
                    custom={direction}
                    variants={{
                        enter: (d: number) => ({
                            opacity: 0,
                            x: d > 0 ? 60 : -60,
                        }),
                        center: {
                            opacity: 1,
                            x: 0,
                        },
                        exit: (d: number) => ({
                            opacity: 0,
                            x: d > 0 ? -60 : 60,
                        }),
                    }}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 w-full"
                >
                    {providers.map((provider) => {
                        const isEnabled = userConfig?.active_mcp?.some(
                            m => m.mcp_id === provider.id && m.enabled
                        ) ?? false;
                        const scope = userConfig?.active_mcp?.find(
                            m => m.mcp_id === provider.id
                        )?.scope;

                        return (
                            <ToolCard
                                key={provider.id}
                                provider={provider}
                                isEnabled={isEnabled}
                                scope={scope}
                                onClick={() => onClickProvider(provider)}
                            />
                        );
                    })}
                </motion.div>
            </AnimatePresence>
        </div>
    );
}
