/**
 * Virtual ask_user tool declaration — intercepted in the agentic loop, never sent to MCP
 */
import type { McpToolDeclaration } from '../../types';

export const askUserTool: McpToolDeclaration = {
  name: 'ask_user',
  description: 'CRITICAL: Use this tool ONLY when you need to pause agent execution to ask the user a STRUCTURED, REQUIRED question to continue. This renders an interactive UI card. Examples: confirming a dangerous action, selecting from a list of predefined options, or requiring specific string input. DO NOT use this for casual chat, small talk, or rhetorical questions (just output plain text for those). For multiple questions, use the "questions" array parameter to render a paginated batch interface. Note: "options" type now automatically includes a custom text input fallback for the user, and supports multi-select implicitly.',
  parameters: {
    type: 'object' as const,
    properties: {
      question: { type: 'string' as const, description: 'The exact question to display to the user. Be concise and clear.' },
      type: { type: 'string' as const, enum: ['text', 'boolean', 'options'], description: 'Input type required: "text" (free-form string), "boolean" (Yes/No), "options" (List of radio/checkbox choices).' },
      options: { type: 'array' as const, items: { type: 'string' as const }, description: 'Array of string choices. REQUIRED when type is "options". User can pick one or more.' },
      questions: {
        type: 'array' as const,
        description: 'Batch mode: array of questions displayed as "1 of N" with pagination. Each item has question, type, and optional options. When used, "question" and "type" at root level are ignored.',
        items: {
          type: 'object' as const,
          properties: {
            question: { type: 'string' as const, description: 'Question text' },
            type: { type: 'string' as const, enum: ['text', 'boolean', 'options'], description: 'Input type' },
            options: { type: 'array' as const, items: { type: 'string' as const }, description: 'Choices for options type' },
          },
          required: ['question', 'type'],
        },
      },
    },
    required: ['question', 'type'],
  },
};
