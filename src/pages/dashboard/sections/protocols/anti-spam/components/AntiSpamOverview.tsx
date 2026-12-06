import { motion } from 'framer-motion';
import { ShieldAlert, MessageSquare, Zap, ShieldCheck } from 'lucide-react';
import { usePage } from '@/global/contexts/PageContext';
import { useState, useEffect } from 'react';
import { protocolsService } from '@/supabase/protocols';
import { cn } from '@/utils/cn';

interface FeatureCardProps {
    icon: any;
    title: string;
    description: string;
    delay?: number;
}

const FeatureCard = ({ icon: Icon, title, description, delay = 0 }: FeatureCardProps) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay, duration: 0.5 }}
        className="relative p-6 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] hover:border-white/[0.12] transition-all duration-300 group overflow-hidden"
    >
        <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/10 blur-[60px] rounded-full translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
        <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300">
            <Icon className="w-6 h-6 text-rose-400" />
        </div>
        <h3 className="text-base font-black text-white tracking-tight mb-2 uppercase italic">{title}</h3>
        <p className="text-xs text-neutral-500 leading-relaxed font-medium">
            {description}
        </p>
    </motion.div>
);

export const AntiSpamOverview = () => {
    const { selectedPageId } = usePage();
    const [config, setConfig] = useState<any>(null);

    const fetchConfig = async () => {
        if (!selectedPageId) return;
        const data = await protocolsService.getProtocolsByPage(selectedPageId);
        setConfig(data?.anti_spam || { enabled: false });
    };

    useEffect(() => {
        fetchConfig();
    }, [selectedPageId]);

    const features = [
        {
            icon: ShieldAlert,
            title: "Sentiment Guard",
            description: "Monitors conversation history for toxic or negative patterns and takes protective action."
        },
        {
            icon: Zap,
            title: "AI Timeout Decision",
            description: "Gemini analyzes spam severity and conversation context to decide optimal mute duration."
        },
        {
            icon: MessageSquare,
            title: "Burst Batching",
            description: "Automatically combines rapid-fire user messages into a single thought for better AI context."
        },
        {
            icon: ShieldCheck,
            title: "Spam Filter",
            description: "Proprietary AI filters for gibberish, excessive emojis, and repetitive symbol flooding."
        }
    ];

    const steps = [
        {
            number: "01",
            title: "Smart Detection",
            description: "Gemini Lite independently detects spam and sentiment confidence in every incoming message."
        },
        {
            number: "02",
            title: "Contextual Analysis",
            description: "If persistence is detected, the AI reviews the last 20 messages to categorize user intent."
        },
        {
            number: "03",
            title: "Dynamic Protection",
            description: "The system applies either a fixed or AI-decided temporary timeout via PSID shadowing."
        }
    ];

    return (
        <div className="space-y-12">
            {/* Feature Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {features.map((feature, i) => {
                    let dynamicDesc = feature.description;
                    if (config && config.enabled) {
                        if (feature.title === 'Sentiment Guard' && typeof config.sensitivity_threshold === 'number') {
                            dynamicDesc += ` (Trigger: ${(config.sensitivity_threshold * 100).toFixed(0)}%)`;
                        } else if (feature.title === 'Spam Filter' && typeof config.sensitivity_threshold === 'number') {
                            dynamicDesc += ` (Sensitivity: ${(config.sensitivity_threshold * 100).toFixed(0)}%)`;
                        }
                    }

                    return (
                        <FeatureCard
                            key={i}
                            icon={feature.icon}
                            title={feature.title}
                            description={dynamicDesc}
                            delay={i * 0.1}
                        />
                    );
                })}
            </div>

            {/* How It Works */}
            <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-gradient-to-br from-[#1A1A1A] to-black relative overflow-hidden"
            >
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-amber-500/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />

                <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight mb-6 sm:mb-12 uppercase flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center text-lg font-black">
                        ?
                    </div>
                    How it Works
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 md:gap-12 relative z-10">
                    {steps.map((step, i) => (
                        <div key={i} className="space-y-4">
                            <span className="text-3xl sm:text-5xl font-black text-amber-500/20 tracking-tighter italic">
                                {step.number}
                            </span>
                            <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight">
                                {step.title}
                            </h3>
                            <p className="text-sm text-neutral-400 leading-relaxed font-medium">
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
                transition={{ delay: 0.4 }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-8"
            >
                <div className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-[#0D0D0D] flex flex-col justify-center">
                    <Badge variant="outline" className="w-fit mb-6 border-amber-500/30 text-amber-500 font-black tracking-widest uppercase py-1 px-4">
                        Live Simulation
                    </Badge>
                    <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight mb-6 uppercase leading-tight">
                        Shadow <br /> <span className="text-amber-500">Deflection</span>
                    </h2>
                    <p className="text-neutral-400 text-base sm:text-lg leading-relaxed font-medium">
                        When a user sends repeated symbols or abusive language, the AI silently mutes them.
                        The user believes they are still sending messages, but your inbox remains clean and protected.
                    </p>
                </div>

                <div className="rounded-[2.5rem] overflow-hidden border border-white/5 bg-black p-4 relative group">
                    <img
                        src="/assets/protocols/anti-spam-example.png"
                        alt="Anti-Spam Case"
                        className="w-full h-full object-cover rounded-[1.5rem] opacity-80 group-hover:opacity-100 transition-opacity"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-60 pointer-events-none" />
                </div>
            </motion.div>
        </div>
    );
};

const Badge = ({ children, variant, className }: any) => (
    <div className={cn(
        "rounded-full text-[10px] font-bold px-2 py-0.5 whitespace-nowrap",
        variant === 'outline' ? "border" : "bg-white/10",
        className
    )}>
        {children}
    </div>
);
