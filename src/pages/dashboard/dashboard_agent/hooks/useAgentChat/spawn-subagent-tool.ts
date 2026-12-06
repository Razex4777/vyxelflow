/**
 * spawn_subagent — Virtual tool declaration for spawning autonomous subagents
 *
 * Intercepted in the agentic loop (like ask_user), never sent to MCP.
 * When the model calls this tool, it creates a new SubagentRun in React state,
 * which triggers the client-side executor and real-time UI updates.
 */
import type { McpToolDeclaration } from '../../types';

export const spawnSubagentTool: McpToolDeclaration = {
  name: 'spawn_subagent',
  description:
    'Spawn an autonomous subagent to execute a task independently in the background. ' +
    'The subagent runs with its own context and isolated tool access. ' +
    'Once completed (or timed out), it returns a report to the main agent. ' +
    'Use this for repetitive tasks, QA testing, data collection, log analysis, ' +
    'or any work that should happen in parallel without blocking the main conversation. ' +
    'RULES: ' +
    '1) Give the subagent a clear, descriptive name (e.g., "QA-Spam-Tester", "Log-Analyzer"). ' +
    '2) system_instruction must define the subagent\'s role and constraints precisely. ' +
    '3) initial_task must be a concrete, actionable directive — NOT vague or open-ended. ' +
    '4) After spawning, inform the user that the subagent is running and they will receive a report when done. ' +
    '5) Do NOT spawn subagents for simple tasks that you can do yourself in one step.',
  parameters: {
    type: 'object' as const,
    properties: {
      subagent_name: {
        type: 'string' as const,
        description:
          'A short, descriptive name for the subagent (e.g., "QA-Spam-Tester-01", "Log-Analyzer", "Content-Auditor"). ' +
          'Used for display in the UI and tracking.',
      },
      system_instruction: {
        type: 'string' as const,
        description:
          'The system prompt that defines the subagent\'s role, personality, and constraints. ' +
          'Be specific about what it should and should NOT do.',
      },
      initial_task: {
        type: 'string' as const,
        description:
          'The concrete task the subagent should execute. Must be actionable and specific. ' +
          'Example: "Send 50 messages to page 12345 and count blocked ones" or ' +
          '"Analyze the last 24 hours of error logs and summarize patterns".',
      },
    },
    required: ['subagent_name', 'system_instruction', 'initial_task'],
  },
};
