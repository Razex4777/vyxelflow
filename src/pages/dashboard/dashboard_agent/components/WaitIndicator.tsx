import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Loader2, CheckCircle2 } from 'lucide-react';
import { cn } from '../../../../utils/cn';

interface WaitIndicatorProps {
    delaySeconds: number;
    reason: string;
    startedAt: number;
    completed?: boolean;
}

export const WaitIndicator = ({ delaySeconds, reason, startedAt, completed }: WaitIndicatorProps) => {
    const [timeLeft, setTimeLeft] = useState(completed ? 0 : delaySeconds);
    const [isExpanded, setIsExpanded] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (completed) {
            setTimeLeft(0);
            return;
        }

        const calculateTimeLeft = () => {
            const elapsed = Math.floor((Date.now() - startedAt) / 1000);
            return Math.max(0, delaySeconds - elapsed);
        };

        setTimeLeft(calculateTimeLeft());
        const interval = setInterval(() => {
            setTimeLeft(calculateTimeLeft());
        }, 1000);

        return () => clearInterval(interval);
    }, [delaySeconds, startedAt, completed]);

    const progress = completed ? 100 : Math.max(0, Math.min(100, (timeLeft / delaySeconds) * 100));

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const handleToggleExpand = () => {
        const nextState = !isExpanded;
        setIsExpanded(nextState);
        if (nextState) {
            setTimeout(() => {
                containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 150); // slight delay to allow layout to expand
        }
    };

    // Animation variants based on state
    const borderColor = completed ? 'border-teal-500/30' : 'border-cyan-500/15';
    const bgGradient = completed ? 'from-teal-950/40 to-teal-900/10' : 'from-cyan-950/40 to-cyan-900/10';
    const textColor = completed ? 'from-teal-300 via-white to-teal-400' : 'from-cyan-300 via-white to-cyan-400';
    const iconColor = completed ? 'text-teal-400' : 'text-cyan-400';
    const timeColor = completed ? 'text-teal-400/80' : 'text-cyan-400/80';
    const dropColor = completed ? 'text-teal-500/60 group-hover:text-teal-400' : 'text-cyan-500/60 group-hover:text-cyan-400';

    return (
        <motion.div
            ref={containerRef}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className={cn("ml-12 mt-2 mb-2 max-w-[85%]", completed ? "opacity-80" : "")}
        >
            <div className={cn("flex flex-col rounded-xl border overflow-hidden backdrop-blur-md transition-colors duration-700", borderColor, bgGradient, completed ? "shadow-md shadow-teal-900/10" : "shadow-lg shadow-cyan-900/5")}>

                {/* Header (Always Visible) */}
                <button
                    onClick={handleToggleExpand}
                    className={cn("flex items-center gap-3 px-4 py-2.5 w-full text-left transition-colors group relative overflow-hidden", completed ? "hover:bg-teal-500/5" : "hover:bg-cyan-500/5")}
                >
                    {/* Shiny hover Sweep effect */}
                    {!completed && (
                        <motion.div
                            className="absolute inset-0 w-[200%] h-full pointer-events-none opacity-0 group-hover:opacity-100"
                            style={{
                                background: 'linear-gradient(90deg, transparent 0%, rgba(34, 211, 238, 0.05) 50%, transparent 100%)',
                            }}
                            animate={{ x: ['-50%', '0%'] }}
                            transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                        />
                    )}

                    {completed ? (
                        <motion.div
                            initial={{ scale: 0.5, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: "spring", stiffness: 300, damping: 20 }}
                        >
                            <CheckCircle2 className={cn("w-4 h-4 flex-shrink-0", iconColor)} />
                        </motion.div>
                    ) : (
                        <Loader2 className={cn("w-4 h-4 animate-spin flex-shrink-0", iconColor)} />
                    )}

                    <div className="flex-1 flex items-center justify-between overflow-hidden">
                        <span className={cn("text-sm font-medium bg-gradient-to-r bg-clip-text text-transparent truncate pr-2", textColor, !completed && "animate-pulse")}>
                            {completed ? 'Background process finished' : 'Thinking & Executing...'}
                        </span>

                        <div className="flex items-center gap-3 flex-shrink-0">
                            <span className={cn("text-xs font-mono font-medium drop-shadow-sm", timeColor)}>
                                {formatTime(completed ? delaySeconds : timeLeft)}
                            </span>
                            <motion.div
                                animate={{ rotate: isExpanded ? 180 : 0 }}
                                transition={{ duration: 0.2, ease: "easeInOut" }}
                            >
                                <ChevronDown className={cn("w-4 h-4 transition-colors", dropColor)} />
                            </motion.div>
                        </div>
                    </div>
                </button>

                {/* Collapsible Content */}
                <AnimatePresence>
                    {isExpanded && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: "easeInOut" }}
                            className={cn("border-t overflow-hidden", completed ? "border-teal-500/10" : "border-cyan-500/10")}
                        >
                            <div className={cn("p-4 flex flex-col gap-4", completed ? "bg-teal-950/20" : "bg-cyan-950/20")}>
                                <div className="flex items-start gap-2">
                                    <div className={cn("w-1.5 h-1.5 rounded-full mt-2", completed ? "bg-teal-500 shadow-[0_0_8px_rgba(20,184,166,0.8)]" : "bg-cyan-500 shadow-[0_0_8px_rgba(34,211,238,0.8)]")} />
                                    <div className={cn("text-sm whitespace-pre-wrap leading-relaxed flex-1 font-mono tracking-tight", completed ? "text-teal-100/80" : "text-cyan-100/80")}>
                                        {reason || 'Processing autonomous instructions...'}
                                    </div>
                                </div>

                                {/* Progress Bar */}
                                {!completed && (
                                    <div className="w-full h-1 bg-cyan-950/80 rounded-full overflow-hidden relative shadow-inner">
                                        <motion.div
                                            className="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-600 to-cyan-400 shadow-[0_0_10px_0_rgba(34,211,238,0.5)]"
                                            initial={{ width: '100%' }}
                                            animate={{ width: `${progress}%` }}
                                            transition={{ duration: 1, ease: 'linear' }}
                                        />
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </motion.div>
    );
};
