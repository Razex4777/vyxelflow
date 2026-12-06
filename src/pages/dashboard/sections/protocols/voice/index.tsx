/**
 * Voice Protocol — Dedicated page wrapper.
 * Tabs: Overview · Settings
 * Powered by VyxelFlow TTS engine.
 */

import { Mic2, Settings, LayoutDashboard } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/utils/cn';
import { Toggle } from '@/global/components/ui';
import type { VoiceConfig } from '@/supabase/types/protocols.types';
import { DEFAULT_VOICE_CONFIG } from '@/supabase/types/protocols.types';
import { VoiceSettings } from './components/VoiceSettings';

import { VoiceOverview } from './components/VoiceOverview';


// ── Types ─────────────────────────────────────────────────────────────────────

import { useTabFromRoute, type ProtocolTabId } from '../hooks/useTabFromRoute';

type TabId = ProtocolTabId;

interface Tab {
    id: TabId;
    label: string;
    icon: typeof LayoutDashboard;
}

interface VoiceProtocolProps {
    config?: VoiceConfig;
    onUpdate: (updates: Partial<VoiceConfig>) => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function VoiceProtocol({ config, onUpdate }: VoiceProtocolProps) {
    const { activeTab, setActiveTab } = useTabFromRoute();
    const effectiveConfig: VoiceConfig = { ...DEFAULT_VOICE_CONFIG, ...config };

    const tabs: Tab[] = [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'settings', label: 'Settings', icon: Settings },
    ];

    const isEnabled = effectiveConfig.enabled;

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8 pb-12"
        >
            {/* ── Header ──────────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div
                        className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg flex items-center justify-center border p-2"
                        style={{ background: 'rgba(197,240,74,0.08)', borderColor: 'rgba(197,240,74,0.3)' }}
                    >
                        <Mic2 className="w-full h-full text-[#c5f04a]" />
                    </div>
                    <div>
                        <h1
                            className="text-2xl sm:text-3xl font-bold tracking-tight text-white"
                            style={{ fontFamily: 'Orbitron, sans-serif' }}
                        >
                            Voice Protocol
                        </h1>
                        <p className="text-sm mt-1 max-w-lg text-neutral-500">
                            VyxelFlow TTS — voice response engine for your AI bot
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                    <span className={cn(
                        'text-xs font-medium px-3 py-1.5 rounded-lg border',
                        isEnabled
                            ? 'bg-[#c5f04a]/10 text-[#c5f04a] border-[#c5f04a]/20'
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

            {/* ── Tab Navigation ──────────────────────────────── */}
            <div className="flex items-center gap-1 p-1 rounded-lg w-fit border bg-neutral-950 border-neutral-800">
                {tabs.map((tab) => (
                    <motion.button
                        key={tab.id}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                            'flex items-center gap-2 px-4 sm:px-5 py-2 rounded-md text-xs font-medium transition-all duration-200',
                            activeTab === tab.id
                                ? 'bg-neutral-800 text-neutral-100 shadow-sm'
                                : 'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900'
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

            {/* ── Content Area ────────────────────────────────── */}
            <div className="min-h-[400px]">
                <AnimatePresence mode="wait">
                    {activeTab === 'overview' && (
                        <motion.div key="overview" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}>
                            <VoiceOverview />
                        </motion.div>
                    )}
                    {activeTab === 'settings' && (
                        <motion.div key="settings" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}>
                            <VoiceSettings config={effectiveConfig} onUpdate={onUpdate} />
                        </motion.div>
                    )}

                </AnimatePresence>
            </div>
        </motion.div>
    );
}
