/**
 * Shared Types for Message Processing
 */

import type { QuickReply } from '../../services/supabase/types/messenger.js';
import type { ChatMessage, ChatbotSettings, FacebookPage } from '../../services/supabase/types/index.js';
import type { MediaAttachment } from '../../services/media.js';
import type { UserContext } from '../../gemini/context/facebook_user.js';
import type { UserBehaviorContext } from '../../gemini/context/user_behavior.js';
// ============================================
// Tool Call Types
// ============================================

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

// ============================================
// Handler Context Types
// ============================================

export interface ToolHandlerContext {
  toolCall: ToolCall;
  userContext: UserContext | null;
  senderId: string;
  messageText: string;
  history: ChatMessage[];
  pageConfig: FacebookPage;
  media: MediaAttachment[] | undefined;
  chatbotSettings: ChatbotSettings | null;
  behaviorContext: UserBehaviorContext | null;
  pageId: string;
  engagementConfig?: any;
  audioAttachment?: any;
}

// Re-export commonly used types
export type { QuickReply, ChatMessage, ChatbotSettings, FacebookPage, MediaAttachment, UserContext, UserBehaviorContext };
