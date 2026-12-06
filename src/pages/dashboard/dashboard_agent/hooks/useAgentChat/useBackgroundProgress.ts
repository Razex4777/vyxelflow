/**
 * useBackgroundProgress — Background task continuity for agent operations
 *
 * Extracted from useAgentChat for modularity. Manages:
 * - Saving agent progress to localStorage when user navigates away
 * - Loading saved progress on mount (within 5-minute freshness window)
 * - Displaying completion/error/in-progress messages from background tasks
 */

import { useRef, useCallback, useEffect } from 'react';
import type { AgentMessage } from '../../types';

export interface BackgroundProgress {
  status: 'running' | 'completed' | 'error';
  message?: string;
  toolsUsed?: string[];
  responseContent?: string;
  timestamp: number;
}

interface UseBackgroundProgressReturn {
  backgroundRunningRef: React.MutableRefObject<boolean>;
  saveBackgroundProgress: (progress: BackgroundProgress) => void;
  loadBackgroundProgress: () => BackgroundProgress | null;
  clearBackgroundProgress: () => void;
}

export function useBackgroundProgress(
  setMessages: (updater: (prev: AgentMessage[]) => AgentMessage[]) => void,
  messages: AgentMessage[]
): UseBackgroundProgressReturn {
  const backgroundRunningRef = useRef(false);
  const backgroundProgressRef = useRef<BackgroundProgress | null>(null);
  const messagesRef = useRef<AgentMessage[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const saveBackgroundProgress = useCallback((progress: BackgroundProgress) => {
    if (typeof window !== 'undefined') {
      backgroundProgressRef.current = progress;
      localStorage.setItem('agent_background_progress', JSON.stringify(progress));
    }
  }, []);

  const loadBackgroundProgress = useCallback((): BackgroundProgress | null => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('agent_background_progress');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          // Only load if less than 5 minutes old
          if (Date.now() - parsed.timestamp < 5 * 60 * 1000) {
            backgroundProgressRef.current = parsed;
            return parsed;
          }
        } catch { /* ignore parse errors */ }
      }
    }
    return null;
  }, []);

  const clearBackgroundProgress = useCallback(() => {
    backgroundProgressRef.current = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('agent_background_progress');
    }
  }, []);

  // Check for background completion on mount
  useEffect(() => {
    const progress = loadBackgroundProgress();
    if (!progress) return;

    // We no longer push fake text messages to the chat (it's redundant and annoying since history syncs).
    // The UI handles loading states properly without inserting fake bubbles.
    clearBackgroundProgress();
  }, []); // Only run once on mount

  return {
    backgroundRunningRef,
    saveBackgroundProgress,
    loadBackgroundProgress,
    clearBackgroundProgress,
  };
}
