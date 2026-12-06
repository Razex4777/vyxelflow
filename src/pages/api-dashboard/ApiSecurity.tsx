/**
 * Security Page — Bans, rate limits, and account health
 * ======================================================
 * Displays ban history, rate limit state, and account restriction status.
 */

import { motion } from 'framer-motion';
import {
  Shield, AlertTriangle, CheckCircle2, Ban, Clock,
  TrendingDown, Activity, RefreshCw, Gauge
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useBanStatus } from './hooks';

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

const stagger = { animate: { transition: { staggerChildren: 0.06 } } };

const severityConfig: Record<string, { label: string; color: string; bg: string; border: string }> = {
  warning: { label: 'Warning', color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
  throttle: { label: 'Throttled', color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20' },
  temp_ban: { label: 'Temp Ban', color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20' },
  permanent: { label: 'Permanent', color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/20' },
};

const ApiSecurity = () => {
  const { bans, rateLimits, loading, refetch } = useBanStatus();

  const activeBans = bans.filter(b => b.is_active);
  const isClean = activeBans.length === 0;

  return (
    <motion.div initial="initial" animate="animate" variants={stagger} className="space-y-6 pb-10">
      {/* Header */}
      <motion.div variants={fadeUp} className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Security & Rate Limits</h1>
          <p className="text-sm text-zinc-400 mt-1">Monitor your account health, bans, and rate limit consumption.</p>
        </div>
        <button
          onClick={refetch}
          className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.06] text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-all"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </motion.div>

      {/* Account Status Banner */}
      <motion.div
        variants={fadeUp}
        className={cn(
          "rounded-xl border p-5 flex items-center gap-4",
          isClean
            ? "border-emerald-500/20 bg-emerald-500/[0.06]"
            : "border-red-500/20 bg-red-500/[0.06]"
        )}
      >
        {isClean ? (
          <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />
        ) : (
          <AlertTriangle className="w-8 h-8 text-red-400 shrink-0" />
        )}
        <div>
          <p className={cn("text-lg font-bold", isClean ? "text-emerald-400" : "text-red-400")}>
            {isClean ? 'Account in Good Standing' : `${activeBans.length} Active Restriction(s)`}
          </p>
          <p className={cn("text-sm", isClean ? "text-emerald-400/60" : "text-red-400/60")}>
            {isClean
              ? 'No bans or restrictions on your account. Keep it up!'
              : 'Your API access may be limited. Review the details below.'}
          </p>
        </div>
      </motion.div>

      {/* Rate Limit Gauges */}
      {rateLimits && (
        <motion.div variants={fadeUp} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
          <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-blue-400" />
            Current Rate Limit State
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Minute Count', value: rateLimits.minute_count ?? 0, icon: Clock, color: 'text-blue-400' },
              { label: 'Hour Count', value: rateLimits.hour_count ?? 0, icon: Activity, color: 'text-purple-400' },
              { label: 'Day Count', value: rateLimits.day_count ?? 0, icon: TrendingDown, color: 'text-amber-400' },
              { label: 'Month Count', value: rateLimits.month_count ?? 0, icon: Gauge, color: 'text-emerald-400' },
            ].map(gauge => (
              <div key={gauge.label} className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                <gauge.icon className={cn("w-4 h-4 mb-2", gauge.color)} />
                <p className="text-2xl font-bold text-white">{gauge.value.toLocaleString()}</p>
                <p className="text-xs text-zinc-500 mt-1">{gauge.label}</p>
              </div>
            ))}
          </div>

          {rateLimits.is_throttled && (
            <div className="mt-4 p-3 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" />
              <p className="text-xs text-orange-400">
                Your account is currently throttled
                {rateLimits.throttled_until && ` until ${new Date(rateLimits.throttled_until).toLocaleString()}`}.
                Requests will be slower.
              </p>
            </div>
          )}

          {rateLimits.consecutive_errors > 0 && (
            <div className="mt-3 p-3 rounded-lg bg-amber-500/[0.06] border border-amber-500/15 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <p className="text-xs text-amber-400/80">
                {rateLimits.consecutive_errors} consecutive error(s) detected. Continued errors may trigger auto-restrictions.
              </p>
            </div>
          )}
        </motion.div>
      )}

      {/* Ban History */}
      <motion.div variants={fadeUp}>
        <h2 className="text-sm font-semibold text-zinc-400 mb-3 uppercase tracking-wider">
          Ban History ({bans.length})
        </h2>

        {bans.length === 0 ? (
          <div className="text-center py-12 rounded-xl border border-white/[0.04] bg-white/[0.01]">
            <Shield className="w-8 h-8 text-emerald-400/40 mx-auto mb-3" />
            <p className="text-sm text-zinc-500">No bans on record. Your account is clean.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {bans.map((ban) => {
              const sev = severityConfig[ban.severity] || severityConfig.warning;
              return (
                <div
                  key={ban.id}
                  className={cn(
                    "flex items-start gap-4 p-4 rounded-xl border transition-all",
                    ban.is_active ? sev.border : "border-white/[0.04]",
                    ban.is_active ? "bg-white/[0.02]" : "bg-white/[0.01] opacity-60"
                  )}
                >
                  <Ban className={cn("w-5 h-5 mt-0.5 shrink-0", ban.is_active ? sev.color : "text-zinc-500")} />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={cn("text-sm font-semibold", ban.is_active ? "text-white" : "text-zinc-400")}>
                        {ban.ban_type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                      </span>
                      <span className={cn("text-[9px] font-bold uppercase px-1.5 py-0.5 rounded", sev.bg, sev.color)}>
                        {sev.label}
                      </span>
                      {ban.is_active && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 animate-pulse">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 mb-1">{ban.reason}</p>
                    <div className="flex items-center gap-4 text-[10px] text-zinc-600">
                      <span>Banned: {new Date(ban.banned_at).toLocaleString()}</span>
                      {ban.expires_at && (
                        <span>Expires: {new Date(ban.expires_at).toLocaleString()}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* How Auto-Ban Works */}
      <motion.div variants={fadeUp} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-400" />
          How Auto-Ban Works
        </h2>
        <div className="space-y-3">
          {[
            { step: '1', title: 'Consecutive Errors', desc: '5+ consecutive errors → account flagged for review', severity: 'Warning' },
            { step: '2', title: 'Rate Abuse', desc: 'Repeatedly exceeding rate limits → temporary throttle (10 min)', severity: 'Throttle' },
            { step: '3', title: 'Repeated Violations', desc: 'Multiple throttles in 24h → temporary ban (1-24 hours)', severity: 'Temp Ban' },
            { step: '4', title: 'Persistent Abuse', desc: 'Continued violations after temp bans → permanent ban', severity: 'Permanent' },
          ].map(s => (
            <div key={s.step} className="flex items-start gap-3 p-3 rounded-lg bg-white/[0.02] border border-white/[0.04]">
              <span className="w-6 h-6 rounded-full bg-white/[0.06] flex items-center justify-center text-xs font-bold text-zinc-400 shrink-0">
                {s.step}
              </span>
              <div>
                <p className="text-sm font-semibold text-white">{s.title}</p>
                <p className="text-xs text-zinc-500">{s.desc}</p>
              </div>
              <span className="ml-auto text-[9px] font-bold uppercase text-zinc-600">{s.severity}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-zinc-600 mt-3">
          ⚠️ Bans are user-level, not key-level. Deleting and recreating API keys will not bypass restrictions.
        </p>
      </motion.div>
    </motion.div>
  );
};

export default ApiSecurity;
