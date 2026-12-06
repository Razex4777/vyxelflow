/**
 * PaymentSuccess.tsx
 * Standalone page shown after successful Chargily payment.
 * CSS-only confetti animation, auto-redirects to billing settings after 8 seconds.
 */

import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle, ArrowRight, RefreshCw } from 'lucide-react';
import { useBillingState } from '../../../../../../services/billing';
import { cn } from '../../../../../../utils/cn';

interface ConfettiProps {
    left: number;
    delay: number;
    duration: number;
    size: number;
    rotation: number;
    color: string;
}

/** CSS-only confetti particles */
const ConfettiPiece = ({ left, delay, duration, size, rotation, color }: ConfettiProps) => {
    return (
        <div
            className="absolute top-0 animate-confetti-fall"
            style={{
                left: `${left}%`,
                animationDelay: `${delay}s`,
                animationDuration: `${duration}s`,
                width: `${size}px`,
                height: `${size * 1.5}px`,
                backgroundColor: color,
                borderRadius: '2px',
                '--initial-rotation': `${rotation}deg`,
            } as React.CSSProperties}
        />
    );
};

const PaymentSuccess = () => {
    const navigate = useNavigate();
    const [countdown, setCountdown] = useState(8);
    const { currentPlan, autoRenew, toggleAutoRenew } = useBillingState();
    const [autoRenewLoading, setAutoRenewLoading] = useState(false);

    const planName = currentPlan?.name || 'Pro';

    // Memoize confetti state to avoid re-randomization on re-renders
    const confettiProps = useMemo(() => {
        const colors = ['#3B82F6', '#06B6D4', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444'];
        return Array.from({ length: 50 }, (_, i) => ({
            left: Math.random() * 100,
            delay: Math.random() * 3,
            duration: 2 + Math.random() * 3,
            size: 4 + Math.random() * 6,
            rotation: Math.random() * 360,
            color: colors[i % colors.length],
        }));
    }, []);

    const handleAutoRenewToggle = async () => {
        setAutoRenewLoading(true);
        try {
            await toggleAutoRenew();
        } catch (err) {
            console.error('[billing] Auto-renew toggle failed:', err);
        } finally {
            setAutoRenewLoading(false);
        }
    };

    // Auto-redirect countdown
    useEffect(() => {
        const timer = setInterval(() => {
            setCountdown(prev => {
                if (prev <= 1) {
                    clearInterval(timer);
                    navigate('/dashboard/settings/billing');
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [navigate]);

    return (
        <div className="min-h-full bg-[#0A0A0A] flex items-center justify-center p-4 relative overflow-hidden">
            {/* Confetti container */}
            <div className="absolute inset-0 pointer-events-none">
                {confettiProps.map((props, i) => (
                    <ConfettiPiece key={i} {...props} />
                ))}
            </div>

            {/* Background glow */}
            <div className="absolute inset-0">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-green-500/5 rounded-full blur-[120px]" />
            </div>

            {/* Success card */}
            <motion.div
                initial={{ opacity: 0, scale: 0.8, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                className="relative bg-[#141416] border border-neutral-800 rounded-2xl p-8 md:p-12 max-w-md w-full text-center"
            >
                {/* Check icon with pulse */}
                <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 10 }}
                    className="relative mx-auto w-20 h-20 mb-6"
                >
                    <div className="absolute inset-0 bg-green-500/20 rounded-full animate-ping" />
                    <div className="relative w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center border border-green-500/30">
                        <CheckCircle className="w-10 h-10 text-green-400" />
                    </div>
                </motion.div>

                <motion.h1
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    className="text-2xl md:text-3xl font-black text-white mb-2"
                >
                    Welcome to {planName}!
                </motion.h1>

                <motion.p
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                    className="text-neutral-400 mb-6"
                >
                    Your payment was successful. Your plan has been upgraded.
                </motion.p>

                {/* Auto-Renew Badge + Toggle */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.55 }}
                    className="mb-6"
                >
                    <button
                        onClick={handleAutoRenewToggle}
                        disabled={autoRenewLoading}
                        className={cn(
                            'inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all border',
                            autoRenew
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20',
                            autoRenewLoading && 'opacity-50 cursor-not-allowed'
                        )}
                    >
                        <RefreshCw className={cn('w-3.5 h-3.5', autoRenewLoading && 'animate-spin')} />
                        Auto-renew {autoRenew ? 'ON' : 'OFF'}
                    </button>
                    <p className="mt-2 text-[11px] text-neutral-600">
                        {autoRenew
                            ? 'Your plan will renew automatically at the end of the billing cycle.'
                            : 'Auto-renew is off. You can turn it on anytime from billing settings.'}
                    </p>
                </motion.div>

                <motion.button
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6 }}
                    onClick={() => navigate('/dashboard/settings/billing')}
                    className="w-full py-3 px-6 rounded-xl bg-gradient-to-r from-green-500 to-emerald-500 text-white font-bold text-sm hover:shadow-lg hover:shadow-green-500/20 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                >
                    Go to Dashboard
                    <ArrowRight className="w-4 h-4" />
                </motion.button>

                <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.7 }}
                    className="mt-4 text-xs text-neutral-600"
                >
                    Auto-redirecting in {countdown}s...
                </motion.p>
            </motion.div>

            {/* Confetti CSS animation */}
            <style>{`
        @keyframes confetti-fall {
          0% { transform: translateY(-10vh) rotate(var(--initial-rotation, 0deg)); opacity: 1; }
          100% { transform: translateY(110vh) rotate(calc(var(--initial-rotation, 0deg) + 720deg)); opacity: 0; }
        }
        .animate-confetti-fall {
          animation: confetti-fall linear infinite;
        }
      `}</style>
        </div>
    );
};

export default PaymentSuccess;
