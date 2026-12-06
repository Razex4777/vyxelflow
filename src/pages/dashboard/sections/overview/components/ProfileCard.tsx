import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles,
  ArrowRight,
  Shield,
  Zap,
  TrendingUp,
} from 'lucide-react';
import { Card } from '../../../../../global/components/ui';
import { useBillingState } from '../../../../../services/billing';
import { Speedometer, PlanBadge, resolveTheme } from '../../../layout/PlanGauge';
import type { ProfileWithPlan } from '../../../../../supabase/types';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface ProfileCardProps {
  profile: ProfileWithPlan | null;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export const ProfileCard = ({ profile }: ProfileCardProps) => {
  const { currentPlan, remainingDays, isFreePlan, isExpired } = useBillingState();

  const rawPlanName = currentPlan?.name || profile?.plan?.name || 'Starter';
  const displayPlan = rawPlanName.replace(/\s*Annual$/i, '');
  const isPro = displayPlan !== 'Starter' && displayPlan !== 'Free';
  const isAnnual = rawPlanName.toLowerCase().includes('annual');
  const theme = resolveTheme(rawPlanName);

  const price = currentPlan?.price ?? profile?.plan?.price ?? 0;
  const billingCycle = isAnnual ? '/year' : '/month';

  /* Speedometer ratio: remaining / total days */
  const totalDays = isAnnual ? 365 : 30;
  const speedoRatio = remainingDays !== null
    ? Math.max(0, Math.min(1, remainingDays / totalDays))
    : 1;
  const speedoDays = remainingDays ?? 0;

  /* Features from plan */
  const maxProtocols = profile?.plan?.max_active_protocols;
  const maxTools = profile?.plan?.max_active_tools;

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
    >
      <Card className="relative overflow-hidden border-0 h-full flex flex-col justify-between p-0 bg-gradient-to-b from-[#1a1b23] via-[#1e2a1a] to-[#243318] shadow-[0_4px_40px_-8px_rgba(197,240,74,0.12)]">
        {/* Background starfield */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <motion.div
            animate={{ opacity: [0.2, 0.8, 0.2] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute top-[10%] left-[15%] w-1 h-1 bg-white rounded-full shadow-[0_0_6px_#fff]"
          />
          <motion.div
            animate={{ opacity: [0.15, 0.5, 0.15] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut', delay: 1.2 }}
            className="absolute top-[25%] right-[10%] w-1.5 h-1.5 bg-[#c5f04a] rounded-full shadow-[0_0_10px_#c5f04a]"
          />
          <motion.div
            animate={{ opacity: [0.1, 0.4, 0.1] }}
            transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 2.5 }}
            className="absolute bottom-[30%] left-[8%] w-0.5 h-0.5 bg-white rounded-full"
          />
          <motion.div
            animate={{ opacity: [0.3, 0.6, 0.3] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
            className="absolute top-[50%] right-[25%] w-0.5 h-0.5 bg-white rounded-full shadow-[0_0_4px_#fff]"
          />
          <motion.div
            animate={{ opacity: [0.2, 0.7, 0.2] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 1.8 }}
            className="absolute top-[70%] left-[40%] w-0.5 h-0.5 bg-[#c5f04a] rounded-full shadow-[0_0_6px_#c5f04a]"
          />
          {/* Ambient blobs */}
          <div className="absolute -top-[20%] -right-[10%] w-48 h-48 bg-[#c5f04a] rounded-full opacity-[0.04] blur-[70px]" />
          <div className="absolute -bottom-[15%] -left-[10%] w-40 h-40 bg-emerald-500 rounded-full opacity-[0.04] blur-[60px]" />
        </div>

        {/* ═══ Top section: Icon + Real PlanBadge ═══ */}
        <div className="relative z-10 p-5 pb-3">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div
                className="w-10 h-10 rounded-xl border flex items-center justify-center"
                style={{
                  backgroundColor: theme.arcColor + '14',
                  borderColor: theme.arcColor + '40',
                  boxShadow: theme.glowShadow,
                }}
              >
                <Shield className="w-5 h-5" style={{ color: theme.arcColor }} />
              </div>
              <div>
                <span className="text-white font-bold text-sm block leading-tight">Vyxel</span>
                <span className="text-neutral-500 text-[10px] font-medium">AI System</span>
              </div>
            </div>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.4, type: 'spring', stiffness: 400 }}
            >
              <PlanBadge
                theme={theme}
                displayName={displayPlan}
                isFree={isFreePlan}
              />
            </motion.div>
          </div>

          {/* Plan Name & Description */}
          <h3 className="text-xl font-bold text-white leading-tight mb-1.5">
            {isPro ? 'AI Managed Protocols' : 'Get Started'}
          </h3>
          <p className="text-[13px] text-neutral-400 leading-relaxed mb-4">
            {isPro
              ? 'Professional AI messaging with expert-managed protocols and analytics.'
              : 'Upgrade to unlock AI-managed protocols and advanced analytics features.'}
          </p>

          {/* ═══ Plan details block ═══ */}
          <div className="space-y-3 mb-1">
            {/* Price row */}
            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold text-white tracking-tight">
                  {price > 0 ? price.toLocaleString() : '0'}
                </span>
                <span className="text-neutral-500 text-xs font-semibold">
                  DZD{billingCycle}
                </span>
              </div>
              {isAnnual && (
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                  Annual
                </span>
              )}
            </div>

            {/* Half-circle speedometer — days remaining */}
            {!isFreePlan && remainingDays !== null && (
              <div className="flex flex-col items-center pt-1">
                <Speedometer
                  ratio={speedoRatio}
                  days={speedoDays}
                  theme={theme}
                  isFree={false}
                />
              </div>
            )}

            {/* Expired state */}
            {isExpired && (
              <div className="text-center py-2">
                <span className="text-xs font-semibold text-red-400">Plan expired</span>
              </div>
            )}

            {/* Plan limits */}
            {(maxProtocols != null || maxTools != null || profile?.plan?.agent_skills_limits?.max_custom_skills != null) && (
              <div className="flex gap-2 flex-wrap">
                {maxProtocols != null && (
                  <div className="flex-1 px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.05] min-w-[70px]">
                    <span className="text-white text-sm font-bold block">{maxProtocols === -1 ? '∞' : maxProtocols}</span>
                    <span className="text-neutral-500 text-[10px] font-medium">Protocols</span>
                  </div>
                )}
                {maxTools != null && (
                  <div className="flex-1 px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.05] min-w-[70px]">
                    <span className="text-white text-sm font-bold block">{maxTools === -1 ? '∞' : maxTools}</span>
                    <span className="text-neutral-500 text-[10px] font-medium">Tools</span>
                  </div>
                )}
                {profile?.plan?.agent_skills_limits?.max_custom_skills != null && (
                  <div className="flex-1 px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.05] min-w-[70px]">
                    <span className="text-white text-sm font-bold block">{profile.plan.agent_skills_limits.max_custom_skills === -1 ? '∞' : profile.plan.agent_skills_limits.max_custom_skills}</span>
                    <span className="text-neutral-500 text-[10px] font-medium">Skills</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ═══ Buttons ═══ */}
        <div className="relative z-10 p-5 pt-2 flex flex-col gap-2.5 mt-auto">
          {isFreePlan ? (
            <>
              <Link
                to="/dashboard/settings/billing"
                className="w-full py-3.5 px-4 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 bg-[#c5f04a] text-[#0a0b0d] hover:bg-[#d4ff5a] hover:shadow-[0_0_28px_rgba(197,240,74,0.3)] active:scale-[0.97]"
              >
                <Zap className="w-4 h-4" />
                Upgrade Now
              </Link>
              <Link
                to="/dashboard/protocols"
                className="w-full py-3 px-4 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 border border-white/[0.08] text-white hover:bg-white/[0.04] hover:border-white/[0.14] active:scale-[0.97]"
              >
                <Sparkles className="w-4 h-4" />
                Explore Protocols
                <ArrowRight className="w-3.5 h-3.5 ml-auto" />
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/dashboard/protocols"
                className="w-full py-3.5 px-4 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 bg-[#c5f04a] text-[#0a0b0d] hover:bg-[#d4ff5a] hover:shadow-[0_0_28px_rgba(197,240,74,0.3)] active:scale-[0.97]"
              >
                <Sparkles className="w-4 h-4" />
                Activate Program
              </Link>
              <Link
                to="/dashboard/settings/billing"
                className="w-full py-3 px-4 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 border border-white/[0.08] text-white hover:bg-white/[0.04] hover:border-white/[0.14] active:scale-[0.97]"
              >
                <TrendingUp className="w-4 h-4" />
                Manage Subscription
                <ArrowRight className="w-3.5 h-3.5 ml-auto" />
              </Link>
            </>
          )}
        </div>
      </Card>
    </motion.div>
  );
};
