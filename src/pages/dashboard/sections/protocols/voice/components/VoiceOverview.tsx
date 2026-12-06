import { motion } from 'framer-motion';
import { Mic2, Radio, Ear, Activity } from 'lucide-react';
import { cn } from '@/utils/cn';

interface FeatureCardProps {
    icon: any;
    title: string;
    description: string;
    delay?: number;
    color?: string;
}

const FeatureCard = ({ icon: Icon, title, description, delay = 0, color = 'violet' }: FeatureCardProps) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay, duration: 0.5 }}
        className="relative p-6 rounded-2xl border border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a] hover:border-white/[0.12] transition-all duration-300 group overflow-hidden"
    >
        <div className={cn(
            "absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500",
            color === 'violet' && "bg-[#c5f04a]/10",
        )} />
        <div className={cn(
            "w-12 h-12 rounded-xl flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300",
            color === 'violet' && "bg-[#c5f04a]/10 text-[#c5f04a]",
        )}>
            <Icon className="w-6 h-6" />
        </div>
        <h3 className="text-base font-black text-white tracking-tight mb-2 uppercase italic">{title}</h3>
        <p className="text-xs text-neutral-500 leading-relaxed font-medium">
            {description}
        </p>
    </motion.div>
);

export const VoiceOverview = () => {
    const features = [
        {
            icon: Mic2,
            title: "VyxelFlow TTS",
            description: "Industry-leading Text-To-Speech powered by VyxelFlow AI. Natural, human-sounding synthesis.",
            color: 'violet'
        },
        {
            icon: Ear,
            title: "Auto Generation",
            description: "AI autonomously decides when to send a voice note based on sentiment and long conversational context.",
            color: 'violet'
        },
        {
            icon: Activity,
            title: "Multiple Personas",
            description: "Select between distinct voice personas (e.g., Aoede, Puck) perfectly matched to your brand identity.",
            color: 'violet'
        },
        {
            icon: Radio,
            title: "Omnichannel Audio",
            description: "Plays flawlessly natively across Instagram Direct and Facebook Messenger voice protocols.",
            color: 'violet'
        }
    ];

    const steps = [
        {
            number: "01",
            title: "Trigger Check",
            description: "The protocol assesses configuration limits and conditions to determine if audio output is permitted."
        },
        {
            number: "02",
            title: "Synthesis Pipeline",
            description: "Text is routed directly to VyxelFlow TTS for zero-latency, high-fidelity audio stream rendering."
        },
        {
            number: "03",
            title: "Native Delivery",
            description: "The audio byte-stream is encoded and securely transmitted as a native Voice message within Messenger or Instagram."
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
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-[#c5f04a]/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />

                <h2 className="text-xl sm:text-3xl font-black tracking-tight mb-6 sm:mb-12 uppercase flex items-center gap-4 italic text-[#c5f04a]">
                    <div className="w-10 h-10 rounded-full bg-[#c5f04a] text-black flex items-center justify-center text-lg font-black not-italic rotate-12">
                        +
                    </div>
                    Voice Engine Flow
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 md:gap-12 relative z-10">
                    {steps.map((step, i) => (
                        <div key={i} className="space-y-4">
                            <span className="text-3xl sm:text-5xl font-black text-[#c5f04a]/20 tracking-tighter italic">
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
                <div className="p-5 sm:p-8 md:p-10 rounded-2xl sm:rounded-[2.5rem] border border-white/5 bg-[#0D0D0D] flex flex-col justify-center relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-[#c5f04a]/5 blur-[120px] rounded-full translate-x-1/2 -translate-y-1/2 pointer-events-none" />
                    <div className="rounded-full text-[10px] font-bold px-4 py-1 border border-[#c5f04a]/30 text-[#c5f04a] uppercase tracking-widest w-fit mb-6 relative z-10">
                        Voice Interaction
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight mb-6 uppercase leading-tight italic relative z-10">
                        Audio <br /> <span className="text-[#c5f04a]">Immersion</span>
                    </h2>
                    <p className="text-neutral-400 text-base sm:text-lg leading-relaxed font-medium relative z-10">
                        The Voice Protocol fundamentally bridges the gap between text-based chatbots and human interactions. 
                        Give your bot a soul with advanced audio synthesis, breaking through text fatigue to create authentic intimacy 
                        and higher conversion rates with your users.
                    </p>
                </div>

                <div className="rounded-[2.5rem] overflow-hidden border border-white/5 bg-black p-4 relative group flex flex-col justify-center items-center h-full min-h-[300px]">
                    <Activity className="w-32 h-32 text-[#c5f04a]/20 group-hover:scale-110 group-hover:text-[#c5f04a]/40 transition-all duration-700" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-60 pointer-events-none" />
                </div>
            </motion.div>
        </div>
    );
};
