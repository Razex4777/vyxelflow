/**
 * Background Tasks Module
 * Re-exports all background AI processing features
 */

// Sentiment & Spam Analysis (Gemini 2.5 Flash Lite)
export { analyzeSentiment, analyzeMessage, analyzeSentimentBatch, analyzeMessageBatch } from './sentiment/index.js';
export type { SentimentResult, MessageAnalysis } from './sentiment/index.js';

// AI Quick Reply Generator (Gemini 3 Flash)
export { generateQuickReplies } from './quick-replies/index.js';
export type { QuickReplyGeneratorInput, GeneratedQuickReplies } from './quick-replies/index.js';

// Audio Transcription (Gemini 2.5 Flash)
export { transcribeAudio } from './transcription/index.js';

// AI Emoji Reaction Picker (Gemini Flash Lite) — the AI taps an emoji ON the
// customer's message. Runs in parallel with reply generation.
export { pickEmojiReaction, ALLOWED_REACTION_EMOJIS } from './emoji-reaction/index.js';
export type { EmojiReactionInput, EmojiReactionResult } from './emoji-reaction/index.js';

// AI Public Acknowledgment Writer (Gemini Flash Lite) — Comment Bridge DM mode:
// the short public "check your inbox" comment, written in the page persona.
export { generatePublicAck } from './public-ack/index.js';
export type { PublicAckInput } from './public-ack/index.js';

// Message Type Detector (Gemini 2.5 Flash Lite)
export { detectMessageType } from './message-type-detector/index.js';
export type { MessageType, MessageTypeDetectorInput } from './message-type-detector/index.js';

// Smart Keywords Detector (Gemini 2.5 Flash Lite)
export { detectSmartKeywords } from './smart-keywords/index.js';
export type { SmartKeywordResult } from './smart-keywords/index.js';

// Question / Buying-Inquiry Detector (Gemini Flash Lite) — Comment Bridge `questions` mode
export { detectQuestion } from './question-detector/index.js';
export type { QuestionDetectionResult } from './question-detector/index.js';

// Reply-Audience Gate (Gemini Flash Lite) — Comment Bridge free-text "who to reply to" rule
export { evaluateReplyAudience } from './audience-gate/index.js';
export type { AudienceGateResult } from './audience-gate/index.js';

// Reply-Thread Gate (Gemini Flash Lite) — Comment Bridge "AI decides" mode for user→user comment replies
export { evaluateReplyThread } from './reply-thread-gate/index.js';
export type { ReplyThreadGateResult, ReplyThreadGateInput } from './reply-thread-gate/index.js';

// Comment Toxicity Classifier (Gemini 2.5 Flash Lite)
export { classifyCommentToxicity } from './comment-toxicity/index.js';
export type { ToxicityResult, ToxicityCategory, ToxicityCheckFlags } from './comment-toxicity/index.js';

// Comment Media Moderation (Gemini 3 Flash — multimodal vision)
export { classifyCommentMedia } from './comment-media-moderation/index.js';
export type {
    MediaModerationResult,
    MediaModerationFlags,
    MediaViolationCategory,
    MediaInput,
} from './comment-media-moderation/index.js';

// Protocols (Moved)
export {
    getAntiSpamConfig,
    getEngagementConfig,
    getAnticipatorySoulConfig,
    getCommentBridgeConfig
} from '../services/supabase/protocols.js';
