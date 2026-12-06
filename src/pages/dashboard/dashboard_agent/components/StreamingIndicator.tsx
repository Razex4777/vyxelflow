/**
 * StreamingIndicator — Animated dot indicator with ShinyText labels
 *
 * Shows a pulsing dot animation when the agent is thinking or calling tools,
 * with status labels using ShinyText effect for visual appeal.
 */

import { motion } from 'framer-motion';
import ShinyText from '../../../../global/components/ui/ShinyText';
import type { AgentStatus, StreamingState } from '../types';

interface StreamingIndicatorProps {
  status: AgentStatus;
  /** Optional full streaming state — unlocks dynamic labels (subagent counts, etc.) */
  streamingState?: StreamingState;
}

interface StatusVisual {
  label: string;
  color: string;
  shineColor: string;
}

const STATUS_CONFIG: Record<AgentStatus, StatusVisual> = {
  idle: { label: '', color: '#b5b5b5', shineColor: '#ffffff' },
  thinking: { label: 'Analyzing your request...', color: '#fbbf24', shineColor: '#fef3c7' },
  loading_skills: { label: 'Loading relevant skills...', color: '#2dd4bf', shineColor: '#ccfbf1' },
  streaming: { label: 'Crafting the response...', color: '#60a5fa', shineColor: '#dbeafe' },
  tool_calling: { label: 'Running tools...', color: '#c084fc', shineColor: '#f3e8ff' },
  hiring_subagents: { label: 'Hiring subagents', color: '#f472b6', shineColor: '#fce7f3' },
  awaiting_subagents: { label: 'Waiting for subagents to finish', color: '#818cf8', shineColor: '#e0e7ff' },
  error: { label: 'Error occurred', color: '#f87171', shineColor: '#fee2e2' },
  awaiting_user: { label: 'Waiting for your answer', color: '#4ade80', shineColor: '#dcfce7' },
  requires_approval: { label: 'Waiting for your action', color: '#fb923c', shineColor: '#fed7aa' },
  requires_setup: { label: 'Connect provider...', color: '#fb923c', shineColor: '#fed7aa' },
  waiting: { label: 'Waiting...', color: '#22d3ee', shineColor: '#cffafe' },
};

/** Build the final label, appending (x/total) when subagent progress is available. */
function resolveLabel(status: AgentStatus, base: string, state?: StreamingState): string {
  if (status !== 'hiring_subagents' && status !== 'awaiting_subagents') return base;
  const progress = state?.subagentProgress;
  if (!progress || progress.total <= 0) return base;
  // Clamp to [0, total] so negative or over-total values never reach the label.
  const current = Math.min(Math.max(progress.completed, 0), progress.total);
  return `${base} (${current}/${progress.total})`;
}

export const StreamingIndicator = ({ status, streamingState }: StreamingIndicatorProps) => {
  if (status === 'idle') return null;

  const config = STATUS_CONFIG[status];
  const label = resolveLabel(status, config.label, streamingState);

  return (
    <motion.div
      initial={{ opacity: 0, y: 4, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.95 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="inline-flex items-center gap-2 align-middle ml-2"
    >
      {/* Sensor Bar Animation */}
      <div className="flex items-center gap-0.5 h-3">
        <motion.div
          animate={{ height: ['4px', '12px', '4px'] }}
          transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut' }}
          className="w-1 rounded-full"
          style={{ backgroundColor: config.color }}
        />
        <motion.div
          animate={{ height: ['8px', '4px', '8px'] }}
          transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
          className="w-1 rounded-full"
          style={{ backgroundColor: config.color }}
        />
        <motion.div
          animate={{ height: ['4px', '10px', '4px'] }}
          transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
          className="w-1 rounded-full"
          style={{ backgroundColor: config.color }}
        />
      </div>

      {/* ShinyText label */}
      <ShinyText
        text={label}
        speed={1.5}
        color={config.color}
        shineColor={config.shineColor}
        className="text-xs font-medium tracking-wide"
      />
    </motion.div>
  );
};
