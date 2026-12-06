/**
 * PaymentModal.tsx
 * Full-screen payment status modal.
 * Phases: waiting → success | failed
 *
 * - waiting: CrystalLoader + pulsing text + "tab opened" message
 * - success: Lottie checkmark animation + confetti + download invoice
 * - failed:  Lottie error animation + retry message
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Player } from '@lottiefiles/react-lottie-player';
import { X, Download, ExternalLink, PartyPopper, RefreshCw, CalendarClock } from 'lucide-react';
import CrystalLoader from '../../../../../global/components/ui/CrystalLoader';
import { generateInvoicePDF, buildInvoiceData } from '../../../../../services/billing/invoice';
import { supabase } from '../../../../../supabase';
import { useBillingState } from '../../../../../services/billing';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { cn } from '../../../../../utils/cn';
import type { PaymentPhase } from '../../../../../services/billing/types';

// ─── Lottie animation sources (FREE animations from LottieFiles) ────
const LOTTIE_SUCCESS = 'https://assets-v2.lottiefiles.com/a/4ee02ed2-117e-11ee-90e6-b322f38e6cc3/EJaZjR0CBe.json';
const LOTTIE_FAILED = 'https://assets2.lottiefiles.com/packages/lf20_ky24lsiz.json';

interface PaymentModalProps {
    /** Current payment phase */
    phase: PaymentPhase;
    /** Plan name for display */
    planName: string;
    /** Plan price for display */
    planPrice: number;
    /** Checkout ID for invoice */
    checkoutId: string | null;
    /** Payment method (from webhook) */
    paymentMethod: string | null;
    /** Close handler */
    onClose: () => void;
}

const PaymentModal = ({
    phase,
    planName,
    planPrice,
    checkoutId,
    paymentMethod,
    onClose,
}: PaymentModalProps) => {
    const confettiRef = useRef<HTMLDivElement>(null);
    const { autoRenew, toggleAutoRenew, subscription } = useBillingState();
    const [autoRenewLoading, setAutoRenewLoading] = useState(false);
    const toast = useToast();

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

    const expiresAt = subscription?.expires_at
        ? new Date(subscription.expires_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        })
        : null;

    // ─── Confetti on Success ─────────────────────────────────
    useEffect(() => {
        if (phase !== 'success' || !confettiRef.current) return;

        const container = confettiRef.current;
        const particles: HTMLDivElement[] = [];
        const colors = ['#3b82f6', '#8b5cf6', '#ec4899', '#10b981', '#f59e0b', '#06b6d4'];

        for (let i = 0; i < 60; i++) {
            const particle = document.createElement('div');
            const color = colors[Math.floor(Math.random() * colors.length)];
            const size = Math.random() * 8 + 4;
            const left = Math.random() * 100;
            const delay = Math.random() * 0.5;
            const duration = Math.random() * 2 + 1.5;

            particle.style.cssText = `
                position: absolute;
                width: ${size}px;
                height: ${size}px;
                background: ${color};
                border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
                left: ${left}%;
                top: -10px;
                opacity: 1;
                animation: confetti-fall ${duration}s ease-out ${delay}s forwards;
            `;
            container.appendChild(particle);
            particles.push(particle);
        }

        return () => {
            particles.forEach(p => p.remove());
        };
    }, [phase]);

    // ─── Download Invoice ────────────────────────────────────
    const handleDownloadInvoice = useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Get user profile for name
            const { data: profile } = await supabase
                .from('profiles')
                .select('full_name')
                .eq('id', user.id)
                .single() as { data: { full_name: string } | null };

            const invoiceData = buildInvoiceData(
                {
                    id: checkoutId || 'unknown',
                    amount: planPrice,
                    status: 'paid',
                    payment_method: paymentMethod,
                    chargily_checkout_id: checkoutId,
                    created_at: new Date().toISOString(),
                    paid_at: new Date().toISOString(),
                },
                planName,
                profile?.full_name || user.email || 'Customer',
                user.email || ''
            );

            await generateInvoicePDF(invoiceData);
            toast.success('Invoice downloaded successfully');
        } catch (err) {
            console.error('[invoice] Failed to generate:', err);
            toast.error(`Failed to download invoice: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
    }, [checkoutId, planName, planPrice, paymentMethod, toast]);

    if (phase === 'idle') return null;

    return createPortal(
        <AnimatePresence>
            <motion.div
                key="payment-modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9999] flex items-center justify-center"
                style={{ backdropFilter: 'blur(8px)', background: 'rgba(0,0,0,0.6)' }}
            >
                {/* Confetti container */}
                {phase === 'success' && (
                    <div ref={confettiRef} className="absolute inset-0 overflow-hidden pointer-events-none" />
                )}

                <motion.div
                    initial={{ scale: 0.85, opacity: 0, y: 20 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.85, opacity: 0, y: 20 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                    className="relative w-full max-w-md mx-4 bg-[#0a0f1e] border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden"
                >
                    {/* Close button */}
                    {phase !== 'waiting' && (
                        <button
                            onClick={onClose}
                            className="absolute top-4 right-4 z-10 p-1.5 rounded-lg bg-neutral-800/50 hover:bg-neutral-700 transition-colors"
                        >
                            <X className="w-4 h-4 text-neutral-400" />
                        </button>
                    )}

                    {/* ─── WAITING Phase ──────────────────────── */}
                    {phase === 'waiting' && (
                        <div className="flex flex-col items-center justify-center p-10 min-h-[360px]">
                            <CrystalLoader size={80} />

                            <h3 className="mt-6 text-xl font-black text-white">
                                Awaiting Payment...
                            </h3>

                            <p className="mt-2 text-sm text-neutral-400 text-center max-w-xs">
                                Complete your payment in the new tab. This window will update automatically.
                            </p>

                            {/* Plan info */}
                            <div className="mt-6 flex items-center gap-3 bg-neutral-900/50 rounded-xl px-5 py-3 border border-neutral-800">
                                <div>
                                    <p className="text-xs text-neutral-500 font-bold uppercase tracking-wider">Plan</p>
                                    <p className="text-sm font-bold text-white">{planName}</p>
                                </div>
                                <div className="w-px h-8 bg-neutral-800" />
                                <div>
                                    <p className="text-xs text-neutral-500 font-bold uppercase tracking-wider">Amount</p>
                                    <p className="text-sm font-bold text-blue-400">{planPrice.toLocaleString()} DA</p>
                                </div>
                            </div>

                            {/* Pulsing indicator */}
                            <div className="mt-6 flex items-center gap-2 text-xs text-neutral-500">
                                <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                                Waiting for Chargily confirmation
                            </div>

                            <div className="mt-4 flex items-center gap-1.5 text-xs text-neutral-600">
                                <ExternalLink className="w-3 h-3" />
                                Payment tab opened
                            </div>

                            {/* Cancel button */}
                            <button
                                onClick={onClose}
                                className="mt-6 px-6 py-2.5 rounded-xl text-sm font-semibold text-neutral-400 hover:text-white bg-neutral-800/50 hover:bg-neutral-700/80 border border-neutral-700/50 transition-all"
                            >
                                Cancel Payment
                            </button>
                        </div>
                    )}

                    {/* ─── SUCCESS Phase ──────────────────────── */}
                    {phase === 'success' && (
                        <div className="flex flex-col items-center justify-center p-10 min-h-[360px]">
                            <div className="w-32 h-32">
                                <Player
                                    autoplay
                                    src={LOTTIE_SUCCESS}
                                    style={{ width: 128, height: 128 }}
                                    keepLastFrame
                                />
                            </div>

                            <div className="mt-4 flex items-center gap-2">
                                <PartyPopper className="w-5 h-5 text-amber-400" />
                                <h3 className="text-xl font-black text-white">
                                    Payment Successful!
                                </h3>
                                <PartyPopper className="w-5 h-5 text-amber-400" />
                            </div>

                            <p className="mt-2 text-sm text-neutral-400 text-center">
                                Welcome to <span className="text-blue-400 font-bold">{planName}</span>!
                                Your plan is now active.
                            </p>

                            {/* Payment details */}
                            <div className="mt-5 w-full bg-green-500/5 border border-green-500/20 rounded-xl p-4">
                                <div className="flex justify-between text-sm">
                                    <span className="text-neutral-500">Plan</span>
                                    <span className="text-white font-bold">{planName}</span>
                                </div>
                                <div className="flex justify-between text-sm mt-2">
                                    <span className="text-neutral-500">Amount</span>
                                    <span className="text-green-400 font-bold">{planPrice.toLocaleString()} DA</span>
                                </div>
                                {paymentMethod && (
                                    <div className="flex justify-between text-sm mt-2">
                                        <span className="text-neutral-500">Method</span>
                                        <span className="text-white font-bold uppercase">{paymentMethod}</span>
                                    </div>
                                )}
                                {expiresAt && (
                                    <div className="flex justify-between text-sm mt-2">
                                        <span className="text-neutral-500 flex items-center gap-1.5">
                                            <CalendarClock className="w-3.5 h-3.5" />
                                            Expires
                                        </span>
                                        <span className="text-neutral-300 font-bold">{expiresAt}</span>
                                    </div>
                                )}
                            </div>

                            {/* Auto-Renew Toggle */}
                            <div className="mt-3 w-full">
                                <button
                                    onClick={handleAutoRenewToggle}
                                    disabled={autoRenewLoading}
                                    className={cn(
                                        'w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all border',
                                        autoRenew
                                            ? 'bg-emerald-500/5 border-emerald-500/20 hover:bg-emerald-500/10'
                                            : 'bg-amber-500/5 border-amber-500/20 hover:bg-amber-500/10',
                                        autoRenewLoading && 'opacity-50 cursor-not-allowed'
                                    )}
                                >
                                    <span className="flex items-center gap-2">
                                        <RefreshCw className={cn(
                                            'w-4 h-4',
                                            autoRenew ? 'text-emerald-400' : 'text-amber-400',
                                            autoRenewLoading && 'animate-spin'
                                        )} />
                                        <span className={autoRenew ? 'text-emerald-400' : 'text-amber-400'}>
                                            Auto-renew
                                        </span>
                                    </span>
                                    <span className={cn(
                                        'px-2.5 py-0.5 rounded-full text-xs font-bold',
                                        autoRenew
                                            ? 'bg-emerald-500/20 text-emerald-400'
                                            : 'bg-amber-500/20 text-amber-400'
                                    )}>
                                        {autoRenew ? 'ON' : 'OFF'}
                                    </span>
                                </button>
                                <p className="mt-1.5 text-[11px] text-neutral-600 text-center">
                                    {autoRenew
                                        ? 'Your plan will renew automatically when it expires.'
                                        : 'Auto-renew is off. You can turn it on anytime.'}
                                </p>
                            </div>

                            {/* Actions */}
                            <div className="mt-6 flex gap-3 w-full">
                                <button
                                    onClick={handleDownloadInvoice}
                                    className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold text-sm hover:shadow-lg hover:shadow-blue-500/20 transition-all active:scale-[0.98]"
                                >
                                    <Download className="w-4 h-4" />
                                    Download Invoice
                                </button>
                                <button
                                    onClick={onClose}
                                    className="px-6 py-3 rounded-xl bg-neutral-800 text-neutral-300 font-bold text-sm hover:bg-neutral-700 transition-colors"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}

                    {/* ─── FAILED Phase ╌──────────────────────── */}
                    {phase === 'failed' && (
                        <div className="flex flex-col items-center justify-center p-10 min-h-[360px]">
                            <div className="w-32 h-32">
                                <Player
                                    autoplay
                                    src={LOTTIE_FAILED}
                                    style={{ width: 128, height: 128 }}
                                    keepLastFrame
                                />
                            </div>

                            <h3 className="mt-4 text-xl font-black text-red-400">
                                Payment Failed
                            </h3>

                            <p className="mt-2 text-sm text-neutral-400 text-center max-w-xs">
                                Your payment could not be processed. Please try again or use a different payment method.
                            </p>

                            {/* Error details */}
                            <div className="mt-5 w-full bg-red-500/5 border border-red-500/20 rounded-xl p-4">
                                <div className="flex justify-between text-sm">
                                    <span className="text-neutral-500">Plan</span>
                                    <span className="text-white font-bold">{planName}</span>
                                </div>
                                <div className="flex justify-between text-sm mt-2">
                                    <span className="text-neutral-500">Amount</span>
                                    <span className="text-neutral-300">{planPrice.toLocaleString()} DA</span>
                                </div>
                                <div className="flex justify-between text-sm mt-2">
                                    <span className="text-neutral-500">Status</span>
                                    <span className="text-red-400 font-bold">Failed</span>
                                </div>
                            </div>

                            <button
                                onClick={onClose}
                                className="mt-6 w-full py-3 px-4 rounded-xl bg-neutral-800 text-white font-bold text-sm hover:bg-neutral-700 transition-colors"
                            >
                                Close
                            </button>
                        </div>
                    )}

                    {/* Bottom glow accent */}
                    <div
                        className="absolute bottom-0 left-0 right-0 h-1"
                        style={{
                            background:
                                phase === 'waiting'
                                    ? 'linear-gradient(90deg, #3b82f6, #8b5cf6, #3b82f6)'
                                    : phase === 'success'
                                        ? 'linear-gradient(90deg, #10b981, #34d399, #10b981)'
                                        : 'linear-gradient(90deg, #ef4444, #f87171, #ef4444)',
                            backgroundSize: '200% 100%',
                            animation: phase === 'waiting' ? 'shimmer-gradient 2s linear infinite' : 'none',
                        }}
                    />
                </motion.div>

                {/* CSS for confetti animation */}
                <style>{`
                    @keyframes confetti-fall {
                        0% { transform: translateY(0) rotate(0deg); opacity: 1; }
                        100% { transform: translateY(80vh) rotate(720deg); opacity: 0; }
                    }
                    @keyframes shimmer-gradient {
                        0% { background-position: 200% 0; }
                        100% { background-position: -200% 0; }
                    }
                `}</style>
            </motion.div>
        </AnimatePresence>,
        document.body
    );
};

export default PaymentModal;
