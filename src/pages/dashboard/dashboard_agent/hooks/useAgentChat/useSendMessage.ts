import { useCallback } from 'react';
import { getCloudflareProxiedUrl } from '../../../../../supabase';
import { loadMcpTools } from '../../services/mcp-bridge';
import { buildSystemInstruction } from '../../services/context-builder';
import { loadRelevantSkills, loadSkillBySlug, extractSkillSlugFromMessage, discoverAvailableSkills } from '../../services/skill-loader';
import { askUserTool } from './ask-user-tool';
import { spawnSubagentTool } from './spawn-subagent-tool';
import { parseStreamError } from './error-parser';
import { runAgenticLoop } from './agentic-loop';
import { lastStreamDiagnostics } from '../../services/vyxelflow-client';
import { createDraft } from '../../services/draft-persister';
import { messagesToGeminiHistory, generateId } from './helpers';
import type { 
  AgentMessage, 
  AgentToolCall, 
  ContentBlock, 
  MediaAttachment, 
  SendMessageOptions, 
  StreamingState, 
  GeminiPart, 
  EnrichedContext, 
  McpToolDeclaration 
} from '../../types';
import { AGENT_CONFIG } from '../../types';
import type { PendingQuestion, PendingApproval, LoopDeps } from './types';
import { useAgentHistory } from '../useAgentHistory';
import { useFileUpload } from '../useFileUpload';
import { useVoiceGeneration } from '../useVoiceGeneration';

export interface UseSendMessageDeps {
  history: ReturnType<typeof useAgentHistory>;
  profileIdRef: React.MutableRefObject<string | null>;
  supabase: any; // supabase client from profile
  backgroundRunningRef: React.MutableRefObject<boolean>;
  saveBackgroundProgress: (progress: any) => void;
  clearBackgroundProgress: () => void;
  abortRef: React.MutableRefObject<AbortController | null>;
  abortedByUIRef: React.MutableRefObject<AbortController | null>;
  pendingQuestionRef: React.MutableRefObject<PendingQuestion | null>;
  pendingToolApprovalRef: React.MutableRefObject<PendingApproval | null>;
  lastSendRef: React.MutableRefObject<number>;
  voiceEnabled: boolean;
  setStreamingState: React.Dispatch<React.SetStateAction<StreamingState>>;
  buildContext: () => any;
  voiceGeneration: ReturnType<typeof useVoiceGeneration>;
  fileUpload: ReturnType<typeof useFileUpload>;
  selectedPageId: string | null;
  enrichedContext: EnrichedContext | null;
  toolsRef: React.MutableRefObject<McpToolDeclaration[]>;
  generateVoiceForMessage: (messageId: string, text: string) => Promise<void>;
  selectedModel: string;
}

export function useSendMessage(deps: UseSendMessageDeps) {
  const {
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
    fileUpload,
    selectedPageId,
    enrichedContext,
    toolsRef,
    generateVoiceForMessage,
    selectedModel,
  } = deps;

  return useCallback(async (options: SendMessageOptions): Promise<boolean> => {
    let { text } = options;
    const { files, hideInUI, hideUserBubble } = options;
    if (!text.trim() && (!files || files.length === 0)) return false;

    // Rate limiting
    const now = Date.now();
    if (now - lastSendRef.current < AGENT_CONFIG.rateLimitMs) return false;
    lastSendRef.current = now;

    const t0 = performance.now();
    console.log(`[TIMING] 🚀 sendMessage started at ${new Date().toISOString()}`);

    const pid = profileIdRef.current;
    if (!pid) {
      console.error('[useAgentChat] Cannot send — no profileId');
      return false;
    }

    backgroundRunningRef.current = true;
    saveBackgroundProgress({ status: 'running', message: 'Processing...', timestamp: Date.now() });

    if (abortRef.current) {
      abortedByUIRef.current = abortRef.current;
      abortRef.current.abort();
      abortRef.current = null;
    }

    const mediaAttachments: MediaAttachment[] = [];
    const publicUrlLines: string[] = [];
    const isBrowser = typeof window !== 'undefined';

    if (isBrowser && files && files.length > 0) {
      for (const f of files) {
        if (f.mimeType.startsWith('audio/')) continue;
        const attachment: MediaAttachment = {
          url: f.base64 ? `data:${f.mimeType};base64,${f.base64}` : f.previewUrl,
          mimeType: f.mimeType,
          fileName: f.file.name,
          fileType: f.type,
        };

        try {
          if (supabase) {
            const timestamp = Date.now();
            const safeName = f.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
            const storagePath = `${pid}/${timestamp}_${safeName}`;
            const { error: uploadError } = await supabase.storage
              .from('agent-uploads')
              .upload(storagePath, f.file, { contentType: f.mimeType, upsert: false });

            if (!uploadError) {
              const { data: urlData } = supabase.storage.from('agent-uploads').getPublicUrl(storagePath);
              if (urlData?.publicUrl) {
                const proxiedUrl = getCloudflareProxiedUrl(urlData.publicUrl) || urlData.publicUrl;
                attachment.publicUrl = proxiedUrl;
                publicUrlLines.push(`[Attached ${f.type}: ${f.file.name}](${proxiedUrl})`);
              }
            } else {
              console.warn('[useAgentChat] Storage upload failed:', uploadError.message);
            }
          }
        } catch (err) {
          console.warn('[useAgentChat] Storage upload error:', err);
        }
        mediaAttachments.push(attachment);
      }
    }

    const earlySkillSlug = extractSkillSlugFromMessage(text);
    let uiText = text;
    let earlySkillName = earlySkillSlug;

    if (earlySkillSlug) {
      uiText = uiText.replace(/^\[skill:\s*[^\]]+\]\s*/, '').replace(/^\/[a-zA-Z0-9_-]+\s*/, '');
      try {
        const { availableSkills } = await discoverAvailableSkills('dashboard_agent');
        const skillMeta = availableSkills.find(s => s.slug === earlySkillSlug);
        if (skillMeta && skillMeta.name) {
          earlySkillName = skillMeta.name;
        }
      } catch (err) {}
    }

    const isVoiceMessage = text.startsWith('[User_VOICE]');

    if (isVoiceMessage && files && files.length > 0) {
      const vf = files[0];
      if (vf.base64 && vf.mimeType.startsWith('audio/')) {
        mediaAttachments.push({
          url: `data:${vf.mimeType};base64,${vf.base64}`,
          mimeType: vf.mimeType,
          fileName: vf.file.name,
          fileType: 'audio' as any,
        });
      }
    }

    const userMessage: AgentMessage = {
      id: generateId(),
      role: 'user',
      content: isVoiceMessage ? '' : uiText.trim() === '' && earlySkillName ? `(Using skill: ${earlySkillName})` : uiText,
      mediaAttachments: mediaAttachments.length > 0 ? mediaAttachments : undefined,
      skillsUsed: earlySkillName ? [{ name: earlySkillName, content: '' }] : undefined,
      metadata: options.metadata,
      createdAt: new Date().toISOString(),
    };

    if (!hideInUI && !hideUserBubble) {
      history.setMessages((prev) => [...prev, userMessage]);
      history.isStreamingRef.current = true;
      history.persistMessage(userMessage).catch(() => { });
    } else {
      history.isStreamingRef.current = true;
    }

    // Resume path: the turn is being continued now, so settle the interrupted
    // banner on the specific message being resumed — otherwise the amber
    // "Stopped early" card keeps offering Resume under a message that's
    // actively being finished. Scope to options.resumeMessageId so we don't
    // clear __interrupted on unrelated messages.
    if (hideUserBubble && options.resumeMessageId) {
      const resumeMsg = history.messagesRef.current.find(
        (m) => m.id === options.resumeMessageId && m.metadata?.__interrupted === true,
      );
      if (resumeMsg) {
        const clearedMeta = { ...(resumeMsg.metadata ?? {}), __interrupted: false };
        history.setMessages((prev) => prev.map((m) =>
          m.id === options.resumeMessageId
            ? { ...m, metadata: clearedMeta }
            : m,
        ));
        history.persistMessage({
          ...resumeMsg,
          metadata: clearedMeta,
        }).catch(() => { });
      }
    }

    if (files && files.length > 0) fileUpload.clearFiles();

    // ── Resume-in-place ──
    // When resuming an interrupted turn, we DON'T create a new assistant
    // bubble. We reuse the interrupted message: keep its existing
    // contentBlocks (settled tool cards, partial text) and let the agentic
    // loop append new blocks to the SAME card — visually the message just
    // continues streaming where it stopped.
    const resumeTarget = options.resumeMessageId
      ? history.messagesRef.current.find(
          (m) => m.id === options.resumeMessageId && m.role === 'assistant',
        )
      : undefined;

    const initialContentBlocks: ContentBlock[] = resumeTarget?.contentBlocks
      ? [...resumeTarget.contentBlocks]
      : [];
    const assistantId = resumeTarget ? resumeTarget.id : generateId();
    const assistantMessage: AgentMessage = resumeTarget
      ? {
          ...resumeTarget,
          isStreaming: true,
          contentBlocks: initialContentBlocks,
          metadata: { ...(resumeTarget.metadata ?? {}), __interrupted: false },
        }
      : {
          id: assistantId, role: 'assistant', content: '', createdAt: new Date().toISOString(),
          isStreaming: true, contentBlocks: initialContentBlocks, metadata: options.metadata,
        };

    // Capture the cleared metadata so it can be carried through ALL later
    // persist paths (persistMsg, partialPersist, errorPersist). Without this,
    // each final upsert builds a row with metadata: {} and the early
    // __interrupted: false write is lost — causing the message to flash as
    // "interrupted" on reload until reconcileInterruptedMessages re-checks
    // tool statuses. For non-resume sends this is undefined (no-op).
    const resumeMetadata = assistantMessage.metadata;

    if (!hideInUI) {
      if (resumeTarget) {
        history.setMessages((prev) => prev.map((m) => (m.id === assistantId ? assistantMessage : m)));
      } else {
        history.setMessages((prev) => [...prev, assistantMessage]);
      }
    }

    // ── Crash-safe draft persister ──
    // Spins up localStorage + Supabase mirror writes during streaming so a
    // refresh / tab close / network drop doesn't lose the assistant turn.
    // We `update` it from inside the loop (via syncMessage / onChunk) and
    // either `finalize` it on success or `abort` it on cancel.
    const draft = createDraft({
      message: assistantMessage,
      profileId: pid,
      pageId: selectedPageId,
    });

    setStreamingState({ status: 'thinking', currentText: '', activeToolCalls: [], agenticDepth: 0 });

    const context = buildContext();
    const { systemInstruction, availableSkills } = await buildSystemInstruction(context);

    let dynamicSkillContext = '';
    let activeSkills: { name: string; content: string; description?: string }[] = [];
    const explicitSkillSlug = extractSkillSlugFromMessage(text, availableSkills);

    if (explicitSkillSlug) {
      const skillResult = await loadSkillBySlug(explicitSkillSlug, availableSkills);
      dynamicSkillContext = skillResult.context;
      activeSkills = skillResult.skills || [];
      text = text.replace(/^\[skill:\s*[^\]]+\]\s*/, '').replace(/^\/[a-zA-Z0-9_-]+\s*/, '');
    } else {
      const recentlyUsedSkillNames = new Set<string>();
      for (const msg of history.messagesRef.current) {
        if (msg.role === 'assistant' && msg.skillsUsed) {
          for (const skill of msg.skillsUsed) recentlyUsedSkillNames.add(typeof skill === 'string' ? skill : skill.name);
        }
      }
      const newAvailableSkills = availableSkills.filter(s => !recentlyUsedSkillNames.has(s.name));

      if (newAvailableSkills.length > 0) {
        setStreamingState({ status: 'loading_skills', currentText: '', activeToolCalls: [], agenticDepth: 0 });
        try {
          const skillResult = await loadRelevantSkills(text, newAvailableSkills);
          dynamicSkillContext = skillResult.context;
          activeSkills = skillResult.skills || [];
        } catch (skillErr) {}
        setStreamingState({ status: 'thinking', currentText: '', activeToolCalls: [], agenticDepth: 0 });
      }
    }

    const geminiHistory = messagesToGeminiHistory([...history.messagesRef.current]);
    const currentParts: GeminiPart[] = [];

    if (files && files.length > 0) {
      for (const file of files) {
        if (file.base64) currentParts.push({ inlineData: { mimeType: file.mimeType, data: file.base64 } });
      }
    }

    let modelText = text;
    if (publicUrlLines.length > 0) {
      modelText += modelText ? `\n\n[System Note: User attached files:\n${publicUrlLines.join('\n')}]` : `[System Note: User attached files:\n${publicUrlLines.join('\n')}]`;
    }

    // ── PRE-FLIGHT: Audio transcription for non-Gemini models ──
    // DeepSeek cannot process audio natively. When the user sends a voice message
    // to a non-Gemini model, we transcribe it via Gemini first and inject the
    // transcription text, replacing the raw audio inlineData part.
    const isNonGeminiModel = !selectedModel.toLowerCase().startsWith('gemini');
    if (isNonGeminiModel && isVoiceMessage) {
      const { transcribeVoiceMessage } = await import('../../services/voice-transcription');
      
      // Find audio parts in currentParts
      const audioPartIndex = currentParts.findIndex(
        (p) => p.inlineData && p.inlineData.mimeType?.startsWith('audio/')
      );
      
      if (audioPartIndex !== -1) {
        const audioPart = currentParts[audioPartIndex];
        const audioData = audioPart.inlineData!;
        
        console.log(`[useSendMessage] 🎙️ Non-Gemini model (${selectedModel}) — transcribing voice message...`);
        setStreamingState({ status: 'thinking', currentText: 'Transcribing voice message...', activeToolCalls: [], agenticDepth: 0 });
        
        const transcription = await transcribeVoiceMessage(audioData.data, audioData.mimeType);
        
        if (transcription) {
          // Replace audio inlineData with transcription text
          currentParts.splice(audioPartIndex, 1);
          // Replace the [User_VOICE] prefix in modelText with the actual transcription
          modelText = modelText.replace(
            /^\[User_VOICE\]\s*/,
            ''
          );
          modelText = `[Voice Message Transcription]: "${transcription}"${modelText ? `\n\n${modelText}` : ''}`;
          console.log(`[useSendMessage] ✅ Audio transcribed for ${selectedModel}: "${transcription.slice(0, 80)}..."`);
        } else {
          // Transcription failed — still remove the audio data (DeepSeek will crash on it)
          currentParts.splice(audioPartIndex, 1);
          modelText = modelText.replace(/^\[User_VOICE\]\s*/, '');
          modelText = `[Voice Message — transcription unavailable]${modelText ? `\n\n${modelText}` : ''}`;
          console.warn(`[useSendMessage] ⚠️ Audio transcription failed for ${selectedModel}`);
        }
      }
    }

    if (dynamicSkillContext) currentParts.push({ text: `[System Context — Dynamically Loaded Skills]\n${dynamicSkillContext}` });
    if (modelText.trim()) currentParts.push({ text: modelText });

    const lazyLoadController = new AbortController();
    abortRef.current = lazyLoadController;
    try {
      const lazyTools = await loadMcpTools(profileIdRef.current, lazyLoadController.signal, 'dashboard', {
        // ALL built-in tools (vyxel_*) are always injected — no lazy loading, no filtering.
        // Only external MCP tools (Gmail, Stripe, etc.) are AI-selected per message
        // to save tokens by not sending their schemas to the model on every request.
        autoSelect: true,
        userMessage: text,
        includeAllBuiltins: true,
        pageId: selectedPageId || undefined,
      });
      if (lazyTools && lazyTools.length > 0) {
        toolsRef.current = [askUserTool, spawnSubagentTool, ...lazyTools];
      }
    } catch (err) {}

    const controller = new AbortController();
    abortRef.current = controller;
    // ── If the user clicked stop during lazy-tool-load, respect that.
    // The lazyLoadController above was aborted by stop(), but we just
    // reassigned abortRef to a brand-new controller — so carry the abort
    // forward to the new one before we start the stream.
    // CRITICAL: Also re-associate abortedByUIRef so the catch block's
    // userStopped check (abortedByUIRef.current === controller) still
    // resolves to true.  Without this, a stop during loadMcpTools would
    // be misclassified as an unmount abort (__interrupted instead of
    // __stoppedByUser), causing auto-resume to revive a deliberately
    // cancelled turn.
    if (lazyLoadController.signal.aborted) {
      controller.abort();
      if (abortedByUIRef.current === lazyLoadController) {
        abortedByUIRef.current = controller;
      }
    }
    history.isStreamingRef.current = true;
    const responseStartTime = performance.now();

    const allToolsUsed: string[] = [];
    // CRITICAL: Reuse the SAME contentBlocks array that was attached to the
    // assistant message shell (line 194). If we create a new array here, the
    // agentic loop pushes updates into a disconnected reference and the UI
    // never sees streaming text or tool cards until the loop finishes.
    const contentBlocks = initialContentBlocks;
    const allSkillsUsed = [...activeSkills];

    // NOTE: We deliberately DO NOT attach skillsUsed to the message during
    // streaming. The badge row is meant to be a post-completion summary —
    // showing it mid-stream pollutes the "Analyzing…" / "Crafting…" phase
    // with chips that look like a finalised result. The final setMessages
    // call (after the loop returns) attaches skillsUsed alongside isStreaming:false.

    const loopDeps: LoopDeps = {
      assistantId, contentBlocks, allToolsUsed, systemInstruction, controller, profileId: pid,
      tools: toolsRef, passSignalToToolExec: true, setStreamingState, setMessages: history.setMessages,
      persistMessage: history.persistMessage, pendingQuestionRef, pendingToolApprovalRef,
      pageId: selectedPageId, temperature: enrichedContext?.customPrompt?.temperature,
      model: selectedModel,
      draftUpdate: draft.update,
    };

    try {
      await runAgenticLoop(loopDeps, [...geminiHistory], currentParts, 0);

      // ── CRITICAL: Even if runAgenticLoop returned normally, honor an abort
      // that happened between the last stream chunk and here. Without this,
      // a stop click right at the tail of a stream would still persist the
      // partial result and fire voice generation.
      if (controller.signal.aborted) {
        console.log('[useSendMessage] ⏹️ Aborted post-loop — skipping finalization');
        history.setMessages((prev) => prev.map((m) =>
          m.id === assistantId ? { ...m, isStreaming: false } : m
        ));
        setStreamingState({ status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 });
        history.isStreamingRef.current = false;
        if (abortedByUIRef.current === controller) abortedByUIRef.current = null;
        clearBackgroundProgress();
        // Stop draft writes; the partial content already lives in
        // localStorage and Supabase (as a __draft row) — the user will
        // still see it on reload.
        draft.abort();
        return true;
      }

      // Loop paused for human-in-the-loop (ask_user) — skip finalization
      if (pendingQuestionRef.current) {
        // Don't finalize the draft — the message will be resumed and
        // updated again. Stop the timers so the running interval doesn't
        // re-write a stale __draft row over the answered question state.
        draft.abort();
        return true;
      }
      // Loop paused for tool approval or provider OAuth setup — skip finalization
      if (pendingToolApprovalRef.current) {
        draft.abort();
        return true;
      }

      const textBlocks = contentBlocks.filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text');
      const flatToolCalls = contentBlocks.filter((b): b is ContentBlock & { type: 'tool_group' } => b.type === 'tool_group').flatMap((b) => b.toolCalls);

      let finalContent: string;
      if (textBlocks.length > 0) {
        finalContent = textBlocks.map((b) => b.text).join('\n\n');
      } else {
        // ── DEBUG DUMP: Capture full diagnostic state when response is empty ──
        // Full diagnostics go to console ONLY (may contain sensitive data)
        const fullDebugInfo = {
          timestamp: new Date().toISOString(),
          model: selectedModel ?? 'unknown',
          toolsLoaded: toolsRef.current?.length ?? 0,
          toolNames: (toolsRef.current ?? []).slice(0, 10).map(t => t.name),
          contentBlocksCount: contentBlocks.length,
          contentBlockTypes: contentBlocks.map(b => b.type),
          historyLength: geminiHistory.length,
          currentPartsCount: currentParts.length,
          signalAborted: controller.signal.aborted,
          systemInstructionLength: systemInstruction?.length ?? 0,
          allToolsUsed,
          temperature: enrichedContext?.customPrompt?.temperature ?? 'default',
          selectedPageId: selectedPageId ?? 'none',
          profileId: pid,
          stream: lastStreamDiagnostics ?? 'NO_STREAM_DATA',
        };
        console.error('[DEBUG-DUMP] Empty response — full diagnostic:', fullDebugInfo);

        // SECURITY: Sanitized version for the user (no PII, no raw stream data)
        const safeDebugInfo = {
          timestamp: fullDebugInfo.timestamp,
          model: fullDebugInfo.model,
          toolsLoaded: fullDebugInfo.toolsLoaded,
          contentBlocksCount: fullDebugInfo.contentBlocksCount,
          historyLength: fullDebugInfo.historyLength,
          signalAborted: fullDebugInfo.signalAborted,
          allToolsUsed,
          stream: lastStreamDiagnostics ? {
            httpStatus: lastStreamDiagnostics.httpStatus,
            chunkCount: lastStreamDiagnostics.chunkCount,
            totalChars: lastStreamDiagnostics.totalChars,
            totalToolCalls: lastStreamDiagnostics.totalToolCalls,
            totalMs: lastStreamDiagnostics.totalMs,
            error: lastStreamDiagnostics.error,
          } : 'NO_STREAM_DATA',
        };
        const debugBlock = [
          '⚠️ **Empty response from model** — Debug info (check browser console for full details):',
          '',
          '```json',
          JSON.stringify(safeDebugInfo, null, 2),
          '```',
        ].join('\n');
        // Inject as a text content block so the MessageBubble renders it
        contentBlocks.push({ type: 'text', text: debugBlock });
        finalContent = debugBlock;
      }


      const responseDurationMs = Math.round(performance.now() - responseStartTime);
      history.setMessages((prev) => prev.map((m) => m.id === assistantId ? {
        ...m, content: finalContent, contentBlocks: [...contentBlocks], toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined,
        isStreaming: false, toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined, skillsUsed: allSkillsUsed.length > 0 ? allSkillsUsed : undefined,
        responseDurationMs,
      } : m));

      const persistMsg: AgentMessage = {
        id: assistantId, role: 'assistant', content: finalContent, toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined,
        skillsUsed: allSkillsUsed.length > 0 ? allSkillsUsed : undefined, toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined,
        contentBlocks: contentBlocks.length > 0 ? [...contentBlocks] : undefined, createdAt: new Date().toISOString(),
        responseDurationMs,
        metadata: resumeMetadata,
      };

      // Await persist before unlocking realtime reloads — prevents the
      // DB-sync reload from clobbering local state with incomplete data.
      setStreamingState({ status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 });
      await history.persistMessage(persistMsg).catch(() => { });
      // Final clean row is in DB — stop draft timers and clear the
      // localStorage draft slot. The cache key still reflects the message
      // because persistMessage wrote it.
      await draft.finalize();
      history.isStreamingRef.current = false;

      if (voiceEnabled) generateVoiceForMessage(assistantId, finalContent).catch(() => { });

      saveBackgroundProgress({
        status: 'completed', message: 'Task completed!', toolsUsed: allToolsUsed,
        responseContent: finalContent, timestamp: Date.now()
      });
      backgroundRunningRef.current = false;

    } catch (err) {
      backgroundRunningRef.current = false;
      saveBackgroundProgress({ status: 'error', message: err instanceof Error ? err.message : 'Unknown error', timestamp: Date.now() });

      if (err instanceof Error && err.name === 'AbortError') {
        // ── User-initiated stop OR page-unload: DO NOT persist a partial
        // "final result", DO NOT fire TTS. Just freeze the message with its
        // current partial content (isStreaming=false) so the user sees
        // exactly what was streamed up to the moment they clicked stop.
        const partialContent = contentBlocks
          .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
          .map((b) => b.text).join('\n\n') || '';
        const cancelledToolCalls = contentBlocks
          .filter((b): b is ContentBlock & { type: 'tool_group' } => b.type === 'tool_group')
          .flatMap((b) => b.toolCalls)
          .map((tc) => tc.status === 'running'
            ? { ...tc, status: 'error', result: 'Cancelled by user', completedAt: Date.now() } as AgentToolCall
            : tc);

        // Distinguish a deliberate user Stop from a navigation/unmount abort:
        //  • user stop  → __stoppedByUser: auto-resume must NEVER revive it.
        //  • unmount     → __interrupted: the remounted chat auto-continues it.
        // stop() stores the controller reference before abort(); the unmount
        // cleanup aborts WITHOUT storing it, so comparing against this
        // request's controller cleanly tells the two apart — and a stale ref
        // from a previous request can never match the current controller.
        const userStopped = abortedByUIRef.current === controller;
        const stoppedMeta = userStopped
          ? { ...(resumeMetadata ?? {}), __stoppedByUser: true }
          : { ...(resumeMetadata ?? {}), __interrupted: true };

        history.setMessages((prev) => prev.map((m) => m.id === assistantId ? {
          ...m,
          content: partialContent,
          contentBlocks: [...contentBlocks],
          toolCalls: cancelledToolCalls.length > 0 ? cancelledToolCalls : undefined,
          isStreaming: false,
          toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined,
          skillsUsed: allSkillsUsed.length > 0 ? allSkillsUsed : undefined,
          metadata: stoppedMeta,
        } : m));

        // Persist the partial content as a clean, non-draft row so the
        // user sees what was generated up to the stop point on reload.
        // We re-use the same id so the upsert overwrites any prior draft
        // row, and we don't carry __draft in metadata.
        if (partialContent || cancelledToolCalls.length > 0) {
          const partialPersist: AgentMessage = {
            id: assistantId,
            role: 'assistant',
            content: partialContent,
            contentBlocks: contentBlocks.length > 0 ? [...contentBlocks] : undefined,
            toolCalls: cancelledToolCalls.length > 0 ? cancelledToolCalls : undefined,
            toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined,
            skillsUsed: allSkillsUsed.length > 0 ? allSkillsUsed : undefined,
            createdAt: new Date().toISOString(),
            metadata: stoppedMeta,
          };
          await history.persistMessage(partialPersist).catch(() => { });
        }
        await draft.finalize();

        setStreamingState({ status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 });
        history.isStreamingRef.current = false;
        clearBackgroundProgress();
        if (abortedByUIRef.current === controller) abortedByUIRef.current = null;
        return true;
      }

      console.error('[useAgentChat] Fatal error:', err);
      const { errorType, errorMeta, userFacingMessage } = parseStreamError(err);
      if (errorType !== 'rate_limited') contentBlocks.push({ type: 'text', text: `\n\n**Error**: ${userFacingMessage}` });
      const errorFinalContent = contentBlocks.filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text').map((b) => b.text).join('\n\n');

      history.setMessages((prev) => prev.map((m) => m.id === assistantId ? { ...m, content: errorFinalContent, contentBlocks: [...contentBlocks], isStreaming: false } : m));
      setStreamingState({ status: 'error', currentText: '', activeToolCalls: [], agenticDepth: 0, errorType, errorMeta });

      // Persist whatever we got + the error message as a clean row so
      // the conversation history shows the failure on reload instead of
      // an orphaned __draft.
      if (errorFinalContent) {
        const errorPersist: AgentMessage = {
          id: assistantId,
          role: 'assistant',
          content: errorFinalContent,
          contentBlocks: contentBlocks.length > 0 ? [...contentBlocks] : undefined,
          toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined,
          skillsUsed: allSkillsUsed.length > 0 ? allSkillsUsed : undefined,
          createdAt: new Date().toISOString(),
          metadata: resumeMetadata,
        };
        await history.persistMessage(errorPersist).catch(() => { });
      }
      await draft.finalize();

      if (errorType === 'generic' || errorType === 'rate_limited') {
        setTimeout(() => setStreamingState((prev) => prev.status === 'error' ? { ...prev, status: 'idle', errorType: undefined, errorMeta: undefined } : prev), 5000);
      }
      history.isStreamingRef.current = false;
    } finally {
      // ── SAFETY NET: Guarantee state never gets stuck in an active status ──
      // If we reach here and the state is still 'streaming', 'thinking', or
      // 'tool_calling' (but NOT legitimately paused for user interaction),
      // force-reset to 'idle'. This catches any unhandled exit path that
      // bypasses the normal finalization.
      setStreamingState((prev) => {
        const activeStatuses = new Set(['streaming', 'thinking', 'tool_calling', 'hiring_subagents', 'awaiting_subagents']);
        const pausedStatuses = new Set(['awaiting_user', 'requires_approval', 'requires_setup']);
        if (activeStatuses.has(prev.status) && !pendingQuestionRef.current && !pendingToolApprovalRef.current) {
          console.warn(`[useSendMessage] ⚠️ Safety net triggered — forcing idle from '${prev.status}'`);
          history.isStreamingRef.current = false;
          backgroundRunningRef.current = false;
          return { status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 };
        }
        // Don't touch legitimately paused or already-idle/error states
        return prev;
      });
    }
    return true;
  }, [
    history, profileIdRef, supabase, backgroundRunningRef, saveBackgroundProgress, clearBackgroundProgress,
    abortRef, abortedByUIRef, pendingQuestionRef, pendingToolApprovalRef, lastSendRef, voiceEnabled,
    setStreamingState, buildContext, fileUpload, selectedPageId, enrichedContext, toolsRef, generateVoiceForMessage,
    selectedModel,
  ]);
}
