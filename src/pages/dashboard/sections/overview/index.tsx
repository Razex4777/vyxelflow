import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { supabase } from '../../../../supabase';
import type { ProfileWithPlan } from '../../../../supabase/types';
import type { Period } from './components/useAiMessagesChart';
import { WelcomeBanner } from './components/WelcomeBanner';
import { StatsGrid } from './components/StatsGrid';
import { AutomationPulse } from './components/AutomationPulse';
import { RevenueChart } from './components/RevenueChart';
import { TokenUsageChart } from './components/TokenUsageChart';
import { RecentOrders } from './components/RecentOrders';
import { ProfileCard } from './components/ProfileCard';
import { MonthlyGoal } from './components/MonthlyGoal';
import { TeamMembers } from './components/TeamMembers';
import { RecentNotifications } from './components/RecentNotifications';

/* ─── Period pills ──────────────────────────────────────── */

const PERIODS: Period[] = ['24H', '7D', '1M', '1Y'];

const getInitialProfile = (): ProfileWithPlan | null => {
  if (typeof window === 'undefined') return null;
  try {
    const cached = localStorage.getItem('cache:vyxel_profile');
    if (cached) {
      return JSON.parse(cached);
    }
  } catch {
    // Ignore cache error
  }
  return null;
};

const Overview = () => {
  const [profile, setProfile] = useState<ProfileWithPlan | null>(getInitialProfile);
  const [loading, setLoading] = useState<boolean>(() => getInitialProfile() === null);
  const [period, setPeriod] = useState<Period>('24H');

  useEffect(() => {
    let cancelled = false;

    const fetchProfile = async () => {

      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('profiles')
          .select(`
            *,
            plan:plans(name, price, billing_cycle, max_active_protocols, max_active_tools, max_integrations, benefits, monthly_token_limit)
          `)
          .eq('id', user.id)
          .single();

        if (cancelled) return;

        if (!error && data) {
          try {
            localStorage.setItem('cache:vyxel_profile', JSON.stringify(data));
          } catch { }
          setProfile(data);
        }
      } catch (err) {
        console.error('Error fetching profile:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchProfile();
    return () => { cancelled = true; };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-5 pb-4 sm:pb-10 overflow-x-hidden"
    >
      {/* Welcome Banner */}
      <WelcomeBanner profile={profile} loading={loading} />

      {/* Global Period Selector */}
      <div className="flex items-center gap-1 bg-white/[0.04] rounded-lg p-0.5 border border-white/[0.04] w-fit">
        {PERIODS.map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            aria-pressed={period === p}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 ${period === p
                ? 'bg-[#c5f04a] text-[#0a0b0d]'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
              }`}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 min-w-0">
        {/* Left Column */}
        <div className="xl:col-span-2 space-y-5 min-w-0">
          <StatsGrid period={period} />
          <AutomationPulse />
          <RevenueChart period={period} />
          <TokenUsageChart period={period} />
          <RecentOrders />
          <TeamMembers />
        </div>

        {/* Right Sidebar */}
        <div className="space-y-5 min-w-0">
          <ProfileCard profile={profile} />
          <MonthlyGoal />
          <RecentNotifications />
        </div>
      </div>
    </motion.div>
  );
};

export default Overview;
