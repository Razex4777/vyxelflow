/**
 * Agent Sidebar (Right Panel)
 *
 * Route-aware: when the user is on /dashboard/agent (fullscreen agent),
 * the sidebar switches to a Conversation History Browser instead of
 * duplicating the same AgentPanel chat that's already in the main content.
 */

import { useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '../../../utils/cn';
import { AgentPanel } from '../dashboard_agent';
import { ConversationHistoryBrowser } from '../dashboard_agent/components/ConversationHistoryBrowser';
import { SubagentInfoPanel } from '../dashboard_agent/components/SubagentInfoPanel';
import { CONTENT_GAP } from './constants';
import type { SubagentRun } from '../dashboard_agent/types/subagent';

interface AgentSidebarProps {
  isDesktop: boolean;
  isAgentOpen: boolean;
  agentWidth: number;
  navbarHeight: number;
  isAgentDragging: boolean;
  onAgentDragStart: () => void;
  onClose: () => void;
}

export const AgentSidebar = ({
  isDesktop,
  isAgentOpen,
  agentWidth,
  navbarHeight,
  isAgentDragging,
  onAgentDragStart,
  onClose
}: AgentSidebarProps) => {
  const { pathname } = useLocation();
  const isOnAgentRoute = pathname === '/dashboard/agent';

  // Track which subagent is focused (if any) — driven by custom events from AgentPanel
  const [focusedSubagent, setFocusedSubagent] = useState<SubagentRun | null>(null);

  useEffect(() => {
    const onFocus = (e: Event) => {
      setFocusedSubagent((e as CustomEvent<SubagentRun>).detail);
    };
    const onBlur = () => setFocusedSubagent(null);

    window.addEventListener('agent:subagent-focus', onFocus);
    window.addEventListener('agent:subagent-blur', onBlur);
    return () => {
      window.removeEventListener('agent:subagent-focus', onFocus);
      window.removeEventListener('agent:subagent-blur', onBlur);
    };
  }, []);

  /** Sidebar content: SubagentInfoPanel when viewing a subagent, otherwise normal */
  const sidebarContent = focusedSubagent ? (
    <SubagentInfoPanel
      subagent={focusedSubagent}
      onBack={() => {
        setFocusedSubagent(null);
        // Also tell AgentPanel to go back
        window.dispatchEvent(new CustomEvent('agent:subagent-blur'));
      }}
    />
  ) : isOnAgentRoute ? (
    <ConversationHistoryBrowser onClose={onClose} />
  ) : null;

  if (!isDesktop) {
    // On mobile + agent route: show history browser as slide-over overlay
    if (isOnAgentRoute || focusedSubagent) {
      return (
        <AnimatePresence>
          {isAgentOpen && (
            <>
              <motion.div
                role="presentation"
                tabIndex={-1}
                onClick={onClose}
                className="fixed inset-0 z-[60] bg-black/80"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
              <motion.aside
                className="fixed top-0 right-0 bottom-0 z-[70] w-[90vw] max-w-[450px] bg-gradient-to-b from-[#1d1e26] via-[#15161c] to-[#0a0b0f] border-l border-white/[0.08] rounded-l-2xl"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              >
                {sidebarContent || <ConversationHistoryBrowser onClose={onClose} />}
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      );
    }

    return (
      <AgentPanel
        isOpen={isAgentOpen}
        isDesktop={false}
        onClose={onClose}
      />
    );
  }

  return (
    <aside
      className={cn(
        // z-[55] keeps the assistant dock ABOVE section modals (z-50) so it
        // stays bright/interactive — e.g. the KB "Explain" flow opens the agent
        // over the Scan interview without the modal backdrop dimming it.
        "fixed right-3 z-[55] rounded-2xl overflow-hidden shadow-2xl border border-white/[0.05]",
        "bg-gradient-to-b from-[#18181b] via-[#121214] to-[#09090b]",
        !isAgentDragging && "transition-[width,opacity,transform] duration-300 ease-out"
      )}
      style={{
        top: navbarHeight + CONTENT_GAP,
        bottom: CONTENT_GAP,
        width: agentWidth,
        opacity: isAgentOpen ? 1 : 0,
        pointerEvents: isAgentOpen ? 'auto' : 'none',
        transform: isAgentOpen ? 'translateX(0)' : 'translateX(calc(100% + 20px))',
        willChange: 'width, opacity, transform',
        contain: 'layout style paint',
      }}
    >
      {/* Drag Handle */}
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          onAgentDragStart();
        }}
        className={cn(
          "absolute top-1/2 -translate-y-1/2 left-0 w-3 h-24 cursor-col-resize z-50 group rounded-full",
          "hover:bg-indigo-500/10",
          isAgentDragging && "bg-indigo-500/20"
        )}
        style={{ contain: 'layout' }}
      >
        <div className={cn(
          "absolute top-1/2 -translate-y-1/2 left-0.5 w-1 h-12 rounded-full transition-colors",
          "bg-white/10 group-hover:bg-indigo-500/40",
          isAgentDragging && "bg-indigo-500/70"
        )} />
      </div>

      {/* Route-conditional content */}
      {sidebarContent || (
        isOnAgentRoute ? (
          <ConversationHistoryBrowser onClose={onClose} />
        ) : (
          <AgentPanel
            isOpen={isAgentOpen}
            isDesktop={isDesktop}
            onClose={onClose}
          />
        )
      )}
    </aside>
  );
};
