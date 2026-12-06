import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity, ShieldCheck, Wrench, Lightbulb, Brain, BadgeAlert, Inbox, ArrowUpRight,
} from 'lucide-react';
import { Card } from '../../../../../global/components/ui';
import { useAutomationPulse } from './useAutomationPulse';

const ACCENT = '#c5f04a';

/* ─── Tile definition ───────────────────────────────────── */

interface PulseTile {
  id: string;
  icon: typeof Activity;
  label: string;
  accent: string;
  value: string;
  /** Secondary word under the number ("of 7", "active", …) */
  hint: string;
  route: string;
  /** Amber attention ring when something is waiting on the owner */
  attention?: boolean;
}

/* ─── Skeleton ──────────────────────────────────────────── */

const PulseSkeleton = () => (
  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
    {Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className="rounded-xl bg-white/[0.03] border border-white/[0.04] p-4 animate-pulse">
        <div className="w-8 h-8 rounded-lg bg-white/[0.06] mb-3" />
        <div className="w-12 h-6 rounded bg-white/[0.06] mb-2" />
        <div className="w-16 h-2.5 rounded bg-white/[0.04]" />
      </div>
    ))}
  </div>
);

/* ─── Component ─────────────────────────────────────────── */

/**
 * AutomationPulse — "is my automation actually on?" at a glance.
 * One row of live counters: protocols, tools, skills, brain cards,
 * review queue, and pending inbox questions. Every tile deep-links
 * to its section.
 */
export const AutomationPulse = () => {
  const navigate = useNavigate();
  const { stats, loading } = useAutomationPulse();

  const tiles: PulseTile[] = [
    {
      id: 'protocols', icon: ShieldCheck, label: 'Protocols', accent: '#34d399',
      value: `${stats.protocolsEnabled}`, hint: `of ${stats.protocolsTotal} enabled`, route: '/dashboard/protocols',
    },
    {
      id: 'tools', icon: Wrench, label: 'Tools', accent: '#60a5fa',
      value: `${stats.toolsEnabled}`, hint: stats.toolsEnabled === 1 ? 'provider live' : 'providers live', route: '/dashboard/tools',
    },
    {
      id: 'skills', icon: Lightbulb, label: 'Skills', accent: '#a78bfa',
      value: `${stats.skillsActive}`, hint: 'active', route: '/dashboard/skills',
    },
    {
      id: 'brain', icon: Brain, label: 'Brain cards', accent: ACCENT,
      value: `${stats.knowledgeActive}`, hint: 'answers live', route: '/dashboard/knowledge',
    },
    {
      id: 'review', icon: BadgeAlert, label: 'To review', accent: '#fbbf24',
      value: `${stats.knowledgeReview}`, hint: 'auto-learned', route: '/dashboard/knowledge',
      attention: stats.knowledgeReview > 0,
    },
    {
      id: 'inbox', icon: Inbox, label: 'Inbox', accent: '#f87171',
      value: `${stats.inboxPending}`, hint: 'need your answer', route: '/dashboard/owner-inbox',
      attention: stats.inboxPending > 0,
    },
  ];

  return (
    <Card className="p-5 sm:p-6 bg-[#121319] border-white/[0.04] relative overflow-hidden group shadow-2xl">
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/[0.02] via-transparent to-[#c5f04a]/[0.02] pointer-events-none" />

      {/* Header */}
      <div className="flex items-center gap-3 mb-5 relative z-10">
        <div className="w-8 h-8 rounded-lg bg-white/[0.03] border border-white/[0.05] flex items-center justify-center shadow-inner">
          <Activity className="w-4 h-4 text-zinc-300" />
        </div>
        <div>
          <h3 className="text-[16px] font-bold text-white tracking-wide">Automation Pulse</h3>
          <p className="text-[12px] text-zinc-500 font-medium">Everything working for you right now</p>
        </div>
      </div>

      {/* Tiles */}
      {loading ? (
        <PulseSkeleton />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 relative z-10">
          {tiles.map((t, i) => (
            <motion.button
              key={t.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * i, duration: 0.35, ease: 'easeOut' }}
              onClick={() => navigate(t.route)}
              aria-label={`${t.label}: ${t.value} ${t.hint} — open section`}
              className={`text-left rounded-xl border p-4 transition-all duration-200 group/tile hover:-translate-y-0.5 ${
                t.attention
                  ? 'bg-amber-400/[0.04] border-amber-400/20 hover:border-amber-400/40'
                  : 'bg-white/[0.02] border-white/[0.05] hover:border-white/[0.12] hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: t.accent + '14', boxShadow: `0 0 0 1px ${t.accent}20` }}
                >
                  <t.icon className="w-4 h-4" style={{ color: t.accent }} />
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 opacity-0 group-hover/tile:opacity-100 transition-opacity" />
              </div>
              <p className="text-white text-xl font-bold tracking-tight leading-none mb-1.5">
                {t.value}
                {t.attention && (
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse ml-1.5 align-middle" />
                )}
              </p>
              <p className="text-[11px] font-semibold text-zinc-300 leading-tight">{t.label}</p>
              <p className="text-[10px] text-zinc-500 leading-tight mt-0.5">{t.hint}</p>
            </motion.button>
          ))}
        </div>
      )}
    </Card>
  );
};
