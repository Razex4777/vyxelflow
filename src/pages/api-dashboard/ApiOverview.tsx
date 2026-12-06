/**
 * API Overview — Dashboard with time-range filtering
 * ====================================================
 * Global 24h / 7d / 30d selector that drives ALL widgets.
 * Includes: Request Volume chart, Latency chart, Request Status pie,
 * Models Used breakdown, and Recent Activity feed.
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Key, Activity, Zap, AlertTriangle, ArrowRight,
  ExternalLink, Copy, CheckCircle2, BarChart3, Clock, TrendingUp,
  Database, Code, Brain, Sparkles, Cpu
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar, CartesianGrid
} from 'recharts';
import { cn } from '../../utils/cn';
import { useApiKeys, useUsageAnalytics, useBanStatus } from './hooks';
import { ProfileCard } from '../dashboard/sections/overview/components/ProfileCard';
import { supabase } from '../../supabase';
import type { ProfileWithPlan } from '../../supabase/types';

const API_BASE = 'https://gateway.vyxelflow.com';

/* ─── Animations ─────────────────────────── */
const fadeUp = {
  initial: { opacity: 0, y: 15 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, y: -15, transition: { duration: 0.3 } }
};

const stagger = {
  animate: { transition: { staggerChildren: 0.08 } },
};

/* ─── Time Range Config ─────────────────── */
type TimeRange = '24h' | '7d' | '30d';

const TIME_RANGES: { key: TimeRange; label: string; days: number }[] = [
  { key: '24h', label: '24h', days: 1 },
  { key: '7d', label: '7d', days: 7 },
  { key: '30d', label: '30d', days: 30 },
];

/* ─── Model Icon/Color mapping ──────────── */
const MODEL_STYLES: Record<string, { icon: typeof Brain; color: string; bg: string }> = {
  'gemini-3.1-pro':         { icon: Brain,     color: 'text-purple-400',  bg: 'bg-purple-500/10' },
  'gemini-3-flash-thinking': { icon: Sparkles,  color: 'text-cyan-400',    bg: 'bg-cyan-500/10' },
};

const MODEL_CHART_COLORS = ['#c5f04a', '#a78bfa', '#60a5fa', '#34d399', '#f59e0b', '#ef4444', '#8b5cf6'];

const getInitialProfile = (): ProfileWithPlan | null => {
  if (typeof window === 'undefined') return null;
  try {
    const cached = localStorage.getItem('cache:vyxel_profile');
    if (cached) return JSON.parse(cached);
  } catch { /* skip */ }
  return null;
};

export default function ApiOverview() {
  const [profile, setProfile] = useState<ProfileWithPlan | null>(getInitialProfile);
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const activeDays = TIME_RANGES.find(t => t.key === timeRange)!.days;

  const { keys } = useApiKeys();
  const { stats, daily, recentLogs, modelBreakdown, loading: usageLoading } = useUsageAnalytics(activeDays);
  const { bans } = useBanStatus();
  const [copied, setCopied] = useState(false);

  const activeKeys = keys;
  const activeBans = bans.filter(b => b.is_active);

  useEffect(() => {
    let cancelled = false;
    const fetchProfile = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data, error } = await supabase
          .from('profiles')
          .select(`*, plan:plans(name, price, billing_cycle, max_active_protocols, max_active_tools, max_integrations, benefits, monthly_token_limit)`)
          .eq('id', user.id)
          .single();
        if (cancelled) return;
        if (!error && data) {
          try { localStorage.setItem('cache:vyxel_profile', JSON.stringify(data)); } catch { }
          setProfile(data);
        }
      } catch (err) { console.error('Error fetching profile:', err); }
    };
    fetchProfile();
    return () => { cancelled = true; };
  }, []);

  const handleCopyEndpoint = () => {
    navigator.clipboard.writeText(API_BASE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  /* ─── Chart Data ─────────────────────── */
  const chartData = daily.length > 0 ? daily.map(d => ({
    date: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    requests: d.total_requests,
    tokens: d.total_input_tokens + d.total_output_tokens,
    errors: d.total_errors,
    latency: d.avg_latency_ms
  })) : null;

  const pieData = stats.totalRequests > 0
    ? [
        { name: 'Successful', value: stats.successRate },
        { name: 'Errors', value: stats.errorRate },
      ]
    : [
        { name: 'Successful', value: 100 },
        { name: 'Errors', value: 0 },
      ];

  /* ─── Stat Cards ─────────────────────── */
  const rangeLabel = TIME_RANGES.find(t => t.key === timeRange)!.label;
  const statCards = [
    {
      label: 'Active API Keys',
      value: activeKeys.length,
      icon: Key,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/20',
      glow: 'shadow-[0_0_30px_rgba(52,211,153,0.1)]',
    },
    {
      label: `Total Requests (${rangeLabel})`,
      value: stats.totalRequests.toLocaleString() || '0',
      icon: Activity,
      color: 'text-[#c5f04a]',
      bg: 'bg-[#c5f04a]/10',
      border: 'border-[#c5f04a]/20',
      glow: 'shadow-[0_0_30px_rgba(197,240,74,0.1)]',
    },
    {
      label: 'Average Latency',
      value: `${stats.avgLatency || 0}ms`,
      icon: Clock,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
      border: 'border-blue-500/20',
      glow: 'shadow-[0_0_30px_rgba(96,165,250,0.1)]',
    },
    {
      label: 'Success Rate',
      value: `${stats.successRate || 100}%`,
      icon: TrendingUp,
      color: (stats.successRate ?? 100) >= 95 ? 'text-purple-400' : 'text-red-400',
      bg: (stats.successRate ?? 100) >= 95 ? 'bg-purple-500/10' : 'bg-red-500/10',
      border: (stats.successRate ?? 100) >= 95 ? 'border-purple-500/20' : 'border-red-500/20',
      glow: (stats.successRate ?? 100) >= 95 ? 'shadow-[0_0_30px_rgba(167,139,250,0.1)]' : 'shadow-[0_0_30px_rgba(248,113,113,0.1)]',
    },
  ];

  return (
    <div className="space-y-6 pb-12 w-full max-w-[1400px] mx-auto overflow-x-hidden">
      {/* Header + Time Range Selector */}
      <motion.div initial="initial" animate="animate" variants={fadeUp} className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight flex items-center gap-3">
            API Platform
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#c5f04a]/10 border border-[#c5f04a]/20 text-[#c5f04a] text-xs font-semibold tracking-wide uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-[#c5f04a] animate-pulse" />
              Operational
            </span>
          </h1>
          <p className="text-zinc-400 mt-2 max-w-xl leading-relaxed">
            Monitor infrastructure health, manage authentication keys, and track real-time LLM usage.
          </p>
        </div>

        {/* ─── Global Time Range Toggle ──────── */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.06] backdrop-blur-sm">
          {TIME_RANGES.map(range => (
            <button
              key={range.key}
              onClick={() => setTimeRange(range.key)}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-300",
                timeRange === range.key
                  ? "bg-[#c5f04a] text-[#0a0b0d] shadow-[0_0_20px_rgba(197,240,74,0.2)]"
                  : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
              )}
            >
              {range.label}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Active Ban Warning */}
      <AnimatePresence>
        {activeBans.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 flex items-start gap-3 backdrop-blur-md">
              <AlertTriangle className="w-5 h-5 text-red-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-red-400">Account Restricted</p>
                <p className="text-xs text-red-400/80 mt-1">Your account has active restrictions. Some API capabilities are disabled.</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div initial="initial" animate="animate" variants={stagger} className="grid grid-cols-1 xl:grid-cols-3 gap-6 min-w-0">
        {/* LEFT COLUMN */}
        <div className="xl:col-span-2 space-y-6 min-w-0">

          {/* Top Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {statCards.map((card, i) => (
              <motion.div key={card.label} variants={fadeUp} custom={i}>
                <div className={cn(
                  "relative overflow-hidden p-5 rounded-2xl border bg-[#0f1115] transition-all duration-300 group h-full",
                  card.border, card.glow
                )}>
                  <div className={cn("absolute -top-10 -right-10 w-32 h-32 rounded-full blur-[50px] opacity-20 transition-opacity duration-500 group-hover:opacity-40", card.bg.replace('/10', ''))} />
                  <div className="relative flex items-center justify-between mb-4">
                    <div className={cn("p-2.5 rounded-xl border border-white/5", card.bg)}>
                      <card.icon className={cn("w-5 h-5", card.color)} />
                    </div>
                  </div>
                  <p className="text-3xl font-bold text-white tracking-tight">{card.value}</p>
                  <p className="text-sm text-zinc-400 mt-1 font-medium">{card.label}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Endpoint Banner & Quick Links */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <motion.div variants={fadeUp} className="lg:col-span-2 relative overflow-hidden rounded-3xl border border-white/10 bg-[#0f1115] p-8">
              <div className="absolute top-0 right-0 w-96 h-96 bg-[#c5f04a]/[0.05] rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2" />
              <div className="absolute bottom-0 left-0 w-96 h-96 bg-purple-500/[0.03] rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2" />
              <div className="relative">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-300 text-xs font-medium mb-6">
                  <Code className="w-3.5 h-3.5" />
                  Production Endpoint
                </div>
                <h2 className="text-2xl font-bold text-white mb-2 tracking-tight">Connect your Application</h2>
                <p className="text-zinc-400 text-sm mb-8 max-w-md">Our high-performance edge proxy ensures low latency connections to LLM providers.</p>
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="flex-1 w-full flex items-center gap-3 bg-black/40 border border-white/10 rounded-2xl p-2 px-4 backdrop-blur-xl">
                    <span className="text-[#c5f04a] font-mono text-sm">POST</span>
                    <code className="flex-1 text-sm font-mono text-zinc-200 overflow-hidden text-ellipsis whitespace-nowrap">{API_BASE}</code>
                    <button onClick={handleCopyEndpoint} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-all border border-transparent hover:border-white/10">
                      {copied ? <CheckCircle2 className="w-4 h-4 text-[#c5f04a]" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                  <Link to="/gateway/playground" className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#c5f04a] text-[#0a0b0d] hover:bg-[#d4ff5a] transition-all duration-300 shadow-[0_0_30px_rgba(197,240,74,0.2)] hover:shadow-[0_0_40px_rgba(197,240,74,0.3)] font-semibold whitespace-nowrap">
                    Open Playground
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </motion.div>

            {/* Quick Links */}
            <motion.div variants={fadeUp} className="flex flex-col gap-4">
              {[
                { label: 'Manage API Keys', desc: 'Create & rotate keys', icon: Key, link: '/gateway/keys', color: '#c5f04a' },
                { label: 'View Documentation', desc: 'API Reference & Guides', icon: ExternalLink, link: '/gateway/docs', color: '#a78bfa' }
              ].map((item) => (
                <Link
                  key={item.label}
                  to={item.link}
                  className="flex-1 flex items-center gap-4 p-5 rounded-3xl border border-white/5 bg-[#0f1115] hover:bg-white/[0.03] hover:border-white/10 transition-all duration-300 group"
                >
                  <div className="p-3 rounded-2xl bg-black/40 border border-white/5 group-hover:scale-110 transition-transform duration-300">
                    <item.icon className="w-5 h-5" style={{ color: item.color }} />
                  </div>
                  <div>
                    <p className="text-white font-semibold">{item.label}</p>
                    <p className="text-xs text-zinc-500 mt-1">{item.desc}</p>
                  </div>
                </Link>
              ))}
            </motion.div>
          </div>

          {/* Request Volume Chart */}
          <motion.div variants={fadeUp} className="rounded-3xl border border-white/10 bg-[#0f1115] p-6 lg:p-8">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-xl font-bold text-white">Request Volume</h2>
                <p className="text-sm text-zinc-400 mt-1">Total model requests — last {rangeLabel}</p>
              </div>
              <div className="p-2 rounded-lg bg-[#c5f04a]/10 border border-[#c5f04a]/20 text-[#c5f04a]">
                <BarChart3 className="w-5 h-5" />
              </div>
            </div>

            <div className="h-[300px] w-full">
              {chartData && chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorReq" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#c5f04a" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#c5f04a" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.2)" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="rgba(255,255,255,0.2)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0a0b0d', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px', color: '#fff' }}
                      itemStyle={{ color: '#c5f04a' }}
                    />
                    <Area type="monotone" dataKey="requests" stroke="#c5f04a" strokeWidth={3} fillOpacity={1} fill="url(#colorReq)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <Database className="w-8 h-8 text-zinc-600 mb-3" />
                  <p className="text-zinc-400 text-sm">No request data for this period.</p>
                  <p className="text-zinc-600 text-xs mt-1">Data will appear once you start making API calls.</p>
                </div>
              )}
            </div>
          </motion.div>

          {/* Latency Chart */}
          <motion.div variants={fadeUp} className="rounded-3xl border border-white/10 bg-[#0f1115] p-6 lg:p-8">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-xl font-bold text-white">Average Latency</h2>
                <p className="text-sm text-zinc-400 mt-1">Response time across all models — last {rangeLabel}</p>
              </div>
              <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400">
                <Zap className="w-5 h-5" />
              </div>
            </div>

            <div className="h-[250px] w-full">
              {chartData && chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.2)" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="rgba(255,255,255,0.2)" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0a0b0d', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px', color: '#fff' }}
                      cursor={{ fill: 'rgba(255,255,255,0.02)' }}
                      formatter={(value: number) => [`${value}ms`, 'Latency']}
                    />
                    <Bar dataKey="latency" fill="#60a5fa" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <Clock className="w-8 h-8 text-zinc-600 mb-3" />
                  <p className="text-zinc-400 text-sm">No latency data for this period.</p>
                </div>
              )}
            </div>
          </motion.div>

        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6 min-w-0">

          <motion.div variants={fadeUp}>
            <ProfileCard profile={profile} />
          </motion.div>

          {/* Models Used Breakdown */}
          <motion.div variants={fadeUp} className="rounded-3xl border border-white/10 bg-[#0f1115] p-6 lg:p-8 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-b from-[#c5f04a]/[0.02] to-transparent pointer-events-none" />
            <h2 className="text-xl font-bold text-white mb-1">Models Used</h2>
            <p className="text-sm text-zinc-400 mb-6">Request distribution — last {rangeLabel}</p>

            {modelBreakdown.length > 0 ? (
              <div className="space-y-4">
                {modelBreakdown.map((item, i) => {
                  const style = MODEL_STYLES[item.model] || { icon: Cpu, color: 'text-zinc-400', bg: 'bg-zinc-500/10' };
                  const IconComp = style.icon;
                  return (
                    <div key={item.model} className="group">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2.5">
                          <div className={cn("p-1.5 rounded-lg border border-white/5", style.bg)}>
                            <IconComp className={cn("w-3.5 h-3.5", style.color)} />
                          </div>
                          <span className="text-sm font-medium text-white">{item.model}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{item.count}</span>
                          <span className="text-[10px] text-zinc-500 font-medium">{item.percentage}%</span>
                        </div>
                      </div>
                      {/* Progress bar */}
                      <div className="h-1.5 rounded-full bg-white/[0.04] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ backgroundColor: MODEL_CHART_COLORS[i % MODEL_CHART_COLORS.length] }}
                          initial={{ width: 0 }}
                          animate={{ width: `${item.percentage}%` }}
                          transition={{ duration: 0.8, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
                        />
                      </div>
                    </div>
                  );
                })}

                {/* Total */}
                <div className="pt-4 mt-4 border-t border-white/[0.06] flex items-center justify-between">
                  <span className="text-xs text-zinc-500 font-medium uppercase tracking-wider">Total Requests</span>
                  <span className="text-lg font-bold text-white">{modelBreakdown.reduce((a, m) => a + m.count, 0)}</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center border border-dashed border-white/10 rounded-2xl">
                <Cpu className="w-8 h-8 text-zinc-600 mb-3" />
                <p className="text-zinc-400 text-sm">No model usage in this period.</p>
                <p className="text-zinc-600 text-xs mt-1">Start making API calls to see breakdown.</p>
              </div>
            )}
          </motion.div>

          {/* Request Status Pie */}
          <motion.div variants={fadeUp} className="rounded-3xl border border-white/10 bg-[#0f1115] p-6 lg:p-8 flex flex-col items-center justify-center relative overflow-hidden">
            <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-b from-purple-500/5 to-transparent pointer-events-none" />

            <h2 className="text-xl font-bold text-white mb-2 self-start w-full">Request Status</h2>
            <p className="text-sm text-zinc-400 self-start w-full mb-8">Success vs Error — last {rangeLabel}</p>

            <div className="h-[200px] w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                    stroke="none"
                  >
                    {pieData.map((_, index) => (
                      <Cell key={`status-color-${index}`} fill={index === 0 ? '#a78bfa' : '#ef4444'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0a0b0d', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-3xl font-bold text-white">{pieData[0].value}%</span>
                <span className="text-xs text-zinc-500 font-medium">Success</span>
              </div>
            </div>

            <div className="flex items-center gap-6 mt-6 w-full justify-center">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-purple-400 shadow-[0_0_10px_rgba(167,139,250,0.5)]" />
                <span className="text-sm text-zinc-300">Success</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-400 shadow-[0_0_10px_rgba(239,68,68,0.5)]" />
                <span className="text-sm text-zinc-300">Errors</span>
              </div>
            </div>
          </motion.div>

          {/* Recent Activity */}
          <motion.div variants={fadeUp} className="rounded-3xl border border-white/10 bg-[#0f1115] p-6 lg:p-8 overflow-hidden flex flex-col min-h-[400px]">
            <div className="flex items-center justify-between mb-6 shrink-0">
              <h2 className="text-xl font-bold text-white">Recent Activity</h2>
              <Link to="/gateway/usage" className="text-sm text-[#c5f04a] hover:underline">View All</Link>
            </div>

            <div className="flex-1 overflow-y-auto pr-2 space-y-4">
              {recentLogs.length > 0 ? (
                recentLogs.slice(0, 8).map((log) => (
                  <div key={`log-${log.id}`} className="flex items-center gap-4 p-3 rounded-2xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition-colors">
                    <div className={cn(
                      "w-10 h-10 rounded-full flex items-center justify-center shrink-0 border",
                      log.status_code < 400 ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" : "bg-red-500/10 border-red-500/20 text-red-400"
                    )}>
                      {log.status_code < 400 ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{log.endpoint}</p>
                      <p className="text-xs text-zinc-500 flex items-center gap-2">
                        <span className="text-zinc-400">{log.model}</span> • {log.latency_ms}ms
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={cn("text-xs font-mono font-bold", log.status_code < 400 ? "text-emerald-400" : "text-red-400")}>
                        {log.status_code}
                      </p>
                      <p className="text-[10px] text-zinc-500 mt-1 uppercase">
                        {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 border border-dashed border-white/10 rounded-2xl">
                  <Database className="w-8 h-8 text-zinc-600 mb-3" />
                  <p className="text-zinc-400 text-sm">No recent activity detected.</p>
                </div>
              )}
            </div>
          </motion.div>

        </div>
      </motion.div>
    </div>
  );
}
