import { motion } from 'framer-motion';
import { Heart, TrendingUp, Mic2, MousePointer2 } from 'lucide-react';
import { cn } from '@/utils/cn';

interface FeatureCardProps {
    icon: any;
    title: string;
    description: string;
    delay?: number;
    color?: string;
}

const FeatureCard = ({ icon: Icon, title, description, delay = 0, color = 'teal' }: FeatureCardProps) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay, duration: 0.5 }}
        className="relative p-6 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] hover:border-white/[0.12] transition-all duration-300 group overflow-hidden"
    >
        <div className={cn(
            "absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500",
            color === 'teal' && "bg-teal-500/10",
            color === 'pink' && "bg-pink-500/10",
            color === 'cyan' && "bg-cyan-500/10",
            color === 'yellow' && "bg-yellow-500/10"
        )} />
        <div className={cn(
            "w-12 h-12 rounded-xl flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300",
            color === 'teal' && "bg-teal-500/10 text-teal-500",
            color === 'pink' && "bg-pink-500/10 text-pink-500",
            color === 'cyan' && "bg-cyan-500/10 text-cyan-500",
            color === 'yellow' && "bg-yellow-500/10 text-yellow-500"
        )}>
            <Icon className="w-6 h-6" />
        </div>
        <h3 className="text-base font-black text-white tracking-tight mb-2 uppercase italic">{title}</h3>
        <p className="text-xs text-neutral-500 leading-relaxed font-medium">
            {description}
        </p>
    </motion.div>
);

export const EngagementOverview = () => {
    const features = [
        {
            icon: Heart,
            title: "Smart Reactions",
            description: "AI-driven emoji reactions that match message sentiment and context automatically.",
            color: 'teal'
        },
        {
            icon: MousePointer2,
            title: "Quick Replies",
            description: "Interactive suggestion chips that guide users and speed up high-conversion flows.",
            color: 'teal'
        },
        {
            icon: Mic2,
            title: "Voice Dynamics",
            description: "Seamless switching between high-fidelity text-to-speech and traditional text responses.",
            color: 'teal'
        },
        {
            icon: TrendingUp,
            title: "Engagement Boost",
            description: "Statistically proven to increase user retention and satisfaction through micro-interactions.",
            color: 'teal'
        }
    ];

    const steps = [
        {
            number: "01",
            title: "Context Analysis",
            description: "AI analyzes the emotional tone and intent of incoming messages in milliseconds."
        },
        {
            number: "02",
            title: "Interaction Choice",
            description: "The protocol decides the best mix of reactions, replies, or voice to maintain immersion."
        },
        {
            number: "03",
            title: "Dynamic Delivery",
            description: "Responses are delivered with natural timing and human-like engagement markers."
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

            {/* How It Works */}
            <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-gradient-to-br from-[#1A1A1A] to-black relative overflow-hidden"
            >
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-teal-500/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />

                <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight mb-6 sm:mb-12 uppercase flex items-center gap-4 italic text-teal-500">
                    <div className="w-10 h-10 rounded-full bg-teal-500 text-black flex items-center justify-center text-lg font-black not-italic rotate-12">
                        +
                    </div>
                    Engagement Flow
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 md:gap-12 relative z-10">
                    {steps.map((step, i) => (
                        <div key={i} className="space-y-4">
                            <span className="text-3xl sm:text-5xl font-black text-teal-500/20 tracking-tighter italic">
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
                    <div className="rounded-full text-[10px] font-bold px-4 py-1 border border-teal-500/30 text-teal-500 uppercase tracking-widest w-fit mb-6">
                        Interaction Demo
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight mb-6 uppercase leading-tight italic">
                        Rich AI <br /> <span className="text-teal-500">Multimodal</span>
                    </h2>
                    <p className="text-neutral-400 text-base sm:text-lg leading-relaxed font-medium">
                        The Engagement Protocol transforms static chatbots into dynamic entities.
                        By utilizing non-verbal cues (reactions) and multimodal output (voice),
                        it builds a stronger psychological bond with your customers.
                    </p>
                </div>

                <div className="rounded-[2.5rem] overflow-hidden border border-white/5 bg-black p-4 relative group">
                    <img
                        src="/assets/protocols/engagement-example.svg"
                        alt="Engagement Protocol Interaction"
                        className="w-full h-full object-cover rounded-[1.5rem] opacity-80 group-hover:opacity-100 transition-opacity"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-60 pointer-events-none" />
                </div>
            </motion.div>
        </div>
    );
};

