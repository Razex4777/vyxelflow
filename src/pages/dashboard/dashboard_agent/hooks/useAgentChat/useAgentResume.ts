/**
 * useAgentResume — Handles resuming the agentic loop after user interactions
 *
 * Extracted from useAgentChat for modularity. Manages:
 * - submitHumanAnswer: Resumes loop after ask_user question is answered
 * - handleToolApproval: Resumes loop after user approves/rejects a tool call
 * - approveToolCall / rejectToolCall convenience wrappers
 */

import { useCallback } from 'react';
import type { Dispatch, SetStateAction, MutableRefObject } from 'react';
import { runAgenticLoop } from './agentic-loop';
import { createDraft } from '../../services/draft-persister';
import type { PendingQuestion, PendingApproval, LoopDeps } from './types';
import type {
  AgentMessage,
  AgentToolCall,
  ContentBlock,
  StreamingState,
  GeminiPart,
  McpToolDeclaration,
  EnrichedContext,
  SendMessageOptions,
} from '../../types';

interface ResumeCallbackDeps {
  history: {
    setMessages: (updater: (prev: AgentMessage[]) => AgentMessage[]) => void;
    persistMessage: (msg: AgentMessage) => Promise<void>;
    isStreamingRef: MutableRefObject<boolean>;
  };
  pendingQuestionRef: MutableRefObject<PendingQuestion | null>;
  pendingToolApprovalRef: MutableRefObject<PendingApproval | null>;
  profileIdRef: MutableRefObject<string | null>;
  toolsRef: MutableRefObject<McpToolDeclaration[]>;
  setStreamingState: Dispatch<SetStateAction<StreamingState>>;
  selectedPageId: string | null;
  enrichedContext: EnrichedContext | null;
  voiceEnabled: boolean;
  generateVoiceForMessage: (messageId: string, text: string) => Promise<void>;
  sendMessage: (options: SendMessageOptions) => Promise<boolean>;
  /** Runtime model override — must match what useSendMessage uses */
  selectedModel?: string;
}

export function useAgentResume(deps: ResumeCallbackDeps) {
  const {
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
  } = deps;

  // ── submitHumanAnswer — resumes the agentic loop after ask_user ──
  const submitHumanAnswer = useCallback(async (toolCallId: string, answer: string) => {
    const pending = pendingQuestionRef.current;
    if (!pending) {
      console.warn('[useAgentResume] submitHumanAnswer called but no pending question in memory. Re-sending as fallback user message.');
      
      // Optimistically update the UI to mark as answered
      history.setMessages((msgs) => msgs.map((m) => {
        if (!m.contentBlocks) return m;
        let modified = false;
        const newBlocks = m.contentBlocks.map((b) => {
          if (b.type === 'question' && b.question.toolCallId === toolCallId) {
            modified = true;
            return {
               ...b,
               question: {
                 ...b.question,
                 answered: true,
                 answer: answer
               }
            } as ContentBlock;
          }
          return b;
        });
        return modified ? { ...m, contentBlocks: newBlocks } : m;
      }));

      // Send a new message containing the answer natively to model but hiding it since we updated UI already
      sendMessage({
        text: `(Answer to previous question):\n${answer}`,
        hideInUI: true 
      }).catch(console.error);
      return;
    }
    pendingQuestionRef.current = null;

    // Mark the question as answered in contentBlocks
    const questionBlock = pending.contentBlocks.find(
      (b): b is ContentBlock & { type: 'question' } =>
        b.type === 'question' && b.question.toolCallId === toolCallId
    );
    if (questionBlock) {
      questionBlock.question.answered = true;
      questionBlock.question.answer = answer;

      // For batch questions: persist the individual answers map
      if (questionBlock.question.questions && questionBlock.question.questions.length > 0) {
        try {
          const parsed = JSON.parse(answer) as Array<{ question: string; answer: string }>;
          const answersMap: Record<number, string> = {};
          parsed.forEach((item, i) => { answersMap[i] = item.answer; });
          questionBlock.question.answers = answersMap;
        } catch {
          // If answer isn't JSON (single question fallback), ignore
        }
      }
    }

    // Sync the updated question state to UI — and capture original timestamp
    let existingCreatedAt: string | undefined;
    const flatContent = pending.contentBlocks
      .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
      .map((b) => b.text)
      .join('\n\n');

    history.setMessages((prev) =>
      prev.map((m) => {
        if (m.id === pending.assistantId) {
          existingCreatedAt = m.createdAt;
          return { ...m, content: flatContent, contentBlocks: [...pending.contentBlocks], isStreaming: true };
        }
        return m;
      })
    );

    // ── CRITICAL: Persist answered state IMMEDIATELY ──
    // Without this, if the user refreshes after submitting but before the loop
    // completes, the DB still has answered=false and the submission is lost.
    // MUST await to prevent race conditions with the loop's own persistence.
    const prePersistToolCalls = pending.contentBlocks
      .filter((b): b is ContentBlock & { type: 'tool_group' } => b.type === 'tool_group')
      .flatMap((b) => b.toolCalls);

    const immediatePersistedMsg: AgentMessage = {
      id: pending.assistantId,
      role: 'assistant',
      content: flatContent || 'Processing your answer...',
      contentBlocks: [...pending.contentBlocks],
      toolCalls: prePersistToolCalls.length > 0 ? prePersistToolCalls : undefined,
      toolsUsed: pending.allToolsUsed.length > 0 ? pending.allToolsUsed : undefined,
      createdAt: existingCreatedAt ?? new Date().toISOString(),
    };
    await history.persistMessage(immediatePersistedMsg).catch((err) => {
      console.warn('[useAgentResume] Failed to persist answered state:', err);
    });

    // Build the functionResponse that feeds the user's answer back to Gemini
    const answerPart: GeminiPart = {
      functionResponse: {
        id: pending.toolCallId,
        name: pending.functionCallName,
        response: { answer },
      } as any,
    };

    // Set streaming state back to thinking
    setStreamingState({
      status: 'thinking',
      currentText: flatContent,
      activeToolCalls: [],
      agenticDepth: pending.depth,
    });

    // Signal that local state is authoritative again
    history.isStreamingRef.current = true;

    const pid = profileIdRef.current || '';
    const { assistantId, contentBlocks, allToolsUsed, systemInstruction, controller } = pending;

    // ── Resume the crash-safe draft persister ──
    // The original draft was aborted when ask_user paused the loop. Spin
    // up a fresh one so the post-answer streaming is also crash-safe.
    const draft = createDraft({
      message: {
        id: assistantId,
        role: 'assistant',
        content: flatContent,
        contentBlocks: [...contentBlocks],
        isStreaming: true,
        createdAt: existingCreatedAt ?? new Date().toISOString(),
      },
      profileId: pid,
      pageId: selectedPageId,
    });

    const loopDeps: LoopDeps = {
      assistantId,
      contentBlocks,
      allToolsUsed,
      systemInstruction,
      controller,
      profileId: pid,
      tools: toolsRef,
      passSignalToToolExec: true,
      setStreamingState,
      setMessages: history.setMessages,
      persistMessage: history.persistMessage,
      pendingQuestionRef,
      pendingToolApprovalRef,
      pageId: selectedPageId,
      temperature: enrichedContext?.customPrompt?.temperature,
      model: selectedModel,
      draftUpdate: draft.update,
    };

    try {
      await runAgenticLoop(loopDeps, pending.currentHistory, [answerPart], pending.depth);

      // If the resumed loop paused again for another ask_user, skip finalization
      if (pendingQuestionRef.current) {
        // Same logic as the initial path — stop the draft writes; the
        // next resume will start a new draft.
        draft.abort();
        return;
      }

      // Finalize
      const finalContent = contentBlocks
        .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
        .map((b) => b.text)
        .join('\n\n') || 'Done.';

      const flatToolCalls = contentBlocks
        .filter((b): b is ContentBlock & { type: 'tool_group' } => b.type === 'tool_group')
        .flatMap((b) => b.toolCalls);

      history.setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: finalContent, contentBlocks: [...contentBlocks], toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined, isStreaming: false, toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined }
            : m
        )
      );

      const persistMsg: AgentMessage = {
        id: assistantId, role: 'assistant', content: finalContent,
        toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined,
        toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined,
        contentBlocks: contentBlocks.length > 0 ? [...contentBlocks] : undefined,
        createdAt: new Date().toISOString(),
      };
      // Await persist before unlocking realtime reloads
      setStreamingState({ status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 });
      await history.persistMessage(persistMsg).catch(() => { });
      await draft.finalize();
      history.isStreamingRef.current = false;

      if (voiceEnabled) {
        generateVoiceForMessage(assistantId, finalContent).catch(() => { });
      }

    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        console.log('[submitHumanAnswer] Stream aborted manually');

        const finalContent = contentBlocks
          .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
          .map((b) => b.text)
          .join('\n\n') || '';

        const flatToolCalls = contentBlocks
          .filter((b): b is ContentBlock & { type: 'tool_group' } => b.type === 'tool_group')
          .flatMap((b) => b.toolCalls)
          .map((tc) => tc.status === 'running' ? { ...tc, status: 'error', result: 'Cancelled by user', completedAt: Date.now() } as AgentToolCall : tc);

        history.setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                ...m,
                content: finalContent,
                contentBlocks: [...contentBlocks],
                toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined,
                isStreaming: false,
                toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined,
              }
              : m
          )
        );

        const persistMsg: AgentMessage = {
          id: assistantId,
          role: 'assistant',
          content: finalContent,
          toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined,
          toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined,
          contentBlocks: contentBlocks.length > 0 ? [...contentBlocks] : undefined,
          createdAt: new Date().toISOString(),
        };

        // Await persist before unlocking realtime reloads
        setStreamingState({ status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 });
        await history.persistMessage(persistMsg).catch(() => { });
        await draft.finalize();
        history.isStreamingRef.current = false;

        if (voiceEnabled && finalContent.trim()) {
          generateVoiceForMessage(assistantId, finalContent).catch(() => { });
        }

        return;
      }
      console.error('[submitHumanAnswer] Error:', err);
      const errMsg = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      contentBlocks.push({ type: 'text', text: `\n\n**Error**: ${errMsg}` });
      const errorFinalContent = contentBlocks
        .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
        .map((b) => b.text)
        .join('\n\n');

      history.setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: errorFinalContent, contentBlocks: [...contentBlocks], isStreaming: false }
            : m
        )
      );

      setStreamingState({ status: 'error', currentText: '', activeToolCalls: [], agenticDepth: 0 });
      // Persist whatever we've got + the error message so the row in DB
      // is no longer marked as a draft. The user sees the failure on
      // reload instead of an orphaned partial.
      if (errorFinalContent) {
        const errorPersist: AgentMessage = {
          id: assistantId,
          role: 'assistant',
          content: errorFinalContent,
          contentBlocks: contentBlocks.length > 0 ? [...contentBlocks] : undefined,
          toolsUsed: allToolsUsed.length > 0 ? allToolsUsed : undefined,
          createdAt: new Date().toISOString(),
        };
        await history.persistMessage(errorPersist).catch(() => { });
      }
      await draft.finalize();
      history.isStreamingRef.current = false;
    } finally {
      // Safety net: force-reset if still in an active status without pending refs
      setStreamingState((prev) => {
        const activeStatuses = new Set(['streaming', 'thinking', 'tool_calling', 'hiring_subagents', 'awaiting_subagents']);
        if (activeStatuses.has(prev.status) && !pendingQuestionRef.current && !pendingToolApprovalRef.current) {
          console.warn(`[submitHumanAnswer] ⚠️ Safety net triggered — forcing idle from '${prev.status}'`);
          history.isStreamingRef.current = false;
          return { status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 };
        }
        return prev;
      });
    }
  }, [
    history.setMessages,
    history.persistMessage,
    history.isStreamingRef,
    enrichedContext,
    voiceEnabled,
    generateVoiceForMessage,
    selectedPageId,
    pendingToolApprovalRef,
    profileIdRef,
    toolsRef,
    setStreamingState,
    sendMessage,
  ]);

  // ── handleToolApproval — Resumes the agentic loop after tool approval/rejection ──
  const handleToolApproval = useCallback(async (toolCallId: string, approved: boolean, overrideArgs?: Record<string, unknown>) => {
    const pending = pendingToolApprovalRef.current;
    if (!pending) {
      console.warn('[useAgentResume] handleToolApproval called but no pending tool approval');
      return;
    }

    const pid = profileIdRef.current || '';

    // Find the tool in resultsList
    const toolResult = pending.resultsList.find(r => r.id === toolCallId);
    if (!toolResult) {
      console.warn(`[useAgentResume] Tool call ${toolCallId} not found in pending results array.`);
      return;
    }

    // Use overrideArgs if provided
    const toolArgs = overrideArgs ?? toolResult.args;

    // Optimistic UI update
    history.setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== pending.assistantId) return m;

        const newBlocks = m.contentBlocks?.map((block) => {
          if (block.type !== 'tool_group') return block;

          const updatedToolCalls = block.toolCalls.map((tc) => {
            if (tc.id === toolCallId) {
              return {
                ...tc,
                status: approved ? 'running' : 'error',
                result: approved ? undefined : 'Cancelled by user',
              } as AgentToolCall;
            }
            return tc;
          });

          return { ...block, toolCalls: updatedToolCalls } as ContentBlock;
        }) ?? [];

        return { ...m, contentBlocks: newBlocks };
      })
    );

    try {
      if (approved) {
        // ── Setup pause: tool already executed, skip re-execution ──
        if (pending.isSetupPause) {
          toolResult.isPendingAuth = false;
          // Replace the old [needs_setup:true] result with a success message
          // so the model knows the provider is now connected and can retry.
          toolResult.result = {
            success: true,
            content: `Provider connected successfully. You can now use this tool. Please retry the action if needed.`,
            isError: false,
          };
          toolResult.error = null;
        } else {
        const { executeToolCall } = await import('../../services/mcp-bridge');
        const result = await executeToolCall(toolResult.name, toolArgs, pid, pending.controller.signal, true, selectedPageId || undefined);
        toolResult.isPendingAuth = false;
        toolResult.result = result;
        toolResult.error = result.success ? null : result.content;

        history.setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== pending.assistantId) return m;
            const newBlocks = m.contentBlocks?.map((block) => {
              if (block.type !== 'tool_group') return block;
              const updatedToolCalls = block.toolCalls.map((tc) => {
                if (tc.id === toolCallId) {
                  return {
                    ...tc,
                    status: result.success ? 'success' : 'error',
                    result: result.content?.substring(0, 2000),
                    completedAt: Date.now(),
                  } as AgentToolCall;
                }
                return tc;
              });
              return { ...block, toolCalls: updatedToolCalls } as ContentBlock;
            }) ?? [];
            return { ...m, contentBlocks: newBlocks };
          })
        );
        } // end if isSetupPause else normal approval
      } else {
        toolResult.isPendingAuth = false;
        toolResult.error = 'Cancelled by user';
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      toolResult.isPendingAuth = false;
      toolResult.error = errMsg;
      history.setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== pending.assistantId) return m;
          const newBlocks = m.contentBlocks?.map((block) => {
            if (block.type !== 'tool_group') return block;
            const updatedToolCalls = block.toolCalls.map((tc) => {
              if (tc.id === toolCallId) {
                return {
                  ...tc,
                  status: 'error',
                  result: errMsg.substring(0, 2000),
                  completedAt: Date.now(),
                } as AgentToolCall;
              }
              return tc;
            });
            return { ...block, toolCalls: updatedToolCalls } as ContentBlock;
          }) ?? [];
          return { ...m, contentBlocks: newBlocks };
        })
      );
    }

    // Check if there are any remaining pending auths
    const hasRemainingPending = pending.resultsList.some(r => r.isPendingAuth);
    if (hasRemainingPending) return;

    // Resume agent loop
    pendingToolApprovalRef.current = null;

    const finalContentBlocks = pending.contentBlocks.map((block) => {
      if (block.type !== 'tool_group') return block;
      const updatedToolCalls = block.toolCalls.map((tc) => {
        const tr = pending.resultsList.find(r => r.id === tc.id);
        if (!tr) return tc;
        return {
          ...tc,
          status: tr.error ? 'error' : 'success',
          result: (tr.error || tr.result?.content)?.substring(0, 2000),
          completedAt: tc.completedAt || Date.now(),
        } as AgentToolCall;
      });
      return { ...block, toolCalls: updatedToolCalls } as ContentBlock;
    });

    history.setMessages((prev) => {
      return prev.map((m) =>
        m.id === pending.assistantId
          ? { ...m, contentBlocks: [...finalContentBlocks] }
          : m
      );
    });

    // Async resume
    const resumeAgentLoop = async () => {
      const MAX_TOOL_RESULT_CHARS = 8000;
      const toolResponseParts: GeminiPart[] = pending.resultsList.map(settled => {
        let rawContent = '';
        let isErr = false;
        if (settled.error) {
          rawContent = settled.error;
          isErr = true;
        } else if (settled.result) {
          rawContent = settled.result.content ?? '';
          isErr = settled.result.isError ?? false;
        }

        const truncated = rawContent.length > MAX_TOOL_RESULT_CHARS
          ? rawContent.slice(0, MAX_TOOL_RESULT_CHARS) + `\n[...truncated, ${rawContent.length - MAX_TOOL_RESULT_CHARS} chars omitted]`
          : rawContent;
        const responseBody = isErr ? { error: truncated } : { result: truncated };
        return { functionResponse: { id: settled.id, name: settled.name, response: responseBody } as any };
      });

      history.isStreamingRef.current = true;
      setStreamingState({ status: 'thinking', currentText: '', activeToolCalls: [], agenticDepth: pending.depth });

      const loopDeps: LoopDeps = {
        assistantId: pending.assistantId,
        contentBlocks: finalContentBlocks,
        allToolsUsed: pending.allToolsUsed,
        systemInstruction: pending.systemInstruction,
        controller: pending.controller,
        profileId: pid,
        tools: toolsRef,
        passSignalToToolExec: true,
        setStreamingState,
        setMessages: history.setMessages,
        persistMessage: history.persistMessage,
        pendingQuestionRef,
        pendingToolApprovalRef,
        pageId: selectedPageId,
        temperature: enrichedContext?.customPrompt?.temperature,
        model: selectedModel,
      };

      try {
        await runAgenticLoop(loopDeps, pending.currentHistory, toolResponseParts, pending.depth);

        if (pendingQuestionRef.current || pendingToolApprovalRef.current) return;

        const finalContent = finalContentBlocks
          .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
          .map((b) => b.text)
          .join('\n\n') || 'Done.';

        const flatToolCalls = finalContentBlocks
          .filter((b): b is ContentBlock & { type: 'tool_group' } => b.type === 'tool_group')
          .flatMap((b) => b.toolCalls);

        history.setMessages((msgs) =>
          msgs.map((m) =>
            m.id === pending.assistantId
              ? { ...m, content: finalContent, contentBlocks: [...finalContentBlocks], toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined, isStreaming: false, toolsUsed: pending.allToolsUsed.length > 0 ? pending.allToolsUsed : undefined }
              : m
          )
        );

        const persistMsg: AgentMessage = {
          id: pending.assistantId,
          role: 'assistant',
          content: finalContent,
          toolsUsed: pending.allToolsUsed.length > 0 ? pending.allToolsUsed : undefined,
          toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined,
          contentBlocks: finalContentBlocks.length > 0 ? [...finalContentBlocks] : undefined,
          createdAt: new Date().toISOString(),
        };

        // Await persist before unlocking realtime reloads
        setStreamingState({ status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 });
        await history.persistMessage(persistMsg).catch(() => { });
        history.isStreamingRef.current = false;

      } catch (err) {
        console.error('[handleToolApproval] Error resuming loop:', err);
        setStreamingState({ status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 });
        history.isStreamingRef.current = false;
      }
    };

    resumeAgentLoop().catch((err) => {
      console.error('[handleToolApproval] Unhandled error in resumeAgentLoop:', err);
      setStreamingState({ status: 'idle', currentText: '', activeToolCalls: [], agenticDepth: 0 });
      history.isStreamingRef.current = false;
    });
  }, [
    history,
    enrichedContext,
    selectedPageId,
    selectedModel,
    setStreamingState,
    pendingQuestionRef,
    pendingToolApprovalRef,
    profileIdRef,
    toolsRef,
  ]);

  const approveToolCall = useCallback((toolCallId: string, args: Record<string, unknown>) => {
    handleToolApproval(toolCallId, true, args);
  }, [handleToolApproval]);

  const rejectToolCall = useCallback((toolCallId: string) => {
    handleToolApproval(toolCallId, false);
  }, [handleToolApproval]);

  return { submitHumanAnswer, approveToolCall, rejectToolCall };
}
