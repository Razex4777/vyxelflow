import { useEffect, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Check, Sparkles, Zap, Shield, Building2, Flame } from 'lucide-react';
import { plansService } from '../../../supabase/plans';
import type { Plan, BillingCycle } from '../../../supabase/types';
import NewsletterBlock from './NewsletterBlock';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// ─── Fallback Plans (mirrors real DB schema — prices in cents) ───────────────

const FALLBACK_PLANS: Plan[] = [
  {
    id: 'starter', name: 'Starter', price: 0, billing_cycle: 'monthly',
    benefits: ['1 Integration', '2 Active Protocols', '15 Active Tools', '2 Platform Skills', '1.2M tokens/month (~400 msgs)', 'Community support'],
    max_active_protocols: 2, max_active_tools: 15, max_integrations: 1, monthly_token_limit: 2400000,
    is_active: true, created_at: ''
  },
  {
    id: 'lite-m', name: 'Lite', price: 1900, billing_cycle: 'monthly',
    benefits: ['2 Integrations', '4 Active Protocols', '30 Active Tools', '5 Platform Skills', '1 Custom Skill (Up to 1.5MB)', '7M tokens/month (~2,300 msgs)', 'Email support'],
    max_active_protocols: 4, max_active_tools: 30, max_integrations: 2, monthly_token_limit: 14000000,
    is_active: true, created_at: ''
  },
  {
    id: 'pro-m', name: 'Pro', price: 3900, billing_cycle: 'monthly',
    benefits: ['3 Integrations', '8 Active Protocols', '50 Active Tools', '15 Platform Skills', '5 Custom Skills (Up to 5MB)', '15M tokens/month (~5,000 msgs)', 'All 5 protocols', 'Tool integrations', 'Priority support'],
    max_active_protocols: 8, max_active_tools: 50, max_integrations: 3, monthly_token_limit: 30000000,
    is_active: true, created_at: ''
  },
  {
    id: 'biz-m', name: 'Business', price: 8900, billing_cycle: 'monthly',
    benefits: ['Unlimited Integrations', 'Unlimited Protocols', '100 Active Tools', 'Unlimited Platform & Custom Skills', 'No Skill File Size Limit', '60M tokens/month (~20,000 msgs)', 'Everything in Pro', 'Advanced insights & analytics', 'Custom AI personality', 'Webhook integrations', 'Dedicated account manager', '24/7 Priority support'],
    max_active_protocols: null, max_active_tools: 100, max_integrations: null, monthly_token_limit: 120000000,
    is_active: true, created_at: ''
  },
  {
    id: 'lite-a', name: 'Lite Annual', price: 19000, billing_cycle: 'annual',
    benefits: ['2 Integrations', '4 Active Protocols', '30 Active Tools', '5 Platform Skills', '1 Custom Skill (Up to 1.5MB)', '7M tokens/month (~2,300 msgs)', 'Email support'],
    max_active_protocols: 4, max_active_tools: 30, max_integrations: 2, monthly_token_limit: 14000000,
    is_active: true, created_at: ''
  },
  {
    id: 'pro-a', name: 'Pro Annual', price: 39000, billing_cycle: 'annual',
    benefits: ['3 Integrations', '8 Active Protocols', '50 Active Tools', '15 Platform Skills', '5 Custom Skills (Up to 5MB)', '15M tokens/month (~5,000 msgs)', 'All 5 protocols', 'Tool integrations', 'Priority support'],
    max_active_protocols: 8, max_active_tools: 50, max_integrations: 3, monthly_token_limit: 30000000,
    is_active: true, created_at: ''
  },
  {
    id: 'biz-a', name: 'Business Annual', price: 89000, billing_cycle: 'annual',
    benefits: ['Unlimited Integrations', 'Unlimited Protocols', '100 Active Tools', 'Unlimited Platform & Custom Skills', 'No Skill File Size Limit', '60M tokens/month (~20,000 msgs)', 'Everything in Pro', 'Advanced insights & analytics', 'Custom AI personality', 'Webhook integrations', 'Dedicated account manager', '24/7 Priority support'],
    max_active_protocols: null, max_active_tools: 100, max_integrations: null, monthly_token_limit: 120000000,
    is_active: true, created_at: ''
  },
];

// ─── Animated Counter ────────────────────────────────────────────────────────

function AnimatedPrice({ amount, cycle }: { amount: number; cycle: BillingCycle }) {
  const displayPrice = cycle === 'annual' ? Math.round(amount / 12) : amount;
  const formatted = displayPrice.toString();

  return (
    <span className="inline-flex items-baseline tabular-nums">
      <span className="text-zinc-400 text-2xl md:text-3xl mr-1 font-medium">$</span>
      <AnimatePresence mode="popLayout">
        {formatted.split('').map((char, i) => (
          <motion.span
            key={`${char}-${i}-${cycle}`}
            initial={{ y: 24, opacity: 0, filter: 'blur(4px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: -24, opacity: 0, filter: 'blur(4px)' }}
            transition={{
              y: { type: 'spring', stiffness: 300, damping: 25, delay: i * 0.04 },
              opacity: { type: 'tween', duration: 0.25, ease: 'easeOut', delay: i * 0.04 },
              filter: { type: 'tween', duration: 0.3, ease: 'easeOut', delay: i * 0.04 },
            }}
            className="inline-block text-5xl md:text-6xl lg:text-[4.5rem] leading-none font-extrabold text-white"
          >
            {char}
          </motion.span>
        ))}
      </AnimatePresence>
      <motion.span
        key={cycle}
        initial={{ opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        className="text-zinc-500 text-base md:text-lg ml-1.5 font-medium self-end mb-1"
      >
        / mo
      </motion.span>
    </span>
  );
}

// ─── Billing Toggle ─────────────────────────────────────────────────────────

function BillingToggle({ cycle, onChange }: { cycle: BillingCycle; onChange: (c: BillingCycle) => void }) {
  return (
    <div className="pricing-header-elem relative inline-flex items-center gap-1 p-1 rounded-full bg-white/[0.04] border border-white/[0.08] backdrop-blur-sm">
      {(['monthly', 'annual'] as const).map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={`relative z-10 px-5 py-2.5 rounded-full text-sm font-semibold transition-colors duration-300 cursor-pointer ${
            cycle === opt ? 'text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          {opt === 'monthly' ? 'Monthly' : 'Annual'}
          {opt === 'annual' && (
            <span className={`ml-1.5 text-[11px] font-bold ${cycle === 'annual' ? 'text-emerald-800' : 'text-emerald-400'}`}>
              -17%
            </span>
          )}
          {cycle === opt && (
            <motion.div
              layoutId="billing-pill"
              className="absolute inset-0 bg-[#C4F500] rounded-full -z-10"
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            />
          )}
        </button>
      ))}
    </div>
  );
}

// ─── Card Accent Config ─────────────────────────────────────────────────────

const PLAN_META: Record<string, {
  icon: React.ReactNode;
  accent: string;
  popular?: boolean;
}> = {
  'Starter':  { icon: <Shield className="w-5 h-5" />,    accent: '#64748b' },
  'Lite':     { icon: <Zap className="w-5 h-5" />,       accent: '#8b5cf6' },
  'Pro':      { icon: <Flame className="w-5 h-5" />,     accent: '#C4F500', popular: true },
  'Business': { icon: <Building2 className="w-5 h-5" />, accent: '#06b6d4' },
};

function getBaseName(name: string): string {
  return name.replace(' Annual', '');
}

// ─── Pricing Card ───────────────────────────────────────────────────────────

interface PricingCardProps {
  plan: Plan;
  cycle: BillingCycle;
}

function PricingCard({ plan, cycle }: PricingCardProps) {
  const baseName = getBaseName(plan.name);
  const meta = PLAN_META[baseName] ?? PLAN_META['Starter'];
  const isPopular = !!meta.popular;
  const priceInDollars = Math.round(plan.price / 100);

  return (
    <motion.div
      layout
      className={`pricing-card relative group rounded-3xl border transition-all duration-500 ease-out overflow-hidden ${
        isPopular
          ? 'border-[#C4F500]/30 bg-gradient-to-b from-[#C4F500]/[0.06] via-[#10141d] to-[#0a0e14] hover:border-[#C4F500]/50 shadow-[0_0_60px_-15px_rgba(196,245,0,0.12)]'
          : 'border-white/[0.08] bg-gradient-to-b from-[#10141d] via-[#0d1219] to-[#0a0e14] hover:border-white/[0.15]'
      }`}
    >
      {isPopular && (
        <div className="absolute -top-px inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#C4F500] to-transparent" />
      )}

      <div className="p-7 md:p-8 lg:p-9 flex flex-col h-full">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div
              className="p-2.5 rounded-xl border border-white/[0.06]"
              style={{ backgroundColor: `${meta.accent}15`, color: meta.accent }}
            >
              {meta.icon}
            </div>
            <h3 className="text-lg md:text-xl font-bold text-white">{baseName}</h3>
          </div>
          {isPopular && (
            <span className="flex items-center gap-1.5 text-[11px] font-bold bg-[#C4F500] text-black px-3 py-1 rounded-full uppercase tracking-wider shadow-[0_0_20px_rgba(196,245,0,0.35)]">
              <Sparkles className="w-3 h-3" /> Popular
            </span>
          )}
        </div>

        <div className="mb-2">
          <AnimatedPrice amount={priceInDollars} cycle={cycle} />
        </div>

        <div className="h-5 mb-6 relative">
          <AnimatePresence mode="wait">
            <motion.p
              key={cycle}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="text-zinc-500 text-sm absolute inset-0"
            >
              {cycle === 'annual'
                ? `$${priceInDollars * 12}/year — billed annually`
                : plan.price === 0
                  ? 'Free forever, no credit card'
                  : 'Billed monthly, cancel anytime'}
            </motion.p>
          </AnimatePresence>
        </div>

        <a
          href="/waitlist"
          className={`group/btn relative flex items-center justify-center gap-2 w-full py-3.5 text-[14px] rounded-full font-extrabold tracking-wide transition-all duration-300 overflow-hidden cursor-pointer ${
            isPopular
              ? 'bg-gradient-to-b from-[#E2FF66] to-[#C4F500] text-black shadow-[0_8px_25px_-5px_rgba(196,245,0,0.5),inset_0_2px_4px_rgba(255,255,255,0.5)] ring-1 ring-[#C4F500]/50 hover:shadow-[0_15px_35px_-5px_rgba(196,245,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.6)] hover:-translate-y-1 active:scale-[0.98] active:translate-y-0'
              : 'bg-gradient-to-b from-white/10 to-white/[0.04] text-white shadow-[0_4px_15px_-3px_rgba(0,0,0,0.4),inset_0_1px_2px_rgba(255,255,255,0.08)] ring-1 ring-white/[0.08] hover:shadow-[0_8px_25px_-5px_rgba(0,0,0,0.5),inset_0_2px_3px_rgba(255,255,255,0.12)] hover:-translate-y-1 hover:ring-white/[0.15] active:scale-[0.98] active:translate-y-0'
          }`}
        >
          <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent translate-x-[-200%] group-hover/btn:translate-x-[200%] transition-transform duration-700 ease-in-out" />
          <span className="relative z-10">
            Join Waitlist
          </span>
        </a>

        <div className="w-full h-px bg-gradient-to-r from-transparent via-white/[0.08] to-transparent my-6" />

        <ul className="flex flex-col gap-3 flex-grow">
          {plan.benefits.map((benefit, i) => (
            <li key={i} className="flex items-start gap-3 text-[13px] md:text-[14px] text-zinc-300">
              <div
                className="mt-0.5 rounded-full p-1 shrink-0"
                style={{ backgroundColor: `${meta.accent}20`, color: meta.accent }}
              >
                <Check className="w-3.5 h-3.5" strokeWidth={3} />
              </div>
              <span>{benefit}</span>
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}

// ─── Main Pricing Section ───────────────────────────────────────────────────
// No wrapping container — cards and newsletter float directly on the page
// over the vertical beam lines from the background.

export default function PricingSection() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [allPlans, setAllPlans] = useState<Plan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');

  useEffect(() => {
    const load = async () => {
      try {
        const fetched = await plansService.getPlans();
        setAllPlans(fetched?.length ? fetched : FALLBACK_PLANS);
      } catch {
        setAllPlans(FALLBACK_PLANS);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, []);

  const displayPlans = useCallback(() => {
    if (billingCycle === 'monthly') {
      return allPlans
        .filter(p => p.billing_cycle === 'monthly')
        .sort((a, b) => a.price - b.price)
        .slice(0, 4);
    }
    const starter = allPlans.find(p => p.name === 'Starter');
    const annuals = allPlans
      .filter(p => p.billing_cycle === 'annual')
      .sort((a, b) => a.price - b.price)
      .slice(0, 3);
    return starter ? [starter, ...annuals] : annuals;
  }, [allPlans, billingCycle]);

  useGSAP(() => {
    if (isLoading) return;

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: wrapperRef.current,
        start: 'top 75%',
      }
    });

    tl.fromTo('.pricing-header-elem',
      { y: 50, opacity: 0, scale: 0.9 },
      { y: 0, opacity: 1, scale: 1, duration: 0.8, stagger: 0.1, ease: 'back.out(1.5)' }
    )
    .fromTo('.pricing-card',
      { y: 80, opacity: 0, rotationX: 10 },
      { y: 0, opacity: 1, rotationX: 0, duration: 1, stagger: 0.1, ease: 'expo.out' },
      '-=0.4'
    )
    .fromTo('.newsletter-block',
      { y: 50, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out' },
      '-=0.3'
    );
  }, { scope: wrapperRef, dependencies: [isLoading] });

  if (isLoading) {
    return (
      <div className="py-24 flex items-center justify-center min-h-[600px]">
        <div className="w-8 h-8 border-4 border-[#C4F500] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const activePlans = displayPlans();

  return (
    <div ref={wrapperRef} id="pricing" className="pt-24 md:pt-32 max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">

      {/* ── Header — no section, no container, just content on the beams ── */}
      <div className="text-center max-w-3xl mx-auto mb-12 md:mb-16 flex flex-col items-center">
        <div className="pricing-header-elem inline-flex items-center gap-2 text-[14px] font-semibold text-[#C4F500] mb-4 bg-[#C4F500]/10 px-4 py-2 rounded-full border border-[#C4F500]/20">
          <Zap className="w-4 h-4 fill-[#C4F500]" />
          <span>Clear, transparent pricing</span>
        </div>

        <h2 className="pricing-header-elem text-4xl sm:text-5xl md:text-[56px] font-bold tracking-tight text-white mb-5 leading-[1.1]">
          Scale your AI agent{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C4F500] via-[#d4ff4a] to-[#9ABF00]">without limits.</span>
        </h2>

        <p className="pricing-header-elem text-lg text-zinc-400 max-w-2xl mx-auto mb-8">
          Get started for free. Upgrade as your business grows. No hidden fees or surprise overages.
        </p>

        <BillingToggle cycle={billingCycle} onChange={setBillingCycle} />
      </div>

      {/* ── Cards Grid — directly on the page, beams visible behind ── */}
      <motion.div
        layout
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 md:gap-6 lg:gap-5 xl:gap-6"
      >
        {activePlans.map((plan) => (
          <PricingCard key={getBaseName(plan.name)} plan={plan} cycle={billingCycle} />
        ))}
      </motion.div>

      {/* ── Newsletter — sits right on the vertical beam lines ── */}
      <div className="mt-20 md:mt-28 pb-16 md:pb-24">
        <NewsletterBlock />
      </div>

    </div>
  );
}
