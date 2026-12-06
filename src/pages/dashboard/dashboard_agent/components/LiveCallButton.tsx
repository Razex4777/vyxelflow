/**
 * LiveCallButton — Voice call trigger button for AgentHeader
 *
 * Glowing phone icon that initiates a voice call.
 * Shows a pulsing ring animation when call is active.
 */

import { motion } from 'framer-motion';
import { Phone, PhoneOff, Loader2 } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { LiveCallStatus } from '../services/live-client';

interface LiveCallButtonProps {
    status: LiveCallStatus;
    onClick: () => void;
}

export const LiveCallButton = ({ status, onClick }: LiveCallButtonProps) => {
    const isActive = status === 'active';
    const isConnecting = status === 'connecting' || status === 'reconnecting';
    const isIdle = status === 'idle';
    const isError = status === 'error';

    const tooltipText = isActive ? 'End voice call'
        : isConnecting ? 'Connecting...'
            : 'Start voice call';

    return (
        <motion.button
            type="button"
            onClick={onClick}
            className={cn(
                'group relative h-8 w-8 rounded-lg flex items-center justify-center',
                'border transition-all duration-200',
                isActive
                    ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400'
                    : isConnecting
                        ? 'bg-amber-500/15 border-amber-500/25 text-amber-400'
                        : isError
                            ? 'bg-red-500/15 border-red-500/25 text-red-400'
                            : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/20',
            )}
            whileTap={{ scale: 0.9 }}
            aria-label={tooltipText}
        >
            {/* Pulsing ring when active */}
            {isActive && (
                <motion.div
                    className="absolute inset-0 rounded-lg border-2 border-emerald-400/40"
                    animate={{
                        scale: [1, 1.3, 1],
                        opacity: [0.4, 0, 0.4],
                    }}
                    transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: 'easeInOut',
                    }}
                />
            )}

            {isConnecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin pointer-events-none" />
            ) : isActive ? (
                <PhoneOff className="w-3.5 h-3.5 pointer-events-none" />
            ) : (
                <Phone className="w-3.5 h-3.5 pointer-events-none" />
            )}
            <span className="kb-tooltip kb-tooltip-bottom">{tooltipText}</span>
        </motion.button>
    );
};
