/**
 * useAgentChat — Core chat orchestrator
 *
 * Wires together: Gemini streaming, MCP tool execution loop,
 * history persistence, context building, and file uploads.
 * This is the brain of the dashboard AI agent.
 *
 * Sub-hooks:
 * - useAgentProfile  → Auth, profile, token budget
 * - useBackgroundProgress → Background task continuity
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { usePage } from '../../../../../global/contexts/PageContext';
import { useAgentHistory } from '../useAgentHistory';
import { useRouteContext } from '../useRouteContext';
import { useFileUpload } from '../useFileUpload';
import { useVoiceGeneration } from '../useVoiceGeneration';
import { loadMcpTools } from '../../services/mcp-bridge';
import { buildSystemInstruction } from '../../services/context-builder';
import { loadRelevantSkills, loadSkillBySlug, extractSkillSlugFromMessage, discoverAvailableSkills } from '../../services/skill-loader';
import { fetchEnrichedContext } from '../../services/context-fetcher';
import { getCloudflareProxiedUrl } from '../../../../../supabase';
import { warmPowCache, destroyPowWorker } from '../../services/vyxelflow-client/pow-solver';
import { getAuthToken, getKeyId } from '../../services/vyxelflow-client/auth';
import type {
  AgentMessage,
  AgentToolCall,
  ContentBlock,
  MediaAttachment,
  SendMessageOptions,
  UseAgentChatReturn,
  StreamingState,
  GeminiMessage,
  GeminiPart,
  EnrichedContext,
  McpToolDeclaration,
} from '../../types';
import { AGENT_CONFIG } from '../../types';

import { generateId, messagesToGeminiHistory } from './helpers';
import { askUserTool } from './ask-user-tool';
import { spawnSubagentTool } from './spawn-subagent-tool';
import { buildAgentContext } from './build-context';
import { parseStreamError } from './error-parser';
import { runAgenticLoop } from './agentic-loop';
import { useAgentProfile } from './useAgentProfile';
import { useBackgroundProgress } from './useBackgroundProgress';
import { useAgentResume } from './useAgentResume';
import { useSendMessage } from './useSendMessage';
import type { PendingQuestion, PendingApproval, LoopDeps } from './types';

// ═══════════════════════════════════════════════════════════════
// HOOK
// ═══════════════════════════════════════════════════════════════

export function useAgentChat(options?: { voiceEnabled?: boolean }): UseAgentChatReturn {
  const voiceEnabled = options?.voiceEnabled ?? false;

  // ── Model — locked via AGENT_CONFIG (reads VITE_DASHBOARD_AGENT_MODEL env var) ──
  // No localStorage override: the env variable is the single source of truth.
  const [selectedModel, setSelectedModel] = useState<string>(AGENT_CONFIG.model);

  // Setter kept for API compatibility, but effectively a no-op in production.
  // If needed in the future for admin overrides, this can be re-enabled.
  const handleSetModel = useCallback((modelId: string) => {
    setSelectedModel(modelId);
  }, []);

  // ── Streaming state (shared across the hook) ──
  const [streamingState, setStreamingState] = useState<StreamingState>({
    status: 'idle',
    currentText: '',
    activeToolCalls: [],
    agenticDepth: 0,
  });

  // ── Sub-hooks: Auth, Background Progress ──
  const { profileId, profileIdRef, ownerContext, supabase } = useAgentProfile(setStreamingState);

  // Page context
  const { selectedPage, selectedPageId } = usePage();

  // Enriched context (chatbot settings, protocols, analytics, activity)
  const [enrichedContext, setEnrichedContext] = useState<EnrichedContext | null>(null);



  // Sub-hooks
  const history = useAgentHistory({ profileId, pageId: selectedPageId });
  const routeContext = useRouteContext();
  const fileUpload = useFileUpload();
  const voiceGeneration = useVoiceGeneration();

  // Background progress (localStorage persistence)
  const {
    backgroundRunningRef,
    saveBackgroundProgress,
    clearBackgroundProgress,
  } = useBackgroundProgress(history.setMessages, history.messages);

  // Tools cache ref
  const toolsRef = useRef<McpToolDeclaration[]>([]);
  const [mcpToolCount, setMcpToolCount] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const abortedByUIRef = useRef<AbortController | null>(null);

  // ── ask_user loop state — stores everything needed to resume after human answer ──
  const pendingQuestionRef = useRef<PendingQuestion | null>(null);
  const pendingToolApprovalRef = useRef<PendingApproval | null>(null);
  const lastSendRef = useRef(0);

  // ── Load MCP tools when profileId changes ──
  // Note: Tools are also loaded dynamically per-message for lazy loading
  useEffect(() => {
    if (!profileId) return;

    const controller = new AbortController();
    loadMcpTools(profileId, controller.signal).then((tools) => {
      if (!controller.signal.aborted) {
        // Store base tools (will be enhanced with lazy loading per message)
        toolsRef.current = [askUserTool, spawnSubagentTool, ...tools];
        setMcpToolCount(tools.length + 2);
      }
    }).catch(() => { /* handled inside loadMcpTools */ });

    // Don't abort on unmount - tools can keep loading
    // The next profile change will reload anyway
  }, [profileId]);

  // ── Load enriched context when page or profile changes ──
  // Also clear the MCP tool cache so tools (and their security overrides)
  // are reloaded from the correct page's config.
  useEffect(() => {
    if (!selectedPageId || !profileId) {
      setEnrichedContext(null);
      return;
    }

    // Clear stale tool cache — the new page may have different security overrides
    import('../../services/mcp-bridge').then(({ clearToolCache }) => clearToolCache()).catch(() => {});

    let cancelled = false;

    fetchEnrichedContext(selectedPageId, profileId)
      .then((ctx) => {
        if (!cancelled) setEnrichedContext(ctx);
      })
      .catch((err) => {
        console.warn('[useAgentChat] Failed to load enriched context:', err);
        if (!cancelled) setEnrichedContext(null);
      });

    return () => { cancelled = true; };
  }, [selectedPageId, profileId]);


  // ── Build agent context ──
  const buildContext = useCallback(() => {
    return buildAgentContext(ownerContext, selectedPage, routeContext.routeContext, enrichedContext);
  }, [ownerContext, selectedPage, routeContext.routeContext, enrichedContext]);

  // ── Helper: Generate voice and update message ──
  const generateVoiceForMessage = useCallback(async (
    messageId: string,
    textContent: string
  ): Promise<void> => {
    if (!voiceEnabled || !textContent.trim()) return;

    console.log('[useAgentChat] 🎤 Generating voice for message:', messageId);

    try {
      const audioData = await voiceGeneration.generate(textContent);
      if (!audioData) {
        console.warn('[useAgentChat] Voice generation returned null');
        return;
      }

      console.log('[useAgentChat] ✅ Voice generated successfully, updating message');

      // Update UI state with audio
      history.setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, audioBase64: audioData.audioBase64, audioMimeType: audioData.mimeType }
            : m
        )
      );

      // Update persisted message with audio
      const messageToUpdate = history.messages.find((m) => m.id === messageId);
      if (messageToUpdate) {
        const updatedMsg: AgentMessage = {
          ...messageToUpdate,
          audioBase64: audioData.audioBase64,
          audioMimeType: audioData.mimeType,
        };
        history.persistMessage(updatedMsg).catch(() => { });
        console.log('[useAgentChat] 💾 Voice persisted to Supabase');
      }
    } catch (err) {
      console.warn('[useAgentChat] Voice generation failed:', err);
      // Silently fail — message still works without voice
    }
  }, [voiceEnabled, voiceGeneration, history]);

  // ═══════════════════════════════════════════════════════════════
  // SEND MESSAGE — The core function
  // ═══════════════════════════════════════════════════════════════

  const sendMessage = useSendMessage({
    history,
    profileIdRef,
    supabase,
    backgroundRunningRef,
    saveBackgroundProgress,
    clearBackgroundProgress,
    abortRef,
    abortedByUIRef,
    pendingQuestionRef,
    pendingToolApprovalRef,
    lastSendRef,
    voiceEnabled,
    setStreamingState,
    buildContext,
    voiceGeneration,
    fileUpload,
    selectedPageId,
    enrichedContext,
    toolsRef,
    generateVoiceForMessage,
    selectedModel,
  });

  const pushVoiceMessage = useCallback((role: 'user' | 'assistant', text: string) => {
    const msgId = generateId();
    const newMsg: AgentMessage = {
      id: msgId,
      role,
      content: text,
      createdAt: new Date().toISOString(),
    };
    history.setMessages((prev) => [...prev, newMsg]);
    history.persistMessage(newMsg).catch(() => { });
  }, [history.setMessages, history.persistMessage]);

  const stop = useCallback(() => {
    // ── CRITICAL: Store the controller BEFORE abort() so the useSendMessage
    // catch block can identify THIS specific request as user-stopped (vs
    // a page-unload abort which doesn't set the ref).  Using a controller
    // reference instead of a boolean prevents a stale true from a previous
    // request bleeding into the next one.
    abortedByUIRef.current = abortRef.current;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    pendingQuestionRef.current = null;
    setStreamingState((prev) => ({
      ...prev,
      status: 'idle',
    }));
    // Release realtime guard so DB syncs resume
    history.isStreamingRef.current = false;
  }, [history.isStreamingRef]);

  const clearHistory = useCallback(async () => {
    stop();
    await history.clearAll();
  }, [history, stop]);

  // ── Pre-warm PoW cache for DeepSeek (background, zero latency) ──
  // Fetches challenge + solves SHA3-256 in Web Worker BEFORE user sends.
  // When they hit send → cached solution is consumed instantly.
  const VYXELFLOW_BASE_URL = 'https://api-vyxelflow.confirmily-mcp.workers.dev';

  useEffect(() => {
    if (!profileId) return;
    // Only pre-warm for DeepSeek models
    if (!selectedModel.toLowerCase().startsWith('deepseek')) return;

    let cancelled = false;

    (async () => {
      try {
        const [token, keyId] = await Promise.all([getAuthToken(), getKeyId()]);
        if (!cancelled) {
          warmPowCache(VYXELFLOW_BASE_URL, token, keyId);
        }
      } catch {
        // Auth not ready yet — will warm on first send instead
      }
    })();

    return () => { cancelled = true; };
  }, [profileId, selectedModel]);

  // ── Cleanup on unmount ──
  // Abort any in-flight turn so it does NOT keep running as an invisible
  // background loop in the just-unmounted view (fullscreen ⟷ dock). We do NOT
  // set abortedByUIRef, so useSendMessage marks the turn __interrupted
  // (revivable) — whichever view the user opens next auto-resumes it and
  // streams there, with no second ghost loop double-executing tools.
  useEffect(() => {
    return () => {
      destroyPowWorker();
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, []);

  // ── Resume handlers (extracted to useAgentResume) ──
  const { submitHumanAnswer, approveToolCall, rejectToolCall } = useAgentResume({
    history,
    pendingQuestionRef,
    pendingToolApprovalRef,
    profileIdRef,
    toolsRef,
    setStreamingState,
    selectedPageId,
    enrichedContext,
    voiceEnabled,
    generateVoiceForMessage,
    sendMessage,
    selectedModel,
  });

  // ── Debug context (temporary — for ContextDebugPanel) ──
  const [debugContext, setDebugContext] = useState<any>(null);
  useEffect(() => {
    let cancelled = false;
    const ctx = buildContext();
    buildSystemInstruction(ctx).then(({ systemInstruction: sysInstr, availableSkills, enabledSkills }) => {
      if (!cancelled) {
        setDebugContext((prev: any) => ({
          ...prev,
          context: ctx,
          systemInstruction: sysInstr,
          mcpToolCount,
          availableSkills,
          enabledSkills
        }));
      }
    }).catch(() => { /* silent */ });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildContext, mcpToolCount]);

  return {
    messages: history.messages,
    streamingState,
    pushVoiceMessage,
    sendMessage,
    stop,
    submitHumanAnswer,
    approveToolCall,
    rejectToolCall,
    clearHistory,
    isReady: !!profileId && !history.isLoading,
    fileUpload,
    routeContext,
    debugContext,
    mcpTools: toolsRef.current,
    selectedModel,
    setSelectedModel: handleSetModel,
  };
}
