/**
 * Supabase Database Operations
 * Re-exports all modules for backward compatibility
 */

// Client
export { getSupabaseClient } from './client.js';

// Pages & Settings
export { getPageConfig, getChatbotSettings } from './pages.js';

// Chat Operations
export { isMessageProcessed, reserveMessageProcessing, releaseMessageLock, getChatHistory, getChatMessageByMid, buildReplyContextTag, buildStoryContextTag, buildToolUsageTag } from './chat.js';
export type { StoryContextMeta } from './chat.js';
export {
  saveChatMessage,
  saveChatMessageWithSentiment,
  updateMessageReaction,
  cleanupOldMessages,
  deleteUserChatHistory
} from './chat-mutations.js';

// Sentiment
export {
  updateMessageSentiment,
  getPageSentimentStats,
  getUserSentimentStats,
  getRecentNegativeCount,
  checkNegativeDominance
} from './sentiment.js';

// Blacklist
export {
  isUserBlacklisted,
  autoBlacklistUser,
  temporaryTimeoutUser,
  getBlacklistStatus,
  removeFromBlacklist
} from './blacklist.js';
export type { BlacklistStatus } from './blacklist.js';

// Engagement State
export {
  updateEngagementReadStatus,
  resetEngagementFollowUpCount,
  resetEngagementOnUserMessage,
  recordSoulOutcomeOnUserMessage,
  updateConversationStatus,
  markAsFollowedUp,
  markAsFinished,
  markAsCold,
  getEngagementState,
  getAnticipatorySoulCandidates,
  getEngagementStats
} from './engagement-state.js';
export type { MessengerEngagementState, ConversationStatus } from './engagement-state.js';


// Protocols
export {
  getAntiSpamConfig,
  DEFAULT_ANTI_SPAM_CONFIG,
  getEngagementConfig,
  DEFAULT_ENGAGEMENT_CONFIG,
  getVoiceConfig,
  DEFAULT_VOICE_CONFIG,
  getAnticipatorySoulConfig,
  DEFAULT_ANTICIPATORY_SOUL_CONFIG,
  getCommentBridgeConfig,
  DEFAULT_COMMENT_BRIDGE_CONFIG,
  getCommentModerationConfig,
  DEFAULT_COMMENT_MODERATION_CONFIG
} from './protocols.js';
export type { AntiSpamConfig, EngagementConfig, VoiceConfig, AnticipatorySoulConfig, CommentBridgeConfig, CommentModerationConfig, ModerationAction } from './protocols.js';

// Tool Approval Queue
export {
  insertToolApprovalRequest,
  fetchPendingApprovals,
  deleteApprovalRequest,
  getApprovalRequest
} from './approval-queue.js';
export type { ToolApprovalRequest, InsertApprovalParams } from './approval-queue.js';

// Notifications
export {
  createNotification,
  createGroupedNotification,
  getUserPreferences,
  shouldNotify,
  shouldSendEmail,
  markAsRead,
  markAllAsRead,
  dismissNotification,
  dismissAll,
  getUnreadCount,
  getNotifications,
  cleanupOldNotifications,
} from './notifications.js';
export type { NotificationRow, CreateNotificationParams, NotificationPreferences } from './notifications.js';
