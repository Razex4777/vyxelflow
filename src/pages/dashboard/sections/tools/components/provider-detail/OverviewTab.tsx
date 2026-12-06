import { motion } from 'framer-motion';
import { ExternalLink, HelpCircle } from 'lucide-react';
import type { EdgeMcpProvider } from '../../../../../../supabase/edge_mcp';
import type { ProviderMeta } from '../../features/mcp-config';
import { ICON_MAP } from './ProviderDetailConstants';

// ─── Overview Tab ───────────────────────────────────────────────────────────

interface OverviewTabProps {
    mcpProvider: EdgeMcpProvider;
    meta: ProviderMeta;
}

const OverviewTab = ({ mcpProvider, meta }: OverviewTabProps) => {
    return (
        <div className="space-y-6">
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="px-6 py-8 rounded-lg border border-neutral-800/50 bg-neutral-950/40 backdrop-blur-sm"
            >
                <div className="flex flex-col md:flex-row gap-8 items-start justify-between">
                    <div className="flex-1 min-w-0">
                        <h3 className="text-xl font-bold text-white mb-4" style={{ fontFamily: 'Orbitron, sans-serif' }}>
                            HOW IT WORKS
                        </h3>

                        {mcpProvider.overview?.tagline && (
                            <h4 className="text-base font-semibold text-blue-400 mb-3 border-l-2 border-blue-500/50 pl-3">{mcpProvider.overview.tagline}</h4>
                        )}

                        <p className="text-sm leading-relaxed text-neutral-400 max-w-2xl mb-6">
                            {mcpProvider.description || meta.description}
                        </p>

                        {mcpProvider.overview?.useCases && mcpProvider.overview.useCases.length > 0 && (
                            <div className="flex flex-wrap gap-2 mb-6">
                                {mcpProvider.overview.useCases.map(uc => (
                                    <span key={uc} className="px-2.5 py-1 rounded-md border border-blue-500/20 bg-blue-500/10 text-xs font-medium text-blue-400">
                                        {uc}
                                    </span>
                                ))}
                            </div>
                        )}

                        {meta.docsUrl && (
                            <a
                                href={meta.docsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-neutral-900/60 border border-neutral-800/50 hover:bg-neutral-800/60 hover:border-neutral-700/60 text-sm font-medium text-neutral-200 transition-all"
                            >
                                <ExternalLink className="w-4 h-4 text-blue-400" />
                                Documentation
                            </a>
                        )}
                    </div>

                </div>
            </motion.div>

            {/* Features Grid */}
            {mcpProvider.overview?.features && mcpProvider.overview.features.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {mcpProvider.overview.features.map((feature, idx) => {
                        const IconComp = ICON_MAP[feature.icon] || HelpCircle;
                        return (
                            <motion.div
                                key={idx}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.05 }}
                                className="p-5 rounded-lg border border-neutral-800/50 bg-neutral-950/40 backdrop-blur-sm hover:border-neutral-700/60 transition-all duration-200 group"
                            >
                                <div className="w-10 h-10 rounded-lg bg-neutral-900/60 border border-neutral-800/50 flex items-center justify-center mb-4 group-hover:bg-blue-500/10 group-hover:border-blue-500/20 transition-all duration-200">
                                    <IconComp className="w-4 h-4 text-neutral-400 group-hover:text-blue-400 transition-colors duration-200" />
                                </div>
                                <h4 className="text-sm font-semibold text-white mb-2">{feature.title}</h4>
                                <p className="text-xs text-neutral-500 leading-relaxed">{feature.description}</p>
                            </motion.div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default OverviewTab;
