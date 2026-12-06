/**
 * PlanMonitor.tsx
 * Compact usage monitor for the profile dropdown.
 * Shows token usage, protocol & tool counts vs plan limits,
 * plus an "Upgrade to [NEXT_PLAN]" CTA button.
 */

import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Zap, Shield, Wrench, ArrowUpRight, Puzzle, HardDrive } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { supabase } from '../../../supabase';
import { useUsageQuota } from '../sections/overview/components/useUsageQuota';
import { usePlanLimits } from '../../../services/billing/hooks/usePlanLimits';
import { resolveTheme, type PlanTheme } from './PlanGauge';
import { countEnabledTools } from '../../../supabase/edge_mcp_tool_count';
import type { EdgeMcpProvider } from '../../../supabase/edge_mcp';

/* ─── Module-level cache (hydrated from localStorage) ─── */

function readMonitorCache(): { protocols: number; tools: number; skills: number; skillsSizeKb: number; loaded: boolean } {
  try {
    const raw = localStorage.getItem('vyxel_plan_monitor');
    if (raw) {
      const parsed = JSON.parse(raw);
      return { protocols: parsed.protocols ?? 0, tools: parsed.tools ?? 0, skills: parsed.skills ?? 0, skillsSizeKb: parsed.skillsSizeKb ?? 0, loaded: true };
    }
  } catch { /* ignore corrupt cache */ }
  return { protocols: 0, tools: 0, skills: 0, skillsSizeKb: 0, loaded: false };
}

const __initialMonitorCache = readMonitorCache();

let globalActiveProtocols = __initialMonitorCache.protocols;
let globalActiveTools = __initialMonitorCache.tools;
let globalActiveCustomSkills = __initialMonitorCache.skills;
let globalCustomSkillsSizeKb = __initialMonitorCache.skillsSizeKb;
let globalCountsLoaded = __initialMonitorCache.loaded;

/* ── Helpers ──────────────────────────────────────── */

/** Format token count: 1234 -> "1.2K", 1234567 -> "1.2M" */
function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** Maps current plan name to next upgrade tier */
const UPGRADE_MAP: Record<string, { name: string; display: string }> = {
  Starter: { name: 'Lite', display: 'LITE' },
  Lite: { name: 'Pro', display: 'PRO' },
  'Lite Annual': { name: 'Pro Annual', display: 'PRO' },
  Pro: { name: 'Business', display: 'BUSINESS' },
  'Pro Annual': { name: 'Business Annual', display: 'BUSINESS' },
};

/* ── Usage Bar ───────────────────────────────────── */

interface UsageBarProps {
  icon: React.ReactNode;
  label: string;
  used: number;
  limit: number | null; // null = unlimited
  formatFn?: (n: number) => string;
  accentColor: string;
}

const UsageBar = ({
  icon,
  label,
  used,
  limit,
  formatFn = String,
  accentColor,
}: UsageBarProps) => {
  // Prevent CSS transition on the very first frame to avoid the "flash red then drop" bug
  const mountedRef = useRef(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => { mountedRef.current = true; });
    return () => cancelAnimationFrame(id);
  }, []);

  const isUnlimited = limit === null || limit < 0;
  const pct = isUnlimited ? 0 : limit === 0 ? (used > 0 ? 100 : 0) : Math.min(100, Math.round((used / limit) * 100));
  const isWarn = pct >= 80;
  const isCrit = pct >= 95;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {icon}
          <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wide">
            {label}
          </span>
        </div>
        <span
          className={cn(
            'text-[10px] font-bold tabular-nums',
            isCrit
              ? 'text-red-400'
              : isWarn
                ? 'text-amber-400'
                : 'text-neutral-300',
          )}
        >
          {formatFn(used)}
          <span className="text-neutral-600 mx-0.5">/</span>
          {isUnlimited ? '\u221E' : formatFn(limit!)}
        </span>
      </div>
      <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full ease-out',
            mountedRef.current ? 'transition-all duration-700' : 'transition-none',
            isCrit && 'bg-red-500',
            isWarn && !isCrit && 'bg-amber-500',
          )}
          style={{
            width: isUnlimited ? '0%' : `${pct}%`,
            ...(!isCrit && !isWarn ? { backgroundColor: accentColor } : {}),
          }}
        />
      </div>
    </div>
  );
};

/* ── Skeleton ────────────────────────────────────── */

const BarSkeleton = () => (
  <div className="space-y-1">
    <div className="flex justify-between">
      <div className="h-2.5 w-14 rounded bg-white/[0.06] animate-pulse" />
      <div className="h-2.5 w-16 rounded bg-white/[0.06] animate-pulse" />
    </div>
    <div className="h-1 rounded-full bg-white/[0.06] animate-pulse" />
  </div>
);

/* ── PlanMonitor ─────────────────────────────────── */

interface PlanMonitorProps {
  planName: string;
  theme: PlanTheme;
  onClose: () => void;
}

export const PlanMonitor = ({ planName, theme, onClose }: PlanMonitorProps) => {
  const { quota, loading: quotaLoading } = useUsageQuota();
  const { maxProtocols, maxTools, maxCustomSkills, maxCustomSkillSizeKb } = usePlanLimits();

  const [activeProtocols, setActiveProtocols] = useState(globalActiveProtocols);
  const [activeTools, setActiveTools] = useState(globalActiveTools);
  const [activeCustomSkills, setActiveCustomSkills] = useState(globalActiveCustomSkills);
  const [customSkillsSizeKb, setCustomSkillsSizeKb] = useState(globalCustomSkillsSizeKb);
  const [countsLoaded, setCountsLoaded] = useState(globalCountsLoaded);

  /* Fetch active protocol + tool counts */
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || cancelled) return;

        /* Protocol count — peak enabled across all pages */
        const { data: protoRows } = await supabase
          .from('protocols')
          .select(
            'urgence, anti_spam, engagement, anticipatory_soul, comment_bridge',
          )
          .eq('user_id', user.id);

        if (!cancelled && protoRows) {
          let peak = 0;
          for (const r of protoRows) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const row = r as any;
            const c = [
              row.urgence?.enabled,
              row.anti_spam?.enabled,
              row.engagement?.enabled,
              row.anticipatory_soul?.enabled,
              row.comment_bridge?.enabled,
            ].filter(Boolean).length;
            peak = Math.max(peak, c);
          }
          globalActiveProtocols = peak;
          setActiveProtocols(peak);
        }

        /* Tool count — individual tools across enabled non-built-in providers */
        const [{ data: toolRows }, { data: allMcpRows }, { data: customSkillRows }] = await Promise.all([
          supabase
            .from('user_agent_config')
            .select('active_mcp')
            .eq('profile_id', user.id)
            .limit(1),
          (supabase as any)
            .from('edge_mcp')
            .select('id, config, built_in'),
          (supabase as any)
            .from('user_custom_skills')
            .select('id, total_size_bytes')
            .eq('user_id', user.id)
            .eq('status', 'active'),
        ]);

        if (!cancelled && toolRows?.length && allMcpRows) {
          const providers = (allMcpRows ?? []) as EdgeMcpProvider[];
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const builtInIds = new Set(providers.filter((r: any) => r.built_in).map((r: any) => r.id));
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const userConfig = { active_mcp: (toolRows[0] as any)?.active_mcp ?? [], id: '', profile_id: '', page_id: '', created_at: '', updated_at: '' };
          const toolCount = countEnabledTools(userConfig, providers, builtInIds);
          globalActiveTools = toolCount;
          setActiveTools(toolCount);
        }

        if (!cancelled && customSkillRows) {
          globalActiveCustomSkills = customSkillRows.length;
          setActiveCustomSkills(customSkillRows.length);
          const totalBytes = customSkillRows.reduce((acc: number, row: any) => acc + (row.total_size_bytes || 0), 0);
          const kb = Math.ceil(totalBytes / 1024);
          globalCustomSkillsSizeKb = kb;
          setCustomSkillsSizeKb(kb);
        }
      } catch (err) {
        console.error('[PlanMonitor]', err);
      } finally {
        if (!cancelled) {
          globalCountsLoaded = true;
          setCountsLoaded(true);
          // Persist to localStorage so next mount renders with correct values instantly
          try {
            localStorage.setItem('vyxel_plan_monitor', JSON.stringify({
              protocols: globalActiveProtocols,
              tools: globalActiveTools,
              skills: globalActiveCustomSkills,
              skillsSizeKb: globalCustomSkillsSizeKb,
            }));
          } catch (storageErr) {
            console.error('[PlanMonitor] Failed to persist counts to localStorage:', storageErr);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const nextPlan = UPGRADE_MAP[planName];
  const nextTheme = nextPlan ? resolveTheme(nextPlan.name) : null;

  /* ── Loading skeleton ── */
  if (quotaLoading || !countsLoaded) {
    return (
      <div className="space-y-2 pt-2">
        <BarSkeleton />
        <BarSkeleton />
        <BarSkeleton />
        <BarSkeleton />
        {(maxCustomSkillSizeKb === null || maxCustomSkillSizeKb > 0) && (
          <BarSkeleton />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 pt-2">
      {/* Token Usage */}
      <UsageBar
        icon={<Zap className="w-3 h-3 text-neutral-500" />}
        label="Tokens"
        used={quota.used}
        limit={quota.limit > 0 ? quota.limit : null}
        formatFn={formatTokens}
        accentColor={theme.arcColor}
      />

      {/* Protocol Usage */}
      <UsageBar
        icon={<Shield className="w-3 h-3 text-neutral-500" />}
        label="Protocols"
        used={activeProtocols}
        limit={maxProtocols}
        accentColor={theme.arcColor}
      />

      {/* Tool Usage */}
      <UsageBar
        icon={<Wrench className="w-3 h-3 text-neutral-500" />}
        label="Tools"
        used={activeTools}
        limit={maxTools}
        accentColor={theme.arcColor}
      />

      {/* Skills Usage */}
      <UsageBar
        icon={<Puzzle className="w-3 h-3 text-neutral-500" />}
        label="Skills"
        used={activeCustomSkills}
        limit={maxCustomSkills}
        accentColor={theme.arcColor}
      />

      {/* Skills Storage Usage */}
      {(maxCustomSkillSizeKb === null || maxCustomSkillSizeKb > 0 || customSkillsSizeKb > 0) && (
        <UsageBar
          icon={<HardDrive className="w-3 h-3 text-neutral-500" />}
          label="Skills Size"
          used={customSkillsSizeKb}
          limit={maxCustomSkillSizeKb}
          formatFn={(n: number) => n >= 1024 ? `${(n / 1024).toFixed(1)}MB` : `${n}KB`}
          accentColor={theme.arcColor}
        />
      )}

      {/* Upgrade CTA — only if there's a next tier */}
      {nextPlan && nextTheme && (
        <Link
          to="/dashboard/settings/billing"
          onClick={onClose}
          className={cn(
            'flex items-center justify-center gap-1.5 w-full py-1.5 mt-1 rounded-lg',
            'text-[11px] font-bold transition-all active:scale-[0.97]',
            'border hover:brightness-125',
            nextTheme.bg,
            nextTheme.text,
            nextTheme.border,
          )}
          style={{ boxShadow: nextTheme.glowShadow }}
        >
          <img src={nextTheme.icon} alt="" className="w-3 h-3" />
          Upgrade to {nextPlan.display}
          <ArrowUpRight className="w-3 h-3" />
        </Link>
      )}
    </div>
  );
};
