/**
 * PlanGauge.tsx
 * Half-circle speedometer gauge showing remaining subscription days,
 * plan badge pill, and plan theme configuration per tier.
 */

import { cn } from '../../../utils/cn';

import StarterIcon from '../../../assets/plans/starter-icon.svg';
import LiteIcon from '../../../assets/plans/lite-icon.svg';
import ProIcon from '../../../assets/plans/pro-icon.svg';
import BusinessIcon from '../../../assets/plans/business-icon.svg';

/* ------------------------------------------------------------------ */
/*  Plan Theme — colors, icons per plan tier                           */
/* ------------------------------------------------------------------ */

export interface PlanTheme {
  icon: string;
  label: string;
  text: string;
  bg: string;
  border: string;
  arcColor: string;
  needleColor: string;
  dotColor: string;
  glowShadow: string;
}

const PLAN_THEMES: Record<string, PlanTheme> = {
  Starter: {
    icon: StarterIcon,
    label: 'STARTER',
    text: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/25',
    arcColor: '#f59e0b',
    needleColor: '#f59e0b',
    dotColor: 'bg-amber-400',
    glowShadow: '0 0 10px rgba(245,158,11,0.2)',
  },
  Lite: {
    icon: LiteIcon,
    label: 'LITE',
    text: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/25',
    arcColor: '#06b6d4',
    needleColor: '#06b6d4',
    dotColor: 'bg-cyan-400',
    glowShadow: '0 0 10px rgba(6,182,212,0.2)',
  },
  Pro: {
    icon: ProIcon,
    label: 'PRO',
    text: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/25',
    arcColor: '#3b82f6',
    needleColor: '#3b82f6',
    dotColor: 'bg-blue-400',
    glowShadow: '0 0 10px rgba(59,130,246,0.2)',
  },
  Business: {
    icon: BusinessIcon,
    label: 'BUSINESS',
    text: 'text-purple-400',
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/25',
    arcColor: '#a855f7',
    needleColor: '#a855f7',
    dotColor: 'bg-purple-400',
    glowShadow: '0 0 10px rgba(168,85,247,0.2)',
  },
};

/** Resolve plan name (strip "Annual") to a theme config */
export function resolveTheme(planName: string): PlanTheme {
  const base = planName.replace(/\s*Annual$/i, '');
  return PLAN_THEMES[base] || PLAN_THEMES.Starter;
}

/* ------------------------------------------------------------------ */
/*  Speedometer Gauge — SVG half-circle with animated needle           */
/* ------------------------------------------------------------------ */

interface SpeedometerProps {
  /** 0-1 ratio (remaining / total). 1 = full, 0 = expired */
  ratio: number;
  /** Remaining days number displayed inside */
  days: number;
  /** Plan theme for colors */
  theme: PlanTheme;
  /** Is free plan (show infinity instead of gauge) */
  isFree: boolean;
}

const GAUGE_SIZE = 120;
const GAUGE_CX = GAUGE_SIZE / 2;
const GAUGE_CY = 70;
const GAUGE_R = 46;
const STROKE_W = 7;

/** Compute a point on the arc. 0 = left (180deg), 1 = right (0deg) */
function arcPoint(ratio: number): { x: number; y: number } {
  const angle = Math.PI * (1 - ratio);
  return {
    x: GAUGE_CX + GAUGE_R * Math.cos(angle),
    y: GAUGE_CY - GAUGE_R * Math.sin(angle),
  };
}

/** SVG arc path from startRatio to endRatio (0=left, 1=right) */
function arcPath(startRatio: number, endRatio: number): string {
  const s = arcPoint(startRatio);
  const e = arcPoint(endRatio);
  // Our arc is at most 180 degrees (half circle),
  // so the largeArc flag should always be 0.
  const largeArc = 0;
  return `M ${s.x} ${s.y} A ${GAUGE_R} ${GAUGE_R} 0 ${largeArc} 1 ${e.x} ${e.y}`;
}

const TICKS = [0, 0.25, 0.5, 0.75, 1];

export const Speedometer = ({ ratio, days, theme, isFree }: SpeedometerProps) => {
  // Clamp ratio and handle expired state
  const isExpired = !isFree && days <= 0;
  const clampedRatio = isExpired ? 0 : Math.max(0, Math.min(1, ratio));
  // Needle angle: -180 (left) to 0 (right) so it swings in the upper half.
  const needleAngle = -180 + clampedRatio * 180;

  const statusText = isFree
    ? 'Free forever'
    : days <= 0
      ? 'Expired'
      : days === 1
        ? '1 day left'
        : `${days} days left`;

  const statusColor = isFree
    ? 'text-neutral-400'
    : days <= 0
      ? 'text-red-500'
      : days <= 3
        ? 'text-red-400'
        : days <= 7
          ? 'text-amber-400'
          : 'text-neutral-400';

  return (
    <div className="flex flex-col items-center">
      <svg
        width={GAUGE_SIZE}
        height={80}
        viewBox={`0 0 ${GAUGE_SIZE} 80`}
        className="overflow-visible"
      >
        {/* Background arc (track) */}
        <path
          d={arcPath(0, 1)}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={STROKE_W}
          strokeLinecap="round"
        />

        {/* Filled arc (remaining days) */}
        {!isExpired && clampedRatio > 0.005 && (
          <path
            d={arcPath(0, clampedRatio)}
            fill="none"
            stroke={theme.arcColor}
            strokeWidth={STROKE_W}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 4px ${theme.arcColor}50)`,
            }}
          >
            <animate
              attributeName="stroke-dashoffset"
              from={`${Math.PI * GAUGE_R}`}
              to="0"
              dur="0.8s"
              fill="freeze"
            />
          </path>
        )}

        {/* Expired state - red arc */}
        {isExpired && (
          <path
            d={arcPath(0, 1)}
            fill="none"
            stroke="#ef4444"
            strokeWidth={STROKE_W}
            strokeLinecap="round"
            opacity={0.3}
            style={{
              filter: 'drop-shadow(0 0 4px rgba(239,68,68,0.3))',
            }}
          />
        )}

        {/* Tick marks */}
        {TICKS.map((t) => {
          const p = arcPoint(t);
          const inner = {
            x: GAUGE_CX + (GAUGE_R - 12) * Math.cos(Math.PI * (1 - t)),
            y: GAUGE_CY - (GAUGE_R - 12) * Math.sin(Math.PI * (1 - t)),
          };
          return (
            <line
              key={t}
              x1={inner.x}
              y1={inner.y}
              x2={p.x}
              y2={p.y}
              stroke="rgba(255,255,255,0.1)"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          );
        })}

        {/* Needle */}
        {!isFree && !isExpired && (
          <g
            style={{
              transform: `rotate(${needleAngle}deg)`,
              transformOrigin: `${GAUGE_CX}px ${GAUGE_CY}px`,
              transition: 'transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            <line
              x1={GAUGE_CX}
              y1={GAUGE_CY}
              x2={GAUGE_CX + GAUGE_R - 8}
              y2={GAUGE_CY}
              stroke={theme.needleColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              style={{
                filter: `drop-shadow(0 0 3px ${theme.needleColor}80)`,
              }}
            />
            <circle
              cx={GAUGE_CX + GAUGE_R - 8}
              cy={GAUGE_CY}
              r={3.5}
              fill={theme.needleColor}
              style={{
                filter: `drop-shadow(0 0 4px ${theme.needleColor})`,
              }}
            />
          </g>
        )}

        {/* Expired needle - pointing to 0 (left) */}
        {isExpired && (
          <g
            style={{
              transform: 'rotate(180deg)',
              transformOrigin: `${GAUGE_CX}px ${GAUGE_CY}px`,
            }}
          >
            <line
              x1={GAUGE_CX}
              y1={GAUGE_CY}
              x2={GAUGE_CX + GAUGE_R - 8}
              y2={GAUGE_CY}
              stroke="#ef4444"
              strokeWidth={2.5}
              strokeLinecap="round"
              style={{
                filter: 'drop-shadow(0 0 3px rgba(239,68,68,0.5))',
              }}
            />
            <circle
              cx={GAUGE_CX + GAUGE_R - 8}
              cy={GAUGE_CY}
              r={3.5}
              fill="#ef4444"
              style={{
                filter: 'drop-shadow(0 0 4px #ef4444)',
              }}
            />
          </g>
        )}

        {/* Center hub */}
        <circle
          cx={GAUGE_CX}
          cy={GAUGE_CY}
          r={5}
          fill="#1a1b23"
          stroke={isExpired ? 'rgba(239,68,68,0.3)' : 'rgba(255,255,255,0.1)'}
          strokeWidth={1.5}
        />
        <circle
          cx={GAUGE_CX}
          cy={GAUGE_CY}
          r={2.5}
          fill={isFree ? 'rgba(255,255,255,0.15)' : isExpired ? '#ef4444' : theme.needleColor}
        />

        {/* Center label — days number */}
        <text
          x={GAUGE_CX}
          y={GAUGE_CY - 14}
          textAnchor="middle"
          className={cn('font-bold', isExpired ? 'fill-red-500' : 'fill-white')}
          style={{ fontSize: '18px', fontFamily: 'inherit' }}
        >
          {isFree ? '\u221E' : isExpired ? '0' : days}
        </text>
      </svg>

      {/* Status text below gauge */}
      <span className={cn('text-[10px] font-semibold -mt-1', statusColor)}>
        {statusText}
      </span>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Plan Badge — small pill with icon + plan name                      */
/* ------------------------------------------------------------------ */

interface PlanBadgeProps {
  theme: PlanTheme;
  displayName: string;
  isFree: boolean;
}

export const PlanBadge = ({ theme, displayName, isFree }: PlanBadgeProps) => (
  <span
    className={cn(
      'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md',
      'text-[10px] font-extrabold uppercase tracking-widest',
      'border transition-all',
      theme.bg,
      theme.text,
      theme.border
    )}
    style={{ boxShadow: theme.glowShadow }}
  >
    <img src={theme.icon} alt="" className="w-3 h-3" />
    {displayName}
    {!isFree && (
      <span className="relative flex h-1.5 w-1.5 ml-0.5">
        <span
          className={cn(
            'absolute inline-flex h-full w-full rounded-full opacity-50 animate-ping',
            theme.dotColor
          )}
        />
        <span
          className={cn(
            'relative inline-flex rounded-full h-1.5 w-1.5',
            theme.dotColor
          )}
        />
      </span>
    )}
  </span>
);
