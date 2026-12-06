/**
 * Usage & Analytics Page — Charts, logs, and consumption metrics
 * ===============================================================
 * Real-time usage monitoring with daily charts and recent request logs.
 */

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3, TrendingUp, Zap, Clock, AlertTriangle,
  CheckCircle2, XCircle, ArrowUpRight, ArrowDownRight, Filter
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useUsageAnalytics, type UsageLog } from './hooks';

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

const stagger = { animate: { transition: { staggerChildren: 0.06 } } };

// Status code colors
const statusColor = (code: number) => {
  if (code >= 200 && code < 300) return 'text-emerald-400 bg-emerald-500/10';
  if (code >= 400 && code < 500) return 'text-amber-400 bg-amber-500/10';
  return 'text-red-400 bg-red-500/10';
};

const ApiUsage = () => {
  const [period, setPeriod] = useState(7);
  const { daily, recentLogs, stats, loading } = useUsageAnalytics(period);
  const [logFilter, setLogFilter] = useState<'all' | 'success' | 'error'>('all');

  const periods = [
    { label: '7D', value: 7 },
    { label: '14D', value: 14 },
    { label: '30D', value: 30 },
    { label: '90D', value: 90 },
  ];

  const filteredLogs = recentLogs.filter(log => {
    if (logFilter === 'success') return log.status_code >= 200 && log.status_code < 300;
    if (logFilter === 'error') return log.status_code >= 400;
    return true;
  });

  // Find max for bar chart scaling
  const maxRequests = Math.max(...daily.map(d => d.total_requests), 1);

  return (
    <motion.div initial="initial" animate="animate" variants={stagger} className="space-y-6 pb-10">
      {/* Loading State */}
      {loading && (
        <motion.div variants={fadeUp} className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 border-2 border-[#c5f04a]/30 border-t-[#c5f04a] rounded-full animate-spin" />
            <p className="text-sm text-zinc-400">Loading usage analytics...</p>
          </div>
        </motion.div>
      )}

      {!loading && (<>

      {/* Header */}
      <motion.div variants={fadeUp} className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Usage & Analytics</h1>
          <p className="text-sm text-zinc-400 mt-1">Monitor your API consumption, latency, and error rates.</p>
        </div>
        <div className="flex items-center gap-1 bg-white/[0.04] rounded-lg p-0.5 border border-white/[0.04]">
          {periods.map(p => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200",
                period === p.value
                  ? 'bg-[#c5f04a] text-[#0a0b0d]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Stat Cards */}
      <motion.div variants={stagger} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Requests', value: stats.totalRequests.toLocaleString(), icon: BarChart3, color: 'text-blue-400', bg: 'bg-blue-500/10' },
          { label: 'Total Tokens', value: stats.totalTokens.toLocaleString(), icon: Zap, color: 'text-purple-400', bg: 'bg-purple-500/10' },
          { label: 'Avg Latency', value: `${stats.avgLatency}ms`, icon: Clock, color: 'text-amber-400', bg: 'bg-amber-500/10' },
          {
            label: 'Success Rate',
            value: `${stats.successRate}%`,
            icon: stats.successRate >= 95 ? TrendingUp : AlertTriangle,
            color: stats.successRate >= 95 ? 'text-emerald-400' : 'text-red-400',
            bg: stats.successRate >= 95 ? 'bg-emerald-500/10' : 'bg-red-500/10',
          },
        ].map(card => (
          <motion.div
            key={card.label}
            variants={fadeUp}
            className="p-4 rounded-xl border border-white/[0.06] bg-white/[0.02]"
          >
            <div className={cn("p-2 rounded-lg w-fit mb-3", card.bg)}>
              <card.icon className={cn("w-4 h-4", card.color)} />
            </div>
            <p className="text-2xl font-bold text-white">{card.value}</p>
            <p className="text-xs text-zinc-500 mt-1">{card.label}</p>
          </motion.div>
        ))}
      </motion.div>

      {/* Daily Chart (CSS bars — no external chart lib needed) */}
      <motion.div variants={fadeUp} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-blue-400" />
          Daily Requests
        </h2>
        {daily.length === 0 ? (
          <div className="text-center py-12 text-zinc-500 text-sm">No usage data yet.</div>
        ) : (
          <div className="flex items-end gap-1.5 h-40">
            {daily.map((d, i) => {
              const height = (d.total_requests / maxRequests) * 100;
              const hasErrors = d.total_errors > 0;
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1 group relative">
                  {/* Tooltip */}
                  <div className="absolute bottom-full mb-2 hidden group-hover:block z-10">
                    <div className="bg-zinc-900 border border-white/10 rounded-lg px-3 py-2 text-xs whitespace-nowrap shadow-xl">
                      <p className="font-semibold text-white">{new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
                      <p className="text-zinc-400">{d.total_requests} requests</p>
                      {hasErrors && <p className="text-red-400">{d.total_errors} errors</p>}
                      <p className="text-zinc-500">{Math.round(d.avg_latency_ms)}ms avg</p>
                    </div>
                  </div>
                  {/* Bar */}
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(height, 2)}%` }}
                    transition={{ duration: 0.5, delay: i * 0.02 }}
                    className={cn(
                      "w-full rounded-t-sm transition-colors",
                      hasErrors
                        ? "bg-gradient-to-t from-red-500/40 to-blue-400/60"
                        : "bg-gradient-to-t from-blue-500/30 to-blue-400/60",
                      "hover:from-[#c5f04a]/40 hover:to-[#c5f04a]/70"
                    )}
                  />
                </div>
              );
            })}
          </div>
        )}
        <div className="flex justify-between mt-2 text-[10px] text-zinc-600">
          {daily.length > 0 && (
            <>
              <span>{new Date(daily[0].date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
              <span>{new Date(daily[daily.length - 1].date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
            </>
          )}
        </div>
      </motion.div>

      {/* Recent Logs */}
      <motion.div variants={fadeUp} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-zinc-400" />
            Recent Requests
          </h2>
          <div className="flex items-center gap-1 bg-white/[0.04] rounded-lg p-0.5 border border-white/[0.04]">
            {(['all', 'success', 'error'] as const).map(f => (
              <button
                key={f}
                onClick={() => setLogFilter(f)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all",
                  logFilter === f
                    ? 'bg-white/[0.08] text-white'
                    : 'text-zinc-500 hover:text-white'
                )}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="text-center py-8 text-zinc-500 text-sm">No requests found.</div>
        ) : (
          <div className="space-y-1.5 max-h-[400px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-white/10">
            {filteredLogs.map((log) => (
              <LogRow key={log.id} log={log} />
            ))}
          </div>
        )}
      </motion.div>
      </>)}
    </motion.div>
  );
};

function LogRow({ log }: { log: UsageLog }) {
  const isSuccess = log.status_code >= 200 && log.status_code < 300;
  const time = new Date(log.created_at).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
  const date = new Date(log.created_at).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric'
  });

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white/[0.01] hover:bg-white/[0.03] transition-colors border border-transparent hover:border-white/[0.04]">
      {/* Status Icon */}
      {isSuccess ? (
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      ) : (
        <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
      )}

      {/* Status Code */}
      <span className={cn("text-[11px] font-mono font-bold px-1.5 py-0.5 rounded", statusColor(log.status_code))}>
        {log.status_code}
      </span>

      {/* Endpoint */}
      <span className="text-xs font-mono text-zinc-400 truncate flex-1">{log.endpoint}</span>

      {/* Model */}
      <span className="text-[11px] text-zinc-500 font-medium">{log.model}</span>

      {/* Tokens */}
      <span className="text-[10px] text-zinc-600 flex items-center gap-0.5">
        <ArrowUpRight className="w-3 h-3 text-blue-400/50" />
        {log.input_tokens}
        <ArrowDownRight className="w-3 h-3 text-emerald-400/50 ml-1" />
        {log.output_tokens}
      </span>

      {/* Latency */}
      <span className={cn(
        "text-[10px] font-mono",
        log.latency_ms < 1000 ? "text-emerald-400/60" : log.latency_ms < 3000 ? "text-amber-400/60" : "text-red-400/60"
      )}>
        {log.latency_ms}ms
      </span>

      {/* Stream badge */}
      {log.is_stream && (
        <span className="text-[8px] font-bold text-blue-400 bg-blue-500/10 px-1 py-0.5 rounded">SSE</span>
      )}

      {/* Time */}
      <span className="text-[10px] text-zinc-600 whitespace-nowrap">{date} {time}</span>
    </div>
  );
}

export default ApiUsage;
