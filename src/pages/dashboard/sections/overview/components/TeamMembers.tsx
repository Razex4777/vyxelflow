import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Users, MessageCircle, UserCheck, UserX, Clock, ArrowUpRight,
  RefreshCw, Zap,
} from 'lucide-react';
import { Card, Tooltip } from '../../../../../global/components/ui';
import { useConversationFunnel, type ConversationStatus } from './useConversationFunnel';

/* ─── Status config ─────────────────────────────────────── */

interface StatusMeta {
  label: string;
  color: string;
  icon: typeof Users;
  tooltip: string;
}

const STATUS_META: Record<ConversationStatus, StatusMeta> = {
  active:        { label: 'Active',      color: '#34d399', icon: MessageCircle, tooltip: 'Users currently engaged in a live conversation with your AI' },
  seen_waiting:  { label: 'Seen',        color: '#60a5fa', icon: Clock,          tooltip: 'Users who read your AI\'s reply but haven\'t responded yet' },
  hesitating:    { label: 'Hesitating',   color: '#fbbf24', icon: Clock,          tooltip: 'Users showing interest but haven\'t committed — may need a nudge' },
  abandoned:     { label: 'Abandoned',    color: '#f87171', icon: UserX,          tooltip: 'Conversations that went silent with no resolution or conversion' },
  followed_up:   { label: 'Followed Up',  color: '#a78bfa', icon: RefreshCw,      tooltip: 'Users who received an AI follow-up message after going quiet' },
  finished:      { label: 'Finished',     color: '#6b7280', icon: Users,          tooltip: 'Conversations that reached a natural conclusion' },
  converted:     { label: 'Converted',    color: '#c5f04a', icon: UserCheck,      tooltip: 'Users who completed a desired action (purchase, subscription, signup)' },
  cold:          { label: 'Cold',         color: '#475569', icon: UserX,          tooltip: 'Inactive users with no engagement for an extended period' },
};

/** Statuses to show as funnel bars (most relevant) */
const FUNNEL_ORDER: ConversationStatus[] = [
  'active', 'seen_waiting', 'hesitating', 'followed_up', 'converted', 'abandoned',
];

/* ─── Skeleton ──────────────────────────────────────────── */

const FunnelSkeleton = () => (
  <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04] animate-pulse">
    <div className="flex items-center justify-between mb-5">
      <div className="w-28 h-4 rounded bg-white/[0.06]" />
      <div className="w-8 h-8 rounded-lg bg-white/[0.04]" />
    </div>
    <div className="space-y-3 mb-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="w-16 h-3 rounded bg-white/[0.04]" />
          <div className="flex-1 h-5 rounded-full bg-white/[0.04]" />
          <div className="w-6 h-3 rounded bg-white/[0.04]" />
        </div>
      ))}
    </div>
    <div className="flex gap-4 pt-4 border-t border-white/[0.04]">
      <div className="w-20 h-10 rounded bg-white/[0.04]" />
      <div className="w-20 h-10 rounded bg-white/[0.04]" />
    </div>
  </Card>
);

/* ─── Component ─────────────────────────────────────────── */

export const TeamMembers = () => {
  const navigate = useNavigate();
  const { funnel, loading } = useConversationFunnel();

  if (loading) return <FunnelSkeleton />;

  const maxBarValue = Math.max(...FUNNEL_ORDER.map(s => funnel.byStatus[s]), 1);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay: 0.45 }}
    >
      <Card className="p-5 sm:p-6 bg-[#1a1b23] border-white/[0.04]">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-[#c5f04a]/10 rounded-lg">
              <Zap className="w-4 h-4 text-[#c5f04a]" />
            </div>
            <h3 className="text-base font-bold text-white">Conversations</h3>
          </div>
          <button
            onClick={() => navigate('/dashboard/insights/facebook')}
            aria-label="View conversation details"
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-500 hover:text-white transition-all"
          >
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        {/* Empty state */}
        {funnel.total === 0 ? (
          <div className="py-8 flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] flex items-center justify-center">
              <Users className="w-5 h-5 text-zinc-600" />
            </div>
            <p className="text-sm text-zinc-500">No conversations yet</p>
            <p className="text-xs text-zinc-600 text-center">
              Conversations will appear once users message your pages
            </p>
          </div>
        ) : (
          <>
            {/* Funnel bars */}
            <div className="space-y-2.5 mb-5">
              {FUNNEL_ORDER.map((status) => {
                const meta = STATUS_META[status];
                const count = funnel.byStatus[status];
                const pct = Math.round((count / maxBarValue) * 100);
                const Icon = meta.icon;

                return (
                  <Tooltip
                    key={status}
                    content={meta.tooltip}
                    position="top"
                    delay={150}
                    wrapperClassName="w-full"
                    className="whitespace-normal text-center"
                  >
                    <div className="flex items-center gap-2.5 w-full cursor-default">
                      <div className="w-[60px] sm:w-[72px] flex items-center gap-1.5 flex-shrink-0">
                        <Icon className="w-3 h-3 flex-shrink-0" style={{ color: meta.color }} />
                        <span className="text-[10px] font-semibold text-neutral-500 truncate">
                          {meta.label}
                        </span>
                      </div>
                      <div className="flex-1 h-5 bg-white/[0.04] rounded-full overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ backgroundColor: meta.color + '40' }}
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(pct, 2)}%` }}
                          transition={{ duration: 0.8, delay: 0.2, ease: [0.25, 0.46, 0.45, 0.94] }}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: '100%',
                              background: `linear-gradient(90deg, ${meta.color}60, ${meta.color})`,
                            }}
                          />
                        </motion.div>
                      </div>
                      <span className="w-7 text-right text-xs font-semibold text-neutral-400">
                        {count}
                      </span>
                    </div>
                  </Tooltip>
                );
              })}
            </div>

            {/* Summary stats */}
            <div className="flex items-center gap-4 pt-4 border-t border-white/[0.06]">
              <div className="flex-1 text-center">
                <p className="text-lg font-bold text-white">{funnel.total}</p>
                <p className="text-[10px] text-neutral-500 uppercase tracking-wider font-semibold">Total</p>
              </div>
              <div className="w-px h-8 bg-white/[0.06]" />
              <div className="flex-1 text-center">
                <p className="text-lg font-bold text-emerald-400">{funnel.activeCount}</p>
                <p className="text-[10px] text-neutral-500 uppercase tracking-wider font-semibold">Active</p>
              </div>
              <div className="w-px h-8 bg-white/[0.06]" />
              <div className="flex-1 text-center">
                <p className="text-lg font-bold text-[#c5f04a]">{funnel.conversionRate}%</p>
                <p className="text-[10px] text-neutral-500 uppercase tracking-wider font-semibold">Conv.</p>
              </div>
            </div>
          </>
        )}
      </Card>
    </motion.div>
  );
};
