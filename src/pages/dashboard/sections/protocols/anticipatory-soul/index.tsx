import { Settings, LayoutDashboard, BrainCircuit } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/utils/cn';
import { Toggle } from '@/global/components/ui';

// Tabs
import { AnticipatorySoulOverview } from './components/AnticipatorySoulOverview';
import { AnticipatorySoulSettings } from './components/AnticipatorySoulSettings';

import { useTabFromRoute, type ProtocolTabId } from '../hooks/useTabFromRoute';

type TabId = ProtocolTabId;

interface Tab {
    id: TabId;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
}

import { usePage } from '@/global/contexts/PageContext';
import type { AnticipatorySoulConfig } from '@/supabase/types/protocols.types';
import { DEFAULT_ANTICIPATORY_SOUL_CONFIG } from '@/supabase/types/protocols.types';

interface AnticipatorySoulProtocolProps {
    config?: AnticipatorySoulConfig;
    onUpdate: (updates: Partial<AnticipatorySoulConfig>) => void;
}

export default function AnticipatorySoulProtocol({ config, onUpdate }: AnticipatorySoulProtocolProps) {
    const { } = usePage(); // Context available for future use
    const { activeTab, setActiveTab } = useTabFromRoute();

    // Use default config if not provided
    const effectiveConfig = config ?? DEFAULT_ANTICIPATORY_SOUL_CONFIG;

    const tabs: Tab[] = [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'settings', label: 'Settings', icon: Settings },
    ];

    const isEnabled = effectiveConfig?.enabled ?? false;

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8 pb-12"
        >

            {/* Header - Title on LEFT, Toggle on RIGHT */}
            <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg flex items-center justify-center bg-neutral-900 border border-neutral-800 p-2">
                        <BrainCircuit className="w-full h-full text-emerald-400" />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white" style={{ fontFamily: 'Orbitron, sans-serif' }}>
                            Anticipatory Soul
                        </h1>
                        <p className="text-sm mt-1 max-w-lg text-neutral-500">
                            Predictive intelligence and proactive assistance
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                    <span className={cn(
                        'text-xs font-medium px-3 py-1.5 rounded-lg border',
                        isEnabled
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-neutral-900 text-neutral-500 border-neutral-800',
                    )}>
                        {isEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                    <Toggle
                        checked={isEnabled}
                        onChange={(e) => onUpdate({ enabled: e.target.checked })}
                    />
                </div>
            </div>

            {/* Tab Navigation - Minimal shadcn style */}
            <div className="flex items-center gap-1 p-1 rounded-lg w-fit border bg-neutral-950 border-neutral-800">
                {tabs.map((tab) => (
                    <motion.button
                        key={tab.id}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                            "flex items-center gap-2 px-4 sm:px-5 py-2 rounded-md text-xs font-medium transition-all duration-200",
                            activeTab === tab.id
                                ? "bg-neutral-800 text-neutral-100 shadow-sm"
                                : "text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900"
                        )}
                    >
                        <span className={cn(
                            'transition-opacity duration-200',
                            activeTab === tab.id ? 'opacity-100' : 'opacity-60'
                        )}>
                            <tab.icon className="w-4 h-4" />
                        </span>
                        <span className="hidden sm:inline">{tab.label}</span>
                    </motion.button>
                ))}
            </div>

            {/* Content Area */}
            <div className="min-h-[400px]">
                <AnimatePresence mode="wait">
                    {activeTab === 'overview' && (
                        <motion.div
                            key="overview"
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                        >
                            <AnticipatorySoulOverview config={effectiveConfig} />
                        </motion.div>
                    )}
                    {activeTab === 'settings' && (
                        <motion.div
                            key="settings"
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                        >
                            <AnticipatorySoulSettings config={effectiveConfig} onUpdate={onUpdate} />
                        </motion.div>
                    )}

                </AnimatePresence>
            </div>
        </motion.div>
    );
}
