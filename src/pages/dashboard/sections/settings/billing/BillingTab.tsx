import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CreditCard, Clock, AlertTriangle, RefreshCw, Zap, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { useBillingState, useCheckout, usePaymentStatus, PLAN_IDS } from '../../../../../services/billing';
import { plansService } from '../../../../../supabase/plans';
import type { BillingPlan } from '../../../../../services/billing/types';
import PlanCard from './PlanCard';
import PaymentModal from './PaymentModal';
import PaymentHistoryTable from './PaymentHistoryTable';
import { cn } from '../../../../../utils/cn';

const BillingTab = () => {
    const { currentPlan, subscription, remainingDays, isFreePlan, isExpired, autoRenew, loading: billingLoading, refetch: refetchBilling, toggleAutoRenew } = useBillingState();
    const { initiateCheckout, loading: checkoutLoading } = useCheckout();
    const { phase, paymentMethod, startPolling, reset: resetPayment } = usePaymentStatus();
    const [allPlans, setAllPlans] = useState<BillingPlan[]>([]);
    const [plansLoading, setPlansLoading] = useState(true);
    const [plansError, setPlansError] = useState<string | null>(null);
    const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
    const [autoRenewLoading, setAutoRenewLoading] = useState(false);

    // Track current checkout for the modal
    const [activeCheckout, setActiveCheckout] = useState<{
        checkoutId: string;
        planName: string;
        planPrice: number;
    } | null>(null);

    // Fetch all available plans
    useEffect(() => {
        const fetchPlans = async () => {
            try {
                const plans = await plansService.getPlans();
                setAllPlans(plans as BillingPlan[]);
                setPlansError(null);
            } catch (err) {
                console.error('[billing] Failed to fetch plans:', err);
                setPlansError('Failed to load plans. Please refresh the page.');
            } finally {
                setPlansLoading(false);
            }
        };
        fetchPlans();
    }, []);

    const handleAutoRenewToggle = useCallback(async () => {
        setAutoRenewLoading(true);
        try {
            await toggleAutoRenew();
        } catch (err) {
            console.error('[billing] Auto-renew toggle failed:', err);
        } finally {
            setAutoRenewLoading(false);
        }
    }, [toggleAutoRenew]);

    const activePlans = (() => {
        const map = new Map<string, BillingPlan[]>();
        for (const plan of allPlans) {
            const baseName = plan.name.replace(/\s*Annual$/i, '');
            if (!map.has(baseName)) map.set(baseName, []);
            map.get(baseName)!.push(plan);
        }
        
        const orderedBaseNames = ['Starter', 'Lite', 'Pro', 'Business'];
        const result: BillingPlan[] = [];
        
        for (const base of orderedBaseNames) {
            const plans = map.get(base);
            if (!plans) continue;
            
            const matchedPlan = plans.find(p => p.price === 0 || (p.billing_cycle || 'monthly') === billingCycle) || plans[0];
            result.push(matchedPlan);
        }
        return result;
    })();

    const handleUpgrade = useCallback(async (planId: string) => {
        const plan = allPlans.find(p => p.id === planId);
        if (!plan) return;

        const result = await initiateCheckout(planId);
        if (!result) return;

        setActiveCheckout({
            checkoutId: result.checkoutId,
            planName: plan.name,
            planPrice: plan.price,
        });
        startPolling(result.checkoutId);
    }, [allPlans, initiateCheckout, startPolling]);

    const handleModalClose = useCallback(() => {
        const wasSuccess = phase === 'success';
        resetPayment();
        setActiveCheckout(null);

        if (wasSuccess) {
            refetchBilling();
        }
    }, [phase, resetPayment, refetchBilling]);

    const formatDate = (dateStr: string | null): string => {
        if (!dateStr) return '—';
        return new Date(dateStr).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    };

    return (
        <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full space-y-12"
        >
            {/* ─── Header Section ─── */}
            <div className="relative border-b border-white/5 pb-8 overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-r from-blue-500/10 via-transparent to-transparent opacity-50 blur-3xl pointer-events-none" />
                <div className="relative z-10 flex items-center justify-between">
                    <div>
                        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mb-2 font-orbitron flex items-center gap-3">
                            Billing & Subscription
                            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-[10px] uppercase tracking-widest text-blue-400 font-bold">
                                Pro
                            </span>
                        </h2>
                        <p className="text-base text-neutral-400">Manage your subscription, billing cycle, and payment history.</p>
                    </div>
                </div>
            </div>

            {/* ─── Current Plan Details ─── */}
            <div className="flex flex-col gap-6 border-b border-white/5 pb-12 w-full relative">
                <div>
                    <h3 className="text-xl font-bold text-white mb-1 font-orbitron flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-amber-400" />
                        Current Plan
                    </h3>
                    <p className="text-sm text-neutral-400 leading-relaxed">Your active subscription status and renewal details.</p>
                </div>
                <div className="w-full">
                    <motion.div 
                        whileHover={{ y: -2 }}
                        className="bg-[#111113] rounded-2xl border border-white/5 p-6 shadow-2xl shadow-black/50 relative overflow-hidden group"
                    >
                        {/* Ambient Background Glow */}
                        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-64 h-64 bg-blue-500/5 rounded-full blur-[80px] pointer-events-none group-hover:bg-blue-500/10 transition-colors duration-700" />
                        
                        {billingLoading && (
                            <div className="absolute inset-0 z-10 bg-[#111113] flex flex-col justify-center p-6 gap-4">
                                <div className="h-10 w-48 bg-white/5 rounded-lg animate-pulse" />
                                <div className="h-6 w-32 bg-white/5 rounded-md mt-4 animate-pulse" />
                            </div>
                        )}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 mb-8 relative z-10">
                            <div className="flex items-center gap-4">
                                <div className="relative">
                                    <div className="absolute inset-0 bg-blue-500 blur-xl opacity-20 group-hover:opacity-40 transition-opacity duration-500" />
                                    <div className="relative w-14 h-14 rounded-xl bg-gradient-to-br from-[#1a1b23] to-[#111113] flex items-center justify-center border border-white/10 shadow-xl">
                                        <ShieldCheck className="w-6 h-6 text-blue-400" />
                                    </div>
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-1">Active Plan</p>
                                    <p className="text-2xl font-black text-white flex items-center gap-3 font-orbitron">
                                        {currentPlan?.name || 'Starter'}
                                        {isFreePlan && (
                                            <span className="text-[10px] font-black text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full ring-1 ring-amber-400/20">
                                                FREE FOREVER
                                            </span>
                                        )}
                                    </p>
                                </div>
                            </div>

                            <div className="text-left sm:text-right p-4 rounded-xl bg-white/[0.02] border border-white/5 backdrop-blur-md">
                                <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-1.5">Status</p>
                                <div className="flex items-center sm:justify-end gap-2">
                                    <span className={cn(
                                        'w-2 h-2 rounded-full',
                                        isFreePlan ? 'bg-neutral-500' :
                                            isExpired ? 'bg-red-500' :
                                                subscription?.status === 'active' ? 'bg-emerald-500 animate-pulse' : 'bg-neutral-500'
                                    )} />
                                    <p className={cn(
                                        'text-sm font-bold',
                                        isFreePlan ? 'text-neutral-300' :
                                            isExpired ? 'text-red-400' :
                                                subscription?.status === 'active' ? 'text-emerald-400' : 'text-neutral-400'
                                    )}>
                                        {isFreePlan ? 'Free Tier' :
                                            isExpired ? 'Expired' :
                                                subscription?.status === 'active' ? 'Active & Healthy' : 'No Subscription'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {!isFreePlan && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-white/5 relative z-10">
                                <div className="bg-white/[0.01] rounded-xl p-4 border border-white/5">
                                    <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-2">Time Remaining</p>
                                    {remainingDays !== null ? (
                                        <div className="flex items-center gap-2">
                                            <p className={cn(
                                                'text-2xl font-black tracking-tight',
                                                remainingDays <= 5 ? 'text-red-400' :
                                                    remainingDays <= 10 ? 'text-amber-400' : 'text-white'
                                            )}>
                                                {remainingDays} <span className="text-sm font-medium text-neutral-500">days</span>
                                            </p>
                                            {remainingDays <= 5 && (
                                                <AlertTriangle className="w-5 h-5 text-red-400 animate-pulse ml-2" />
                                            )}
                                        </div>
                                    ) : (
                                        <p className="text-2xl font-black text-neutral-600">—</p>
                                    )}
                                </div>

                                {subscription && (
                                    <div className="flex flex-col justify-center gap-3 bg-white/[0.01] rounded-xl p-4 border border-white/5">
                                        <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest flex items-center gap-1.5">
                                            <Clock className="w-3.5 h-3.5" />
                                            Next billing date: <span className="text-neutral-300 ml-1">{formatDate(subscription.expires_at)}</span>
                                        </p>
                                        <button
                                            onClick={handleAutoRenewToggle}
                                            disabled={autoRenewLoading}
                                            className={cn(
                                                'flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-bold transition-all border',
                                                autoRenew
                                                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
                                                    : 'bg-amber-500/10 border-amber-500/20 text-amber-400 hover:bg-amber-500/20',
                                                autoRenewLoading && 'opacity-50 cursor-not-allowed'
                                            )}
                                        >
                                            <RefreshCw className={cn('w-3.5 h-3.5', autoRenewLoading && 'animate-spin')} />
                                            Auto-renew is {autoRenew ? 'ON' : 'OFF'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {isExpired && !isFreePlan && (
                            <motion.div 
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="mt-6 bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-start gap-3 relative z-10"
                            >
                                <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center shrink-0 mt-0.5">
                                    <AlertTriangle className="w-4 h-4 text-red-400" />
                                </div>
                                <div>
                                    <p className="text-base font-bold text-red-400">Subscription Expired</p>
                                    <p className="text-sm text-red-400/80 mt-1 leading-relaxed">Your access to premium features has been suspended. Please choose a plan below to restore full access to your workspace.</p>
                                </div>
                            </motion.div>
                        )}
                    </motion.div>
                </div>
            </div>

            {/* ─── Plan Comparison ─── */}
            <div className="flex flex-col gap-8 border-b border-white/5 pb-16 w-full">
                <div className="flex flex-col items-center text-center gap-6 mt-4">
                    <div>
                        <h3 className="text-3xl md:text-4xl font-black text-white mb-3 font-orbitron">
                            {isFreePlan ? 'Upgrade your workspace' : 'Simple, transparent pricing'}
                        </h3>
                        <p className="text-base text-neutral-400 max-w-2xl mx-auto">
                            Choose the perfect plan for your needs. Switch anytime. Payment is handled securely via Chargily Pay.
                        </p>
                    </div>

                    <div className="relative inline-flex items-center p-1.5 bg-[#111113] rounded-full border border-white/10 shadow-xl shadow-black/50">
                        <button
                            onClick={() => setBillingCycle('monthly')}
                            className={cn(
                                'relative px-8 py-3 rounded-full text-sm font-bold transition-colors z-10',
                                billingCycle === 'monthly' ? 'text-white' : 'text-neutral-400 hover:text-white'
                            )}
                        >
                            {billingCycle === 'monthly' && (
                                <motion.div
                                    layoutId="billing-switch"
                                    className="absolute inset-0 bg-gradient-to-b from-[#27272a] to-[#1f1f22] rounded-full border border-white/10 shadow-sm"
                                    initial={false}
                                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                                />
                            )}
                            <span className="relative z-10">Monthly</span>
                        </button>
                        <button
                            onClick={() => setBillingCycle('annual')}
                            className={cn(
                                'relative px-8 py-3 rounded-full text-sm font-bold transition-colors z-10 flex items-center gap-2',
                                billingCycle === 'annual' ? 'text-white' : 'text-neutral-400 hover:text-white'
                            )}
                        >
                            {billingCycle === 'annual' && (
                                <motion.div
                                    layoutId="billing-switch"
                                    className="absolute inset-0 bg-gradient-to-b from-[#27272a] to-[#1f1f22] rounded-full border border-white/10 shadow-sm"
                                    initial={false}
                                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                                />
                            )}
                            <span className="relative z-10">Annual</span>
                            <span className="relative z-10 text-[10px] font-black text-emerald-400 bg-emerald-400/10 px-2.5 py-0.5 rounded-full border border-emerald-400/20 shadow-[0_0_10px_rgba(52,211,153,0.1)]">
                                SAVE 17%
                            </span>
                        </button>
                    </div>
                </div>

                <div className="w-full mt-4">
                    {plansError ? (
                        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-8 text-center max-w-md mx-auto">
                            <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-4" />
                            <p className="text-base text-red-400 font-medium">{plansError}</p>
                        </div>
                    ) : plansLoading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                            {[1, 2, 3, 4].map((i) => (
                                <div key={i} className="rounded-[2rem] p-[2px] h-[580px] bg-gradient-to-b from-white/10 to-transparent flex flex-col">
                                    <div className="flex-1 bg-[#111113] rounded-[30px] border border-white/5 p-8 flex flex-col gap-6">
                                        <div className="w-14 h-14 rounded-2xl bg-white/5 animate-pulse" />
                                        <div className="w-3/4 h-10 bg-white/5 rounded-md animate-pulse" />
                                        <div className="w-1/2 h-6 bg-white/5 rounded-md animate-pulse mb-8" />
                                        <div className="space-y-4">
                                            {[1, 2, 3, 4, 5].map((j) => (
                                                <div key={j} className="w-full h-4 bg-white/5 rounded-md animate-pulse" />
                                            ))}
                                        </div>
                                        <div className="w-full h-14 bg-white/5 rounded-xl animate-pulse mt-auto" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 max-w-7xl mx-auto">
                            <AnimatePresence mode="popLayout">
                                {activePlans.map((plan, index) => {
                                    const baseName = plan.name.replace(/\s*Annual$/i, '');
                                    const currentBaseName = currentPlan?.name.replace(/\s*Annual$/i, '') || 'Starter';
                                    const orderedBaseNames = ['Starter', 'Lite', 'Pro', 'Business'];
                                    const currentIndex = orderedBaseNames.indexOf(currentBaseName);
                                    const planIndex = orderedBaseNames.indexOf(baseName);
                                    const isDowngrade = currentIndex !== -1 && planIndex !== -1 && planIndex < currentIndex;

                                    return (
                                    <motion.div
                                        key={baseName}
                                        layout
                                        initial={{ opacity: 0, y: 20 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.95 }}
                                        transition={{ duration: 0.4, delay: index * 0.1 }}
                                        className="h-full"
                                    >
                                        <PlanCard
                                            plan={plan}
                                            isCurrentPlan={currentBaseName === baseName}
                                            isPopular={baseName === 'Pro'}
                                            isDowngrade={isDowngrade}
                                            onUpgrade={handleUpgrade}
                                            loading={checkoutLoading}
                                        />
                                    </motion.div>
                                )})}
                            </AnimatePresence>
                        </div>
                    )}
                </div>
            </div>

            {/* ─── Billing History ─── */}
            <div className="pb-12">
                <div className="mb-6">
                    <h2 className="text-lg font-bold text-white tracking-tight mb-1 font-orbitron">Billing History</h2>
                    <p className="text-sm text-neutral-400">See the transactions you made.</p>
                </div>
                <div className="w-full">
                    <PaymentHistoryTable />
                </div>
            </div>

            {/* ─── Payment Modal (overlays everything) ────────── */}
            {activeCheckout && (
                <PaymentModal
                    phase={phase}
                    paymentMethod={paymentMethod}
                    checkoutId={activeCheckout.checkoutId}
                    planName={activeCheckout.planName}
                    planPrice={activeCheckout.planPrice}
                    onClose={handleModalClose}
                />
            )}
        </motion.div>
    );
};

export default BillingTab;
