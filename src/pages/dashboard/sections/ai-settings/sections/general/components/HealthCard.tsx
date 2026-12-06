import { motion } from 'framer-motion';
import { Activity, Cpu, Wifi, Gauge, ShieldCheck } from 'lucide-react';

/* ─── Service Targets card ──────────────────────────────── */
/* These are SLOs the engine is built to maintain, NOT live  */
/* readings. Real telemetry (RUM latency, uptime monitor)    */
/* would require infrastructure we don't have today, so this */
/* card is intentionally framed as "what we promise" not     */
/* "what we are observing right this second".                */

interface ServiceTarget {
  icon: typeof Cpu;
  label: string;
  /** The SLO target — e.g. "<100ms", "99.9%" */
  target: string;
  hint: string;
  accent: string;
}

const serviceTargets: ServiceTarget[] = [
  {
    icon: Wifi,
    label: 'Engine Latency',
    target: '< 100 ms',
    hint: 'Target time from prompt to first streamed token',
    accent: '#c5f04a',
  },
  {
    icon: Gauge,
    label: 'Uptime SLO',
    target: '99.9%',
    hint: 'Service-level objective for the AI loop',
    accent: '#34d399',
  },
  {
    icon: Cpu,
    label: 'Delivery Mode',
    target: 'Streaming',
    hint: 'Tokens delivered to the customer as they arrive',
    accent: '#60a5fa',
  },
  {
    icon: ShieldCheck,
    label: 'Safety Filters',
    target: 'Always on',
    hint: 'Spam, abuse & blacklist guarding for every reply',
    accent: '#f59e0b',
  },
];

export const HealthCard = () => {
  return (
    <motion.div
      whileHover={{ y: -3, transition: { duration: 0.25, ease: 'easeOut' } }}
      className="relative rounded-2xl bg-[#1a1b23] border border-white/[0.06] hover:border-white/[0.12] transition-colors duration-300 overflow-hidden"
    >
      {/* Top edge */}
      <div
        className="absolute top-0 left-0 w-full h-px pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, transparent 10%, rgba(255,255,255,0.04) 50%, transparent 90%)',
        }}
      />
      {/* Bottom accent */}
      <div
        className="absolute bottom-0 left-0 w-full h-0.5 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, transparent 5%, rgba(197,240,74,0.35) 50%, transparent 95%)',
        }}
      />

      <div className="relative p-6 sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: '#c5f04a14',
                boxShadow: '0 0 0 1px #c5f04a20, 0 0 10px -3px #c5f04a15',
              }}
            >
              <Activity className="w-[18px] h-[18px] text-[#c5f04a]" />
            </div>
            <div>
              <h3 className="text-white font-semibold text-base leading-tight">
                Service Targets
              </h3>
              <p className="text-[12px] text-neutral-400 mt-0.5">
                Service-level objectives the engine is built to maintain.
              </p>
            </div>
          </div>
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-neutral-300 bg-white/[0.04] border border-white/[0.08] px-2.5 py-1 rounded-full shrink-0">
            SLO Baseline
          </span>
        </div>

        {/* Targets grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {serviceTargets.map((t, i) => (
            <motion.div
              key={t.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * i + 0.1, duration: 0.4 }}
              className="relative p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] hover:border-white/[0.1] transition-colors duration-200"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: t.accent + '14',
                      boxShadow: `0 0 0 1px ${t.accent}20`,
                    }}
                  >
                    <t.icon className="w-4 h-4" style={{ color: t.accent }} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 leading-none mb-1">
                      {t.label}
                    </p>
                    <p className="text-[15px] font-bold leading-tight" style={{ color: t.accent }}>
                      {t.target}
                    </p>
                  </div>
                </div>
                <span className="text-[9px] font-bold uppercase tracking-widest text-neutral-600 mt-0.5 shrink-0">
                  Target
                </span>
              </div>

              <p className="text-[11px] text-neutral-500 leading-relaxed">
                {t.hint}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  );
};
