import { motion } from 'framer-motion';
import { Eye, MessageSquare, History, BrainCircuit } from 'lucide-react';
import type { AnticipatorySoulConfig } from '@/supabase/types/protocols.types';
import { cn } from '@/utils/cn';
import { SoulMetrics } from './SoulMetrics';

interface FeatureCardProps {
    icon: any;
    title: string;
    description: string;
    delay?: number;
    color?: string;
}

const FeatureCard = ({ icon: Icon, title, description, delay = 0, color = 'amber' }: FeatureCardProps) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay, duration: 0.5 }}
        className="relative p-6 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] hover:border-white/[0.12] transition-all duration-300 group overflow-hidden"
    >
        <div className={cn(
            "absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500",
            color === 'amber' && "bg-amber-500/10",
            color === 'emerald' && "bg-emerald-500/10",
            color === 'blue' && "bg-blue-500/10",
            color === 'purple' && "bg-purple-500/10",
            color === 'teal' && "bg-teal-500/10"
        )} />
        <div className={cn(
            "w-12 h-12 rounded-xl flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300",
            color === 'amber' && "bg-amber-500/10 text-amber-500",
            color === 'emerald' && "bg-emerald-500/10 text-emerald-500",
            color === 'blue' && "bg-blue-500/10 text-blue-500",
            color === 'purple' && "bg-purple-500/10 text-purple-500",
            color === 'teal' && "bg-teal-500/10 text-teal-500"
        )}>
            <Icon className="w-6 h-6" />
        </div>
        <h3 className="text-base font-black text-white tracking-tight mb-2 uppercase italic">{title}</h3>
        <p className="text-xs text-neutral-500 leading-relaxed font-medium">
            {description}
        </p>
    </motion.div>
);

interface AnticipatorySoulOverviewProps {
    config: AnticipatorySoulConfig;
}

export const AnticipatorySoulOverview = ({ config }: AnticipatorySoulOverviewProps) => {

    const features = [
        {
            icon: Eye,
            title: "Seen Detection",
            description: "Tracks exactly when users view your messages using Facebook's read watermark technology.",
            color: 'amber'
        },
        {
            icon: BrainCircuit,
            title: "Behavioral Logic",
            description: "AI analyzes the conversation context to determine if a user is stuck or just busy before following up.",
            color: 'purple'
        },
        {
            icon: MessageSquare,
            title: "Smart Re-engagement",
            description: "Automatically sends personalized, context-aware messages to bring users back into the loop.",
            color: 'teal'
        },
        {
            icon: History,
            title: "Performance Audit",
            description: "Comprehensive logging of all re-engagement attempts and successful conversions.",
            color: 'blue'
        }
    ];

    const steps = [
        {
            number: "01",
            title: "User Leaves Seen",
            description: "A customer reads the bot's message but doesn't reply within your configured time window."
        },
        {
            number: "02",
            title: "AI Analysis",
            description: "AI reviews the conversation history and your custom instructions to draft a perfect follow-up."
        },
        {
            number: "03",
            title: "Silent Recovery",
            description: "The bot sends the message autonomously, recovering potentially lost leads or resolving open questions."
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
                        color={feature.color}
                    />
                ))}
            </div>

            <SoulMetrics />

            {/* Current configuration summary */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
                <div className="p-8 rounded-[2rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] flex flex-col items-center text-center">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-[0.2em] mb-2">Wait Threshold</span>
                    <span className="text-4xl font-black text-amber-500 font-orbitron">{config.wait_hours}h</span>
                </div>
                <div className="p-8 rounded-[2rem] border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] flex flex-col items-center text-center">
                    <span className="text-[10px] font-black text-neutral-500 uppercase tracking-[0.2em] mb-2">Max Repetitions</span>
                    <span className="text-4xl font-black text-purple-500 font-orbitron">{config.max_repetitions}x</span>
                </div>
            </motion.div>

            {/* How It Works */}
            <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-gradient-to-br from-[#1A1A1A] to-black relative overflow-hidden"
            >
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />

                <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight mb-6 sm:mb-12 uppercase flex items-center gap-4 italic text-amber-500">
                    <div className="w-10 h-10 rounded-full bg-amber-500 text-black flex items-center justify-center text-lg font-black not-italic rotate-12">
                        ?
                    </div>
                    Behavioral Logic Flow
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 md:gap-12 relative z-10">
                    {steps.map((step, i) => (
                        <div key={i} className="space-y-4">
                            <span className="text-3xl sm:text-5xl font-black text-amber-500/20 tracking-tighter italic">
                                {step.number}
                            </span>
                            <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight italic">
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
                    <div className="rounded-full text-[10px] font-bold px-4 py-1 border border-amber-500/30 text-amber-500 uppercase tracking-widest w-fit mb-6">
                        Anticipatory Intelligence
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight mb-6 uppercase leading-tight italic">
                        The Soul <br /> <span className="text-amber-500">of Interaction</span>
                    </h2>
                    <p className="text-neutral-400 text-base sm:text-lg leading-relaxed font-medium">
                        A user going silent after seeing a message doesn't mean the conversation is over.
                        It often means they need a nudge, a clarification, or a simpler explanation.
                        The Anticipatory Soul protocol ensures those moments are captured and converted.
                    </p>
                </div>

                <div className="rounded-[2.5rem] overflow-hidden border border-white/5 bg-black p-4 relative group">
                    <img
                        src="/assets/protocols/anticipatory-soul-example.svg"
                        alt="Anticipatory Soul Protocol Scenario"
                        className="w-full h-full object-cover rounded-[1.5rem] opacity-80 group-hover:opacity-100 transition-opacity"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-60 pointer-events-none" />
                </div>
            </motion.div>
        </div>
    );
};
