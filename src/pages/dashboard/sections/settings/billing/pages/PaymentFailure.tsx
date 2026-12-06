/**
 * PaymentFailure.tsx
 * Standalone page shown after failed/cancelled Chargily payment.
 * Shake animation on the error icon, retry button, contact support link.
 */

import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { XCircle, RefreshCw, MessageCircle } from 'lucide-react';

const PaymentFailure = () => {
    const navigate = useNavigate();

    return (
        <div className="min-h-full bg-[#0A0A0A] flex items-center justify-center p-4 relative overflow-hidden">
            {/* Background glow */}
            <div className="absolute inset-0">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-red-500/5 rounded-full blur-[120px]" />
            </div>

            {/* Failure card */}
            <motion.div
                initial={{ opacity: 0, scale: 0.8, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                className="relative bg-[#141416] border border-neutral-800 rounded-2xl p-8 md:p-12 max-w-md w-full text-center"
            >
                {/* X icon with shake */}
                <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 15 }}
                    className="relative mx-auto w-20 h-20 mb-6"
                >
                    <div className="relative w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/30">
                        <motion.div
                            animate={{ x: [0, -5, 5, -5, 5, 0] }}
                            transition={{ delay: 0.5, duration: 0.5 }}
                        >
                            <XCircle className="w-10 h-10 text-red-400" />
                        </motion.div>
                    </div>
                </motion.div>

                <motion.h1
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    className="text-2xl md:text-3xl font-black text-white mb-2"
                >
                    Payment Not Completed
                </motion.h1>

                <motion.p
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                    className="text-neutral-400 mb-8"
                >
                    Your payment was cancelled or could not be processed. No charges were made.
                </motion.p>

                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6 }}
                    className="space-y-3"
                >
                    {/* Retry button */}
                    <button
                        onClick={() => navigate('/dashboard/settings/billing')}
                        className="w-full py-3 px-6 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-sm hover:shadow-lg hover:shadow-blue-500/20 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                    >
                        <RefreshCw className="w-4 h-4" />
                        Try Again
                    </button>

                    {/* Contact support link */}
                    <button
                        onClick={() => window.open('mailto:support@vyxelflow.com', '_blank')}
                        className="w-full py-3 px-6 rounded-xl bg-neutral-800 text-neutral-300 font-bold text-sm hover:bg-neutral-700 transition-all flex items-center justify-center gap-2"
                    >
                        <MessageCircle className="w-4 h-4" />
                        Contact Support
                    </button>
                </motion.div>

                <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.7 }}
                    className="mt-6 text-xs text-neutral-600"
                >
                    If you believe this is an error, please contact our support team.
                </motion.p>
            </motion.div>
        </div>
    );
};

export default PaymentFailure;
