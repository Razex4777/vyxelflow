/**
 * Tool handlers for the agentic loop
 *
 * Each handler manages a specific tool type (ask_user).
 * Extracted from agentic-loop.ts to keep the core loop focused on orchestration logic.
 */

import { generateId } from './helpers';
import type { LoopDeps } from './types';
import type {
  ContentBlock,
  GeminiPart,
  HumanQuestion,
} from '../../types';
import type { GeminiMessage } from '../../types';

/** Sync contentBlocks + flat text onto the assistant message in React state */
export function syncMessage(deps: LoopDeps, streaming: boolean): void {
  const flatContent = deps.contentBlocks
    .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
    .map((b) => b.text)
    .join('\n\n');

  const flatToolCalls = deps.contentBlocks
    .filter((b): b is ContentBlock & { type: 'tool_group' } => b.type === 'tool_group')
    .flatMap((b) => b.toolCalls);

  deps.setMessages((prev) =>
    prev.map((m) =>
      m.id === deps.assistantId
        ? { ...m, content: flatContent, contentBlocks: [...deps.contentBlocks], isStreaming: streaming }
        : m
    )
  );

  // ── Mid-stream crash safety ──
  // Mirror the latest snapshot to localStorage + Supabase via the draft
  // persister. The persister handles its own debouncing, so calling this
  // on every block change is cheap.
  if (deps.draftUpdate) {
    deps.draftUpdate({
      id: deps.assistantId,
      role: 'assistant',
      content: flatContent,
      contentBlocks: [...deps.contentBlocks],
      toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined,
      toolsUsed: deps.allToolsUsed.length > 0 ? deps.allToolsUsed : undefined,
      isStreaming: streaming,
      createdAt: new Date().toISOString(),
    });
  }
}

/* ────────────────────────────────────────────────────────────
 * ask_user handler — pauses loop for human-in-the-loop
 * ──────────────────────────────────────────────────────────── */

export interface AskUserResult {
  handled: true;
  currentHistory: GeminiMessage[];
}

export function handleAskUser(
  deps: LoopDeps,
  askUserCall: { id?: string; name: string; args: unknown },
  finalModelParts: GeminiPart[],
  currentHistory: GeminiMessage[],
  currentPartsForModel: GeminiPart[],
  depth: number,
): void {
  const args = askUserCall.args as {
    question?: string;
    type?: 'text' | 'boolean' | 'options';
    options?: string[];
    questions?: Array<{ question: string; type: 'text' | 'boolean' | 'options'; options?: string[] }>;
  };

  const questionToolCallId = generateId();

  const batchQuestions = args.questions && args.questions.length > 0
    ? args.questions
    : undefined;

  const questionBlock: HumanQuestion = {
    question: batchQuestions ? batchQuestions[0].question : (args.question || 'Can you clarify?'),
    type: batchQuestions ? batchQuestions[0].type : (args.type || 'text'),
    options: batchQuestions ? batchQuestions[0].options : args.options,
    toolCallId: questionToolCallId,
    answered: false,
    ...(batchQuestions ? { questions: batchQuestions, answers: {} } : {}),
  };

  // Push history entries for Gemini context continuity
  currentHistory.push({ role: 'user', parts: currentPartsForModel });
  currentHistory.push({ role: 'model', parts: finalModelParts });

  // Add question block to the message
  deps.contentBlocks.push({ type: 'question', question: questionBlock });
  syncMessage(deps, true);

  // Save loop state so we can resume later
  deps.pendingQuestionRef.current = {
    assistantId: deps.assistantId,
    contentBlocks: deps.contentBlocks,
    allToolsUsed: deps.allToolsUsed,
    currentHistory,
    depth,
    systemInstruction: deps.systemInstruction,
    toolCallId: askUserCall.id || questionToolCallId,
    functionCallName: askUserCall.name,
    rawModelParts: finalModelParts,
    currentPartsForModel,
    controller: deps.controller,
  };

  // Set status to awaiting_user
  deps.setStreamingState({
    status: 'awaiting_user',
    currentText: '',
    activeToolCalls: [],
    agenticDepth: depth,
  });

  // Persist the assistant message with the question block to Supabase
  const flatTextContent = deps.contentBlocks
    .filter((b): b is ContentBlock & { type: 'text' } => b.type === 'text')
    .map((b) => b.text)
    .join('\n\n');

  const flatToolCalls = deps.contentBlocks
    .filter((b): b is ContentBlock & { type: 'tool_group' } => b.type === 'tool_group')
    .flatMap((b) => b.toolCalls);

  deps.persistMessage({
    id: deps.assistantId,
    role: 'assistant',
    content: flatTextContent || 'Waiting for your response...',
    contentBlocks: [...deps.contentBlocks],
    toolCalls: flatToolCalls.length > 0 ? flatToolCalls : undefined,
    toolsUsed: deps.allToolsUsed.length > 0 ? deps.allToolsUsed : undefined,
    createdAt: new Date().toISOString(),
  }).catch(() => { /* fire-and-forget */ });
}

