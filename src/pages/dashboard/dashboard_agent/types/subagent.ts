/**
 * Subagent Types — Client-side autonomous task runner
 *
 * All state is kept in React — no Supabase tables.
 * Subagents appear as ContentBlocks in the message stream.
 */

import type { AgentMessage, StreamingState } from './index';

// ═══════════════════════════════════════════════════════════════
// SUBAGENT STATE (client-side only)
// ═══════════════════════════════════════════════════════════════

export type SubagentStatus = 'pending' | 'running' | 'requires_approval' | 'completed' | 'failed' | 'timeout';

export interface SubagentRun {
  id: string;
  name: string;
  status: SubagentStatus;
  system_instruction: string;
  initial_task: string;
  tool_access: string[];
  tools_used: number;
  /** Full agent messages — identical to main chat's AgentMessage[] */
  messages: AgentMessage[];
  /** Live streaming state (mirrors main agent's StreamingState) */
  streamingState: StreamingState;
  /** Final report text (extracted from last assistant message) */
  report: string | null;
  /** Populated when status === 'requires_approval' — describes the tool waiting for user action */
  pendingApproval?: {
    toolName: string;
    toolArgs: Record<string, unknown>;
    toolCallId: string;
  };
  /** @deprecated Kept for backward compat — no longer populated */
  debugLogs: any[];
  /** Number of auto-retry attempts for transient failures (0 = first run succeeded) */
  retryCount: number;
  created_at: number;
  completed_at: number | null;
}

// ═══════════════════════════════════════════════════════════════
// SPAWN PAYLOAD (sent from the agent tool)
// ═══════════════════════════════════════════════════════════════

export interface SpawnSubagentPayload {
  subagent_name: string;
  system_instruction: string;
  initial_task: string;
  tool_access?: string[];
}

// ═══════════════════════════════════════════════════════════════
// CALLBACK — Executor uses this to push updates to React state
// ═══════════════════════════════════════════════════════════════

export type SubagentUpdateCallback = (id: string, patch: Partial<SubagentRun>) => void;
