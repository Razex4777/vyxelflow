/**
 * Centralized Type Exports for API
 */

export * from './messenger.js';
export * from './webhook.types.js';
export * from './facebook_page.types.js';
export * from './chat_log.types.js';
export * from './chatbot_settings.types.js';
export * from './messenger_user.types.js';
export * from './blacklisted_user.types.js';
export * from './knowledge.types.js';
export interface AIResponse {
  success: boolean;
  text: string;
  functionCall?: {
    name: string;
    args: Record<string, any>;
  };
  functionCalls?: Array<{
    name: string;
    args: Record<string, any>;
  }>;
  /** Token usage metadata from Gemini API response */
  tokenUsage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    model: string;
  };
}
