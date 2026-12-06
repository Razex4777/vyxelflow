/**
 * DirectorNavBadge — a tiny live pill that appears on the AI Agent sidebar
 * item when the Director is enabled. Shows the next-review countdown and
 * pulses when a review is actively running.
 *
 * Tooltip uses portal-based SidebarTooltip so it escapes the
 * sidebar's overflow constraints.
 *
 * Razex Xelite — #c5f04a accent, KB design system.
 */

import { useDirectorStatus } from '../dashboard_agent/director';
import { useAgentIsBusy } from '../dashboard_agent/AgentChatContext';
import { usePage } from '@/global/contexts/PageContext';
import { Loader2 } from 'lucide-react';
import { SidebarTooltip } from './SidebarTooltip';

export function DirectorNavBadge() {
  const { selectedPageId } = usePage();
  const agentBusy = useAgentIsBusy();
  const directorStatus = useDirectorStatus(selectedPageId, undefined, agentBusy);

  if (!directorStatus?.enabled) return null;

  // Reviewing — animated spinner dot
  if (directorStatus.running) {
    return (
      <span
        className="group inline-flex items-center gap-1 text-[8px] font-bold px-1.5 py-0.5 rounded-full border relative"
        style={{
          backgroundColor: 'rgba(197, 240, 74, 0.12)',
          borderColor: 'rgba(197, 240, 74, 0.35)',
          color: '#c5f04a',
        }}
      >
        <Loader2 className="w-2 h-2 animate-spin" />
        Live
        <SidebarTooltip position="bottom">Director is currently reviewing the shift</SidebarTooltip>
      </span>
    );
  }

  // Pending review held while the agent streams — running is false and there
  // is no countdown (nextRunLabel is null), so the idle branch would render an
  // empty pill with a "null" tooltip.
  if (!directorStatus.nextRunLabel) {
    return (
      <span
        className="group inline-flex items-center gap-1 text-[8px] font-bold px-1.5 py-0.5 rounded-full border relative"
        style={{
          backgroundColor: 'rgba(197, 240, 74, 0.06)',
          borderColor: 'rgba(197, 240, 74, 0.2)',
          color: 'rgba(197, 240, 74, 0.8)',
        }}
      >
        <span className="w-1 h-1 rounded-full bg-[#c5f04a] animate-pulse" />
        Paused
        <SidebarTooltip position="bottom">{`Director ON · ${directorStatus.label}`}</SidebarTooltip>
      </span>
    );
  }

  // Idle — show next-review countdown
  return (
    <span
      className="group inline-flex items-center gap-1 text-[8px] font-bold px-1.5 py-0.5 rounded-full border relative"
      style={{
        backgroundColor: 'rgba(197, 240, 74, 0.06)',
        borderColor: 'rgba(197, 240, 74, 0.2)',
        color: 'rgba(197, 240, 74, 0.8)',
      }}
    >
      <span className="w-1 h-1 rounded-full bg-[#c5f04a] animate-pulse" />
      {directorStatus.nextRunLabel}
      <SidebarTooltip position="bottom">{`Director ON · Next review ${directorStatus.nextRunLabel}`}</SidebarTooltip>
    </span>
  );
}
