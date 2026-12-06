/**
 * Internal types for useAgentChat split modules
 */
import type { Dispatch, SetStateAction, MutableRefObject } from 'react';
import type {
  ContentBlock,
  GeminiMessage,
  GeminiPart,
  AgentMessage,
  StreamingState,
  McpToolDeclaration,
} from '../../types';

/** State saved when pausing for ask_user — everything needed to resume the agentic loop */
export interface PendingQuestion {
  assistantId: string;
  contentBlocks: ContentBlock[];
  allToolsUsed: string[];
  currentHistory: GeminiMessage[];
  depth: number;
  systemInstruction: string;
  toolCallId: string;
  functionCallName: string;
  rawModelParts: GeminiPart[];
  currentPartsForModel: GeminiPart[];
  controller: AbortController;
}

/** State saved when pausing for tool approval or provider setup */
export interface PendingApproval {
  assistantId: string;
  contentBlocks: ContentBlock[];
  allToolsUsed: string[];
  currentHistory: GeminiMessage[];
  depth: number;
  systemInstruction: string;
  rawModelParts: GeminiPart[];
  currentPartsForModel: GeminiPart[];
  controller: AbortController;
  resultsList: { id: string; name: string; result: any; isPendingAuth: boolean; args: any; error?: string | null }[];
  /** True when paused for provider OAuth setup (not approval) — skips re-execution on resume */
  isSetupPause?: boolean;
}

/** Dependencies passed to the agentic loop runner */
export interface LoopDeps {
  assistantId: string;
  contentBlocks: ContentBlock[];
  allToolsUsed: string[];
  systemInstruction: string;
  controller: AbortController;
  profileId: string;
  tools: MutableRefObject<McpToolDeclaration[]>;
  passSignalToToolExec: boolean;

  setStreamingState: Dispatch<SetStateAction<StreamingState>>;
  setMessages: (updater: (prev: AgentMessage[]) => AgentMessage[]) => void;
  persistMessage: (message: AgentMessage) => Promise<void>;
  pendingQuestionRef: MutableRefObject<PendingQuestion | null>;
  pendingToolApprovalRef: MutableRefObject<PendingApproval | null>;
  /** Page scoped for context */
  pageId: string | null;
  temperature?: number;
  /** Runtime model override (e.g. 'deepseek-chat'). Passed to generateStream. */
  model?: string;
  /**
   * Optional draft persister — called every time the assistant message
   * mutates during streaming. Drives the localStorage + Supabase
   * mid-stream backups so a refresh / tab close / network drop can be
   * recovered. Implemented by `services/draft-persister.ts`.
   */
  draftUpdate?: (message: AgentMessage) => void;
  /** Subagent nesting depth (0 = main agent, 1 = subagent, 2 = sub-subagent). */
  subagentNestingDepth?: number;
}
