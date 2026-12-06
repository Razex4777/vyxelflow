import { motion } from 'framer-motion';
import { MessageSquare, Zap, ShieldCheck, History, BarChart3, Users, TrendingUp, Clock } from 'lucide-react';
import { usePage } from '@/global/contexts/PageContext';
import { useState, useEffect } from 'react';
import { protocolsService } from '@/supabase/protocols';
import type { UrgenceConfig } from '@/supabase/types/protocols.types';
import { DEFAULT_URGENCE_CONFIG } from '@/supabase/types/protocols.types';
import { UrgenceActiveList } from './UrgenceActiveList';
import { cn } from '@/utils/cn';

// Type guard for UrgenceConfig validation
function isValidUrgenceConfig(value: unknown): value is UrgenceConfig {
    if (!value || typeof value !== 'object') return false;
    const obj = value as Record<string, unknown>;
    return typeof obj.enabled === 'boolean';
}

interface FeatureCardProps {
    icon: any;
    title: string;
    description: string;
    delay?: number;
    color?: string;
}

const FeatureCard = ({ icon: Icon, title, description, delay = 0 }: FeatureCardProps) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay, duration: 0.3 }}
        className="relative p-5 rounded-xl border bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04] hover:border-white/[0.10] transition-all duration-200 group"
    >
        <div className="w-10 h-10 rounded-lg flex items-center justify-center mb-4 bg-white/[0.04] border border-white/[0.06]">
            <Icon className="w-5 h-5 text-neutral-300" />
        </div>
        <h3 className="text-sm font-semibold text-neutral-100 tracking-tight mb-2 font-orbitron">{title}</h3>
        <p className="text-xs text-neutral-500 leading-relaxed">
            {description}
        </p>
    </motion.div>
);

export const UrgenceOverview = () => {
    const { selectedPageId } = usePage();
    const [config, setConfig] = useState<UrgenceConfig>(DEFAULT_URGENCE_CONFIG);

    const fetchConfig = async () => {
        if (!selectedPageId) return;
        try {
            const data = await protocolsService.getProtocolsByPage(selectedPageId);
            const urgence = data?.urgence;
            setConfig(isValidUrgenceConfig(urgence) ? urgence : DEFAULT_URGENCE_CONFIG);
        } catch (err) {
            console.error('Error fetching config:', err);
        }
    };

    useEffect(() => {
        fetchConfig();
        const interval = setInterval(fetchConfig, 30000);
        return () => clearInterval(interval);
    }, [selectedPageId]);

    const activeHandovers = config.active_handovers || {};
    const hasActiveHandovers = Object.keys(activeHandovers).length > 0;

    // Analytics from history
    const history = config.history || [];
    const activeCount = Object.keys(activeHandovers).length;
    const totalCount = history.length;
    const resolvedEntries = history.filter(h => h.resolved_at);
    const avgResolutionMs = resolvedEntries.length > 0
        ? resolvedEntries.reduce((acc, h) => acc + (new Date(h.resolved_at!).getTime() - new Date(h.timestamp).getTime()), 0) / resolvedEntries.length
        : 0;
    const avgResolutionHours = Math.round(avgResolutionMs / (1000 * 60 * 60) * 10) / 10;
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const thisWeekCount = history.filter(h => new Date(h.timestamp) > oneWeekAgo).length;

    const stats = [
        { icon: Users, label: 'Active Now', value: activeCount, color: activeCount > 0 ? 'text-amber-400' : 'text-emerald-400' },
        { icon: BarChart3, label: 'Total Handovers', value: totalCount, color: 'text-neutral-200' },
        { icon: Clock, label: 'Avg Resolution', value: resolvedEntries.length > 0 ? `${avgResolutionHours}h` : '--', color: 'text-neutral-200' },
        { icon: TrendingUp, label: 'This Week', value: thisWeekCount, color: 'text-neutral-200' },
    ];

    const features = [
        {
            icon: ShieldCheck,
            title: "Active Guard",
            description: "Live monitoring for frustration and escalation triggers in real-time conversations."
        },
        {
            icon: Zap,
            title: "Flash Alerts",
            description: "Instant notification dispatched when human help is needed via priority email routing."
        },
        {
            icon: MessageSquare,
            title: "Context Capture",
            description: "AI preserves chat history and intent for seamless transition to human agents."
        },
        {
            icon: History,
            title: "Safe Resolution",
            description: "Secure handover back to AI control once the critical issues are resolved by admin."
        }
    ];

    const steps = [
        {
            number: "01",
            title: "AI Detects Urgency",
            description: "Chatbot detects frustration, explicit human requests, or complex linguistic blockers."
        },
        {
            number: "02",
            title: "Flash Notification",
            description: "AI immediately dispatches a high-priority email alert to your verified admin inbox."
        },
        {
            number: "03",
            title: "Seamless Handover",
            description: "You review the full conversation context and take control directly from the dashboard."
        }
    ];

    return (
        <div className="space-y-12">
            {/* Feature Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {features.map((feature, i) => (
                    <FeatureCard
                        key={i}
                        icon={feature.icon}
                        title={feature.title}
                        description={feature.description}
                        delay={i * 0.1}
                    />
                ))}
            </div>

            {/* Analytics */}
            {config.enabled && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {stats.map((stat, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.05 }}
                            className="p-4 rounded-xl border bg-white/[0.02] border-white/[0.06]"
                        >
                            <div className="flex items-center gap-2 mb-2">
                                <stat.icon className="w-4 h-4 text-neutral-500" />
                                <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">{stat.label}</span>
                            </div>
                            <span className={`text-xl font-bold ${stat.color}`}>{stat.value}</span>
                        </motion.div>
                    ))}
                </div>
            )}

            {/* Active Alerts Section */}
            {hasActiveHandovers && (
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                >
                    <UrgenceActiveList
                        activeHandovers={activeHandovers}
                        onResolved={fetchConfig}
                    />
                </motion.div>
            )}

            {/* How It Works */}
            <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-6 sm:p-8 rounded-xl border bg-white/[0.02] border-white/[0.06]"
            >
                <h2 className="text-lg sm:text-xl font-semibold text-neutral-100 tracking-tight mb-8 font-orbitron">
                    Handover Protocol
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {steps.map((step, i) => (
                        <div key={i} className="space-y-3">
                            <span className="text-2xl font-bold text-neutral-700 tracking-tight">
                                {step.number}
                            </span>
                            <h3 className="text-base font-semibold text-neutral-200 tracking-tight">
                                {step.title}
                            </h3>
                            <p className="text-sm text-neutral-500 leading-relaxed">
                                {step.description}
                            </p>
                        </div>
                    ))}
                </div>
            </motion.div>

            {/* Example Scenario */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="p-6 sm:p-8 rounded-xl border bg-white/[0.02] border-white/[0.06]"
            >
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/[0.04] border border-white/[0.06] text-[10px] font-semibold text-neutral-400 uppercase tracking-wider mb-6">
                    Real-Time Escalation
                </div>
                <h2 className="text-xl sm:text-2xl font-semibold text-neutral-100 tracking-tight mb-4 font-orbitron">
                    Human Intervention
                </h2>
                <p className="text-neutral-400 text-sm leading-relaxed">
                    When the AI reaches the limit of its reasoning or detects emotional distress,
                    the Urgence Protocol kicks in. Admins are notified instantly, ensuring
                    no customer is left frustrated by automated responses.
                </p>
            </motion.div>
        </div>
    );
};
