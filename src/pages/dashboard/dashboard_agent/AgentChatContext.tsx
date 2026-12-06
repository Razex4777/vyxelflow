/**
 * AgentChatContext — one shared chat brain for the whole dashboard.
 * ─────────────────────────────────────────────────────────────────────────
 * The agent is rendered in two places that SWAP as you navigate: the fullscreen
 * view at /dashboard/agent and the right-hand dock on every other section.
 * If each owned its own `useAgentChat`, switching between them would unmount one
 * loop and mount a fresh one — killing any in-flight turn (the "it stopped when
 * I opened the sidebar" bug).
 *
 * So `useAgentChat` lives HERE, in a provider mounted once at the dashboard
 * layout (above the routes). Both the fullscreen and dock `AgentPanel`s consume
 * the SAME instance, so a streaming turn keeps running seamlessly across every
 * view switch — it only truly restarts on a hard page refresh.
 */

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { useAgentChat } from './hooks/useAgentChat';
import { usePage } from '../../../global/contexts/PageContext';
import { useDirectorAutoRun, useDirectorAutoExport } from './director';
import type { SendMessageOptions } from './types';

type AgentChatContextValue = ReturnType<typeof useAgentChat> & {
  voiceEnabled: boolean;
  toggleVoice: () => void;
  isDirectorRunning: boolean;
};

const AgentChatContext = createContext<AgentChatContextValue | null>(null);

export function AgentChatProvider({ children }: { children: ReactNode }) {
  // Voice mode is an input to useAgentChat, so it lives with the shared instance.
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('dashboard-agent-voice-enabled');
      return saved ? JSON.parse(saved) === true : false;
    } catch {
      localStorage.removeItem('dashboard-agent-voice-enabled');
      return false;
    }
  });

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('dashboard-agent-voice-enabled', JSON.stringify(next));
      return next;
    });
  }, []);

  const chat = useAgentChat({ voiceEnabled });
  const [isDirectorRunning, setIsDirectorRunning] = useState(false);

  // ── Director auto-run (singleton) ──
  // Lives HERE, not in AgentPanel, so the realtime listener and fire-once
  // dedup Set persist across fullscreen ⟷ dock view switches.  Placing it
  // in AgentPanel meant every navigation unmounted the hook, reset firedRef,
  // and risked double-firing a review stamp that hadn't been consumed yet.
  const { selectedPageId, selectedPage } = usePage();
  const isReady = chat.isReady;
  const isBusy = chat.streamingState.status !== 'idle' && chat.streamingState.status !== 'error';
  const sendDirectorMessage = useCallback((options: SendMessageOptions) => {
    chat.sendMessage(options);
  }, [chat.sendMessage]);
  const { cancelDirectorReview, directorActiveRef } = useDirectorAutoRun(selectedPageId, isReady, isBusy, sendDirectorMessage, setIsDirectorRunning);

  // ── Director auto-export (singleton) ──
  // When a Director review finishes (busy→idle edge), auto-generates a PDF
  // from the last assistant message, uploads to Storage, and inserts a row
  // into director_reports — so it shows up in Reports & History live.
  const pageName = selectedPage?.page_name || 'VyxelFlow';
  useDirectorAutoExport({
    pageId: selectedPageId,
    pageName,
    messages: chat.messages,
    isBusy,
    directorActiveRef,
  });

  // ── Wrap stop() so clicking Stop ALSO cancels any pending Director review ──
  // Without this, the DB flag stays set and the realtime subscription re-fires
  // the Director prompt immediately after the user clicks Stop.
  // GUARD: Only cancel Director state when a review is actually active (pending,
  // claiming, or running) — normal chat stops must not touch Director settings.
  const stopWithDirectorCancel = useCallback(() => {
    chat.stop();
    if (directorActiveRef.current) {
      cancelDirectorReview();
      setIsDirectorRunning(false);
    }
  }, [chat.stop, cancelDirectorReview, directorActiveRef]);

  return (
    <AgentChatContext.Provider value={{ ...chat, stop: stopWithDirectorCancel, voiceEnabled, toggleVoice, isDirectorRunning }}>
      {children}
    </AgentChatContext.Provider>
  );
}

export function useAgentChatContext(): AgentChatContextValue {
  const ctx = useContext(AgentChatContext);
  if (!ctx) throw new Error('useAgentChatContext must be used within an AgentChatProvider');
  return ctx;
}

/**
 * Non-throwing variant — returns null when rendered outside the provider.
 * Used by layout chrome (navbar, sidebar badges) that want the shared
 * streaming state (e.g. to pause the Director cadence while the agent streams)
 * without hard-coupling their mount location to the provider.
 */
export function useAgentChatContextOptional(): AgentChatContextValue | null {
  return useContext(AgentChatContext);
}

/** True while the shared dashboard agent is mid-turn (streaming/thinking/tools).
 *  Safe outside the provider (returns false). */
export function useAgentIsBusy(): boolean {
  const ctx = useContext(AgentChatContext);
  if (!ctx) return false;
  const s = ctx.streamingState.status;
  return s !== 'idle' && s !== 'error';
}
