/**
 * AgentPanel — Main agent panel shell (sidebar + fullscreen modes)
 *
 * Wires together useAgentChat with all UI components.
 * Works in both sidebar mode (inside AgentSidebar) and
 * fullscreen mode (inside AgentFullScreen).
 * Fetches user profile (avatar, name) and threads it to message bubbles.
 * Includes voice call support via useLiveCall.
 */

import { useCallback, useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AgentHeader } from './components/AgentHeader';
import { AgentMessages } from './components/AgentMessages';
import { AgentInput } from './components/AgentInput';
import { SmartActionChips } from './components/SmartActionChips';
import { ContextDebugPanel } from './components/ContextDebugPanel';
import { SubagentChatView } from './components/SubagentChatView';
import { useAgentChatContext } from './AgentChatContext';
import { useLiveCall } from './hooks/useLiveCall';
import { supabase } from '../../../supabase/core/client';
import { TokenLimitBanner } from './components/TokenLimitBanner';
import { DirectorMode, useDirectorStatus } from './director';
import { usePage } from '../../../global/contexts/PageContext';
import { usePlanLimits } from '@/services/billing/hooks/usePlanLimits';
import type { SubagentRun } from './types/subagent';

type AgentMode = 'chat' | 'director';

interface AgentPanelProps {
  isOpen: boolean;
  isDesktop: boolean;
  onClose: () => void;
  /** When true, hides expand button and adjusts layout for fullscreen */
  isFullScreen?: boolean;
}

/** Minimal user profile for avatar display */
interface UserProfile {
  avatarUrl: string | null;
  name: string | null;
}

/**
 * Agent Helper Panel
 * - Desktop sidebar: Renders inline content (parent handles the aside wrapper)
 * - Mobile: Renders as slide-over overlay with animation
 * - Fullscreen: Renders as centered content panel
 */
const AgentPanel = ({ isOpen, isDesktop, onClose, isFullScreen }: AgentPanelProps) => {
  // ── Chat ↔ Director mode (Director deep-links via ?mode=director) ──
  const { selectedPageId } = usePage();
  const { planName } = usePlanLimits();
  const location = useLocation();
  const [mode, setMode] = useState<AgentMode>(() => {
    try {
      return new URLSearchParams(window.location.search).get('mode') === 'director' ? 'director' : 'chat';
    } catch { return 'chat'; }
  });

  // Sync mode when the URL ?mode= param changes while mounted (e.g. navigating
  // to /dashboard/agent?mode=director from another section).  Only fires on
  // location.search changes, so user-initiated toggles via setMode are preserved.
  useEffect(() => {
    try {
      const urlMode = new URLSearchParams(location.search).get('mode');
      setMode((prev) => {
        if (urlMode === 'director' && prev !== 'director') return 'director';
        if (urlMode !== 'director' && prev === 'director') return 'chat';
        return prev;
      });
    } catch { /* no-op */ }
  }, [location.search]);

  // ── Shared chat brain (one instance for fullscreen + dock; see AgentChatContext) ──
  const {
    messages,
    streamingState,
    sendMessage,
    stop,
    submitHumanAnswer,
    clearHistory,
    isReady,
    approveToolCall,
    rejectToolCall,
    fileUpload,
    debugContext,
    pushVoiceMessage,
    routeContext,
    mcpTools,
    selectedModel,
    setSelectedModel,
    voiceEnabled,
    toggleVoice,
    isDirectorRunning,
  } = useAgentChatContext();

  // ── Live API Voice Call ──
  const [liveCallState, liveCallActions] = useLiveCall();

  // Debug panel toggle (temporary — localhost only)
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const isLocalhost = typeof window !== 'undefined' && (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '0.0.0.0'
  );

  const isLoading = streamingState.status !== 'idle' && streamingState.status !== 'error';

  // ── Pending Director overrides (unsaved local state from DirectorMode) ──
  // When the user changes interval/enabled in the Director tab but hasn't saved
  // yet, these values override the database snapshot so the header countdown
  // stays accurate in real-time.
  const [directorOverrides, setDirectorOverrides] = useState<{ enabled: boolean; interval: number } | null>(null);
  // Pass isLoading so the "run every" cadence pauses while the agent streams.
  const directorStatus = useDirectorStatus(selectedPageId, directorOverrides ?? undefined, isLoading);

  // ── Subagent view switching (client-side, event-driven) ──
  const [activeSubagent, setActiveSubagent] = useState<SubagentRun | null>(null);

  useEffect(() => {
    const handleFocus = (e: Event) => {
      const subagent = (e as CustomEvent<SubagentRun>).detail;
      setActiveSubagent(subagent);
      // Notify sidebar to switch to SubagentInfoPanel
      window.dispatchEvent(
        new CustomEvent('agent:subagent-focus', { detail: subagent })
      );
    };
    const handleBlur = () => setActiveSubagent(null);

    window.addEventListener('agent:view-subagent', handleFocus);
    window.addEventListener('agent:subagent-blur', handleBlur);
    return () => {
      window.removeEventListener('agent:view-subagent', handleFocus);
      window.removeEventListener('agent:subagent-blur', handleBlur);
    };
  }, []);

  // Keep activeSubagent state in sync with contentBlock patches
  useEffect(() => {
    if (!activeSubagent) return;

    // Find the matching subagent block in messages
    for (const msg of messages) {
      if (!msg.contentBlocks) continue;
      for (const block of msg.contentBlocks) {
        if (block.type === 'subagent' && block.subagent.id === activeSubagent.id) {
          // Only update if actually different to avoid infinite loops
          if (block.subagent !== activeSubagent) {
            setActiveSubagent(block.subagent);
            // Also notify sidebar of updates
            window.dispatchEvent(
              new CustomEvent('agent:subagent-focus', { detail: block.subagent })
            );
          }
          return;
        }
      }
    }
  }, [messages, activeSubagent]);

  const handleBackFromSubagent = useCallback(() => {
    setActiveSubagent(null);
    // Tell sidebar to go back to normal
    window.dispatchEvent(new CustomEvent('agent:subagent-blur'));
  }, []);

  // ── Active subagent count for header badge ──
  const activeSubagentCount = useMemo(() => {
    let count = 0;
    for (const msg of messages) {
      if (!msg.contentBlocks) continue;
      for (const block of msg.contentBlocks) {
        if (block.type === 'subagent') {
          const status = block.subagent.status;
          if (status === 'running' || status === 'pending') count++;
        }
      }
    }
    return count;
  }, [messages]);

  // ── User profile for avatar display ──
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const cached = localStorage.getItem('cache:vyxel_user_profile');
      return cached ? JSON.parse(cached) : { avatarUrl: null, name: null };
    } catch {
      return { avatarUrl: null, name: null };
    }
  });

  useEffect(() => {
    let cancelled = false;

    const loadUserProfile = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) return;

        const meta = user.user_metadata || {};
        const newProfile = {
          avatarUrl: meta.avatar_url || meta.picture || null,
          name: meta.full_name || meta.name || user.email?.split('@')[0] || null,
        };
        setUserProfile(newProfile);
        try {
          localStorage.setItem('cache:vyxel_user_profile', JSON.stringify(newProfile));
        } catch {}
      } catch {
        // Silently fail — avatar will use initials fallback
      }
    };

    loadUserProfile();
    return () => { cancelled = true; };
  }, []);

  // Handle sending a message from the input bar
  const handleSend = useCallback((
    text: string,
    files?: Parameters<typeof sendMessage>[0]['files'],
    options?: { hideUserBubble?: boolean; resumeMessageId?: string },
  ) => {
    return sendMessage({
      text,
      files,
      hideUserBubble: options?.hideUserBubble,
      resumeMessageId: options?.resumeMessageId,
    });
  }, [sendMessage]);

  // Handle clicking a suggestion from the welcome screen
  const handleSuggestionClick = useCallback((text: string) => {
    sendMessage({ text });
  }, [sendMessage]);

  const panelContent = activeSubagent ? (
    <SubagentChatView
      subagent={activeSubagent}
      onBack={handleBackFromSubagent}
      userAvatarUrl={userProfile.avatarUrl}
      userName={userProfile.name}
    />
  ) : (
    <motion.div 
      className="h-full w-full flex flex-col flex-1 min-h-0"
      initial="hidden"
      animate="visible"
      variants={{
        hidden: { opacity: 0 },
        visible: {
          opacity: 1,
          transition: { staggerChildren: 0.1, delayChildren: 0.1 }
        }
      }}
    >
      <motion.div variants={{ hidden: { opacity: 0, y: -20 }, visible: { opacity: 1, y: 0 }}}>
        <AgentHeader
          onClose={onClose}
          onClearHistory={(messages.length > 0 && !isDirectorRunning) ? clearHistory : undefined}
          // `stop` IS stopWithDirectorCancel — the ONLY way to cancel a stuck/
          // active Director run. Must stay wired during Director runs, not hidden.
          onStop={stop}
          status={streamingState.status}
          isFullScreen={isFullScreen}
          onToggleDebug={isLocalhost ? () => setIsDebugOpen((prev) => !prev) : undefined}
          isDebugOpen={isLocalhost ? isDebugOpen : undefined}
          liveCallStatus={liveCallState.status}
          onLiveCallToggle={isDirectorRunning ? undefined : () => {
            if (liveCallState.status === 'idle' || liveCallState.status === 'error') {
              const voiceName = debugContext.context.enriched?.liveVoice || 'Puck';

              // Convert chat history to AI format (last 10 messages for context)
              const chatHistory = messages
                .slice(-10)
                .filter(m => m.role === 'user' || m.role === 'assistant')
                .map(m => ({
                  role: m.role === 'user' ? 'user' as const : 'model' as const,
                  parts: [{ text: m.content }],
                }));

              liveCallActions.startCall({
                systemInstruction: debugContext.systemInstruction,
                voiceName: voiceName,
                onVoiceMessage: pushVoiceMessage,
                chatHistory: chatHistory.length > 0 ? chatHistory : undefined,
                // NOTE: MCP tools are NOT supported in Live API voice mode
                // Tools cause "Operation is not implemented" error and connection closes
                // mcpTools: mcpTools,
              });
            } else {
              liveCallActions.endCall();
            }
          }}
          voiceEnabled={voiceEnabled}
          onToggleVoice={toggleVoice}
          activeSubagentCount={activeSubagentCount}
          mode={mode}
          onModeChange={setMode}
          directorStatus={directorStatus}
        />
      </motion.div>

      {/* Director mode: the supervising-manager surface replaces the chat body. */}
      {mode === 'director' ? (
        <motion.div className="flex flex-col flex-1 min-h-0 overflow-hidden" variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 } }}>
          <DirectorMode pageId={selectedPageId} planName={planName} onPendingChange={setDirectorOverrides} directorStatus={directorStatus} />
        </motion.div>
      ) : /* Live Call Spectrum handles overlay inside AgentInput now */
      isDebugOpen ? (
        <motion.div variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 }}} className="flex-1 overflow-hidden">
          <ContextDebugPanel debugContext={debugContext} activeModel={selectedModel} />
        </motion.div>
      ) : (
        <>
          <motion.div className="flex flex-col flex-1 min-h-0 overflow-hidden" variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 }}}>
            <AgentMessages
              messages={messages}
              streamingState={streamingState}
              onSuggestionClick={handleSuggestionClick}
              userAvatarUrl={userProfile.avatarUrl}
              userName={userProfile.name}
              isReady={isReady}
              stop={stop}
              submitHumanAnswer={submitHumanAnswer}
              onApproveTool={approveToolCall}
              onRejectTool={rejectToolCall}
            />
          </motion.div>
          <motion.div variants={{ hidden: { opacity: 0, scale: 0.95 }, visible: { opacity: 1, scale: 1 }}}>
            <SmartActionChips
              messages={messages}
              status={streamingState.status}
              onSend={handleSuggestionClick}
            />
          </motion.div>

          {streamingState.errorType === 'token_limit_exceeded' && (
            <motion.div className="w-full" variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 }}}>
              <TokenLimitBanner
                used={streamingState.errorMeta?.used as number | undefined}
                limit={streamingState.errorMeta?.limit as number | undefined}
                resetsAt={streamingState.errorMeta?.resetsAt as string | undefined}
              />
            </motion.div>
          )}
          <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 }}}>
            <AgentInput
              onSend={handleSend}
              isLoading={isLoading || !isReady}
              files={fileUpload.files}
              onAddFiles={fileUpload.addFiles}
              onRemoveFile={fileUpload.removeFile}
              onClearFiles={fileUpload.clearFiles}
              isProcessingFiles={fileUpload.isProcessing}
              fileError={fileUpload.error}
              fileInputRef={fileUpload.fileInputRef as React.RefObject<HTMLInputElement>}
              openFilePicker={fileUpload.openFilePicker}
              dragHandlers={fileUpload.dragHandlers}
              isDragOver={fileUpload.isDragOver}
              stop={stop}
              isStreaming={streamingState.status !== 'idle' && streamingState.status !== 'error' && streamingState.status !== 'awaiting_user'}
              liveCallState={liveCallState}
              liveCallActions={liveCallActions}
              disabled={streamingState.errorType === 'token_limit_exceeded' || isDirectorRunning}
              placeholder={isDirectorRunning ? "Director shift audit in progress..." : undefined}
            />
          </motion.div>
        </>
      )}
    </motion.div>
  );

  // Fullscreen mode: always render
  if (isFullScreen) {
    return panelContent;
  }

  // Desktop sidebar: render inline (parent handles aside wrapper)
  if (isDesktop) {
    if (!isOpen) return null;
    return panelContent;
  }

  // Mobile: slide-over overlay with animation
  return (
    <AnimatePresence>
      {isOpen && (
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
            {panelContent}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};

export default AgentPanel;
