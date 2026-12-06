/**
 * Agent Sidebar Drag Hook
 * Performance: rAF-throttled mousemove, CSS class for cursor/userSelect
 * Persistence: sidebar state saved to localStorage
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { AGENT_MIN_WIDTH, AGENT_MAX_WIDTH, AGENT_DEFAULT_WIDTH } from '../constants';

const STORAGE_KEY_OPEN = 'vyxel_agent_sidebar_open';
const STORAGE_KEY_WIDTH = 'vyxel_agent_sidebar_width';

/**
 * Agent panel always starts closed on initial load.
 * We no longer auto-restore the open/close state from localStorage —
 * users must explicitly open it.
 * Agent width is persisted and restored on load.
 */
function getStoredAgentState(): boolean {
  return false;
}

function getStoredAgentWidth(): number {
  if (typeof window === 'undefined') return AGENT_DEFAULT_WIDTH;
  try {
    const stored = localStorage.getItem(STORAGE_KEY_WIDTH);
    if (stored) {
      const parsed = parseInt(stored, 10);
      if (!isNaN(parsed) && parsed >= AGENT_MIN_WIDTH && parsed <= AGENT_MAX_WIDTH) {
        return parsed;
      }
    }
  } catch { /* ignore */ }
  return AGENT_DEFAULT_WIDTH;
}

export const useAgentDrag = () => {
  const [isAgentOpen, setIsAgentOpen] = useState<boolean>(() => getStoredAgentState());
  const [agentWidth, setAgentWidth] = useState(getStoredAgentWidth);
  const [isAgentDragging, setIsAgentDragging] = useState(false);
  const rafRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_OPEN, String(isAgentOpen));
    } catch { /* ignore */ }
  }, [isAgentOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_WIDTH, String(agentWidth));
    } catch { /* ignore */ }
  }, [agentWidth]);

  const handleAgentDragStart = useCallback(() => {
    setIsAgentDragging(true);
    document.body.classList.add('is-dragging');
  }, []);

  const handleAgentDragEnd = useCallback(() => {
    setIsAgentDragging(false);
    document.body.classList.remove('is-dragging');
    cancelAnimationFrame(rafRef.current);
  }, []);

  const toggleAgent = useCallback(() => {
    setIsAgentOpen(prev => !prev);
  }, []);

  // Let other surfaces (e.g. Knowledge-Base "Explain") open the shared sidebar.
  useEffect(() => {
    const open = () => setIsAgentOpen(true);
    window.addEventListener('agent:open', open);
    return () => window.removeEventListener('agent:open', open);
  }, []);

  // Global mouse event listeners — rAF-throttled
  useEffect(() => {
    if (isAgentDragging) {
      const handleMouseMove = (e: MouseEvent) => {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          const newWidth = window.innerWidth - e.clientX;
          setAgentWidth(Math.max(AGENT_MIN_WIDTH, Math.min(AGENT_MAX_WIDTH, newWidth)));
        });
      };
      const handleMouseUp = () => handleAgentDragEnd();

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        cancelAnimationFrame(rafRef.current);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        document.body.classList.remove('is-dragging');
      };
    }
  }, [isAgentDragging, handleAgentDragEnd]);

  return {
    isAgentOpen,
    agentWidth,
    isAgentDragging,
    handleAgentDragStart,
    toggleAgent,
    closeAgent: () => setIsAgentOpen(false)
  };
};
