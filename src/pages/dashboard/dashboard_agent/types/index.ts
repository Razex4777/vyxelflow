/**
 * Dashboard AI Agent — TypeScript Interfaces
 *
 * All types used across the agent panel: messages, tool calls,
 * file uploads, streaming state, context, and configuration.
 */

// ═══════════════════════════════════════════════════════════════
// MESSAGE TYPES
// ═══════════════════════════════════════════════════════════════

import type { SubagentRun } from './subagent';

export type MessageRole = 'user' | 'assistant' | 'system';

/**
 * ContentBlock — Represents a single unit in an interleaved message.
 * Assistant messages are built as a sequence of blocks:
 *   text → tools → text → tools → text (think → act → think → act pattern)
 *   A 'question' block pauses execution for human-in-the-loop input.
 */
export type ContentBlock =
  | { type: 'text'; text: string }
  | {
      type: 'reasoning';
      text: string;
      /** ms timestamp when the first reasoning token arrived. Lets the UI render a live "thinking… 4.2s" counter. */
      startedAt?: number;
      /** ms timestamp when reasoning finished (next block started or stream ended). */
      completedAt?: number;
      /** Number of reasoning deltas received from the provider — surfaced as "47 chunks" so users can see the model really thought. */
      chunkCount?: number;
    }
  | { type: 'tool_group'; toolCalls: AgentToolCall[] }
  | { type: 'question'; question: HumanQuestion }
  | { type: 'subagent'; subagent: SubagentRun }
  | { type: 'wait'; reason: string; delaySeconds: number; startedAt: number; completed?: boolean };

/** A single question item (used in both single and batch modes) */
export interface QuestionItem {
  question: string;
  type: 'text' | 'boolean' | 'options';
  options?: string[];
}

/** Human-in-the-loop question data attached to a 'question' ContentBlock */
export interface HumanQuestion {
  question: string;
  type: 'text' | 'boolean' | 'options';
  options?: string[];
  toolCallId: string;
  answered: boolean;
  answer?: string;
  /** Batch mode: array of sub-questions displayed as "1 of N" */
  questions?: QuestionItem[];
  /** Batch mode: collected answers keyed by question index */
  answers?: Record<number, string>;
}

/**
 * MediaAttachment — Persistent file attachment on a message.
 * Stores a data URI (base64) so it survives page reloads and DB persistence.
 * Legacy messages may still have plain string[] in mediaUrls for backward compat.
 */
export interface MediaAttachment {
  /** Renderable URL — data URI for persistence, or blob: for live session */
  url: string;
  /** Public Supabase Storage URL — used by vyxel_send_media to forward files to customers */
  publicUrl?: string;
  /** MIME type (e.g. "image/png", "video/mp4", "application/pdf") */
  mimeType: string;
  /** Original file name */
  fileName: string;
  /** File type category */
  fileType: UploadFileType;
}

export interface AgentMessage {
  id: string;
  role: MessageRole;
  content: string;
  /** @deprecated Use mediaAttachments instead. Kept for backward compat with old DB rows. */
  mediaUrls?: string[];
  /** Rich media attachments with type metadata and persistent URLs */
  mediaAttachments?: MediaAttachment[];
  toolsUsed?: string[];
  /** Objects of agent skills that were loaded into context for this response, including full content */
  skillsUsed?: { name: string; content: string; description?: string }[];
  /** Live tool call cards attached to this message (legacy flat list) */
  toolCalls?: AgentToolCall[];
  /** Interleaved content blocks for step-by-step rendering (text → tools → text → ...) */
  contentBlocks?: ContentBlock[];
  metadata?: Record<string, unknown>;
  createdAt: string;
  /** True while this message is still being streamed */
  isStreaming?: boolean;
  /** Base64 audio content if speech generation was successful */
  audioBase64?: string;
  /** Mime type for the generated audio */
  audioMimeType?: string;
  /** Total response duration in milliseconds (from send to final token) */
  responseDurationMs?: number;
}

// ═══════════════════════════════════════════════════════════════
// TOOL CALL TYPES
// ═══════════════════════════════════════════════════════════════

export type ToolCallStatus = 'pending' | 'running' | 'success' | 'error' | 'requires_approval';

export interface AgentToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: ToolCallStatus;
  result?: string;
  startedAt: number;
  completedAt?: number;
  /** Original args for re-execution after approval (set when status is 'requires_approval') */
  approvalArgs?: Record<string, unknown>;
  /** Provider name from the approval response */
  approvalProvider?: string;
}

// ═══════════════════════════════════════════════════════════════
// FILE UPLOAD TYPES
// ═══════════════════════════════════════════════════════════════

export type UploadFileType = 'image' | 'video' | 'document';

export interface UploadedFile {
  id: string;
  file: File;
  type: UploadFileType;
  previewUrl: string;
  base64?: string;
  mimeType: string;
}

export const FILE_UPLOAD_CONFIG = {
  maxFileSize: 20 * 1024 * 1024, // 20MB
  maxFilesPerMessage: 5,
  acceptedTypes: [
    'image/*',
    'video/*',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
  ],
} as const;

// ═══════════════════════════════════════════════════════════════
// STREAMING STATE
// ═══════════════════════════════════════════════════════════════

export type AgentStatus =
  | 'idle'
  | 'thinking'
  | 'loading_skills'
  | 'streaming'
  | 'tool_calling'
  | 'hiring_subagents'
  | 'awaiting_subagents'
  | 'awaiting_user'
  | 'requires_approval'
  | 'requires_setup'
  | 'error'
  | 'waiting';

export interface StreamingState {
  status: AgentStatus;
  currentText: string;
  activeToolCalls: AgentToolCall[];
  agenticDepth: number;
  /** Error classification — set when status is 'error' */
  errorType?: 'token_limit_exceeded' | 'rate_limited' | 'generic';
  /** Additional error metadata (e.g. token usage, reset time) */
  errorMeta?: Record<string, unknown>;
  /** Waiting metadata — set when status is 'waiting' */
  waitMeta?: { reason: string; delaySeconds: number; startedAt: number; task: string };
  /** Progress meta for subagent orchestration — set when status is 'hiring_subagents' or 'awaiting_subagents' */
  subagentProgress?: { completed: number; total: number };
}

// ═══════════════════════════════════════════════════════════════
// CONTEXT TYPES
// ═══════════════════════════════════════════════════════════════

export interface RouteContext {
  path: string;
  description: string;
  dataSummary?: string;
}

export interface OwnerContext {
  name: string;
  email: string;
  planName: string;
}

// ── Page Identity & Data ──

export interface PageLocationContext {
  city?: string;
  country?: string;
  street?: string;
  state?: string;
  zip?: string;
}

/** @deprecated Feed data now available via vyxel_browse_feed and vyxel_get_post_details built-in tools */
export interface PageTopPost {
  type: string;
  message: string | null;
  likes: number;
  comments: number;
  shares: number;
  engagementScore: number;
  permalink: string;
  createdAt: string;
}

export interface PageContext {
  // Identity
  pageId: string;
  pageName: string;
  about?: string | null;
  bio?: string | null;
  description?: string | null;
  mission?: string | null;
  category?: string | null;
  companyOverview?: string | null;
  founded?: string | null;
  generalInfo?: string | null;

  // Metrics
  fanCount?: number | null;
  followersCount?: number | null;
  talkingAboutCount?: number | null;
  wereHereCount?: number | null;
  ratingCount?: number | null;
  overallStarRating?: number | null;

  // Contact
  website?: string | null;
  phone?: string | null;
  emails?: string[] | null;
  singleLineAddress?: string | null;
  whatsappNumber?: string | null;
  hours?: Record<string, string> | null;

  // Location
  location?: PageLocationContext | null;

  // Status
  isVerified?: boolean;
  botActive?: boolean;
  isPublished?: boolean;

  // Visual
  pictureUrl?: string | null;
  coverUrl?: string | null;

  // Social
  link?: string | null;
  username?: string | null;

  // Custom prompt (from chatbot_settings)
  customPrompt?: string;
  customPromptEnabled?: boolean;

  // Chatbot settings from chatbot_settings table
  preferredLanguage?: string;
  conversationStyle?: string;
}

// ── Chatbot Settings Context ──

/** @deprecated Removed from context — use vyxel_manage_chatbot tool instead */
export interface ChatbotSettingsContext {
  preferredLanguage: string;
  conversationStyle: string;
  temperature: number;
  chatbotActive: boolean;
  autoBlacklistEnabled: boolean;
  isCustomPromptEnabled: boolean;
  systemPromptCustom: string | null;
}

/** Minimal custom prompt data (kept for Layer 9 custom prompt context) */
export interface CustomPromptContext {
  text: string | null;
  enabled: boolean;
  /** Preferred language for the chatbot (e.g. 'en', 'fr', 'es') */
  preferredLanguage?: string;
  /** Conversation style (e.g. 'formal', 'casual', 'friendly') */
  conversationStyle?: string;
  /** Temperature for generation (0–2), overrides default if set */
  temperature?: number;
}

// ── Protocols Context ──

export interface ProtocolSummary {
  enabled: boolean;
  [key: string]: unknown;
}

export interface ProtocolsContext {
  urgence: ProtocolSummary & {
    adminEmail?: string;
    priorityThreshold?: string;
  };
  antiSpam: ProtocolSummary & {
    autoBlockSentiment?: boolean;
    autoBlockRepetitive?: boolean;
    sensitivityThreshold?: number;
    burstEnabled?: boolean;
    maxBurstMessages?: number;
    timeoutDurationMinutes?: number;
  };
  engagement: ProtocolSummary & {
    reactionsEnabled?: boolean;
    reactionProbability?: number;
    quickRepliesEnabled?: boolean;
    ttsMode?: string;
  };
  anticipatorySoul: ProtocolSummary & {
    waitHours?: number;
    maxRepetitions?: number;
    customInstruction?: string | null;
  };
  commentBridge: ProtocolSummary & {
    keywords?: string[];
    publicReply?: string;
    aiFiltering?: boolean;
  };
}

// ── Analytics Context ──

export interface AnalyticsContext {
  totalAiMessages: number;
  uniqueUsersCount: number;
  sentimentPositive: number;
  sentimentNeutral: number;
  sentimentNegative: number;
  topicsDistribution: Record<string, number>;
  protocolUtilization: Record<string, number>;
  protocolUrgence: number;
  protocolAntiSpam: number;
}

// ── Activity Context ──

export interface RecentConversationUser {
  userPsid: string;
  userName: string | null;
  lastMessage: string;
  lastTimestamp: string;
  messageCount: number;
}

export interface RecentNotification {
  type: string;
  title: string;
  body: string;
  severity: string;
  createdAt: string;
}

export interface BlacklistedUserSummary {
  userPsid: string;
  reason: string | null;
  createdAt: string;
}

/** A single message in a conversation thread (both user and assistant). */
export interface ConversationMessage {
  role: 'user' | 'assistant';
  message: string;
  timestamp: string;
  sentiment: string | null;
  toolsUsed: string | null;
}

/** Full conversation thread for a single user (last N messages). */
export interface ConversationThread {
  userPsid: string;
  userName: string | null;
  messages: ConversationMessage[];
}

export interface ActivityContext {
  recentConversations: RecentConversationUser[];
  /** Full conversation threads for the last 3 users (both user + assistant messages). */
  conversationThreads: ConversationThread[];
  unreadNotificationsCount: number;
  recentNotifications: RecentNotification[];
  blacklistedUsers: BlacklistedUserSummary[];
}

// ── Provider Tool Summary (from edge_mcp + user_agent_config — NO config/secrets) ──

export interface ProviderToolSummary {
  toolName: string;
  displayName: string | null;
  description: string | null;
  overviewTagline?: string | null;
  overviewFeatures?: { title: string; description: string }[];
  overviewUseCases?: string[];
  setupSteps?: { title: string; text: string }[];
  quickRules?: string[];
  /** Whether this provider is enabled for the current user */
  isEnabled: boolean;
}

// ── Enriched Context (fetched from Supabase) ──

export interface EnrichedContext {
  analytics: AnalyticsContext | null;
  activity: ActivityContext | null;
  /** Minimal custom prompt data from chatbot_settings (for Layer 9) */
  customPrompt: CustomPromptContext | null;
  /** Voice name configured in engagement protocol for live calls */
  liveVoice?: string;
}

// ── Master Agent Context ──

export interface AgentContext {
  owner: OwnerContext;
  page: PageContext | null;
  route: RouteContext;
  enriched: EnrichedContext | null;
  subagents: SubagentRun[];
}

// ═══════════════════════════════════════════════════════════════
// MCP TYPES (Frontend Mirror of Backend)
// ═══════════════════════════════════════════════════════════════

export interface McpToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface McpToolResult {
  success: boolean;
  content: string;
  isError?: boolean;
  status?: string;
}

// ═══════════════════════════════════════════════════════════════
// GEMINI TYPES
// ═══════════════════════════════════════════════════════════════

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string; // base64
  };
  functionCall?: {
    name: string;
    args: Record<string, unknown>;
    thought_signature?: string;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
}

export interface GeminiMessage {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

// ═══════════════════════════════════════════════════════════════
// CHAT HOOK TYPES
// ═══════════════════════════════════════════════════════════════

export interface SendMessageOptions {
  text: string;
  files?: UploadedFile[];
  hideInUI?: boolean;
  /** Send the text to the model but don't render (or persist) a user bubble.
   *  The assistant response still streams into the UI — used by the
   *  "Resume" action on interrupted turns so it continues in place
   *  instead of posting a visible [SYSTEM RESUME] instruction message. */
  hideUserBubble?: boolean;
  /** Continue streaming INTO this existing assistant message instead of
   *  creating a new bubble. Used by Resume: the interrupted message's
   *  contentBlocks are kept and new blocks append to the same card. */
  resumeMessageId?: string;
  /** Optional turn metadata attached to both user and assistant messages. */
  metadata?: Record<string, unknown>;
}

/** Debug context snapshot (temporary — for ContextDebugPanel) */
export interface DebugContext {
  context: AgentContext;
  systemInstruction: string;
  mcpToolCount: number;
  availableSkills?: { name: string; description: string; category?: string; score?: number; is_built_in?: boolean; is_enabled?: boolean; source?: string }[];
  lastLoadedSkills?: { name: string; description: string; category?: string; source: 'platform' | 'custom'; content: string; is_built_in?: boolean }[];
  enabledSkills?: { name: string; is_built_in: boolean; source: string }[];
}

export interface UseAgentChatReturn {
  messages: AgentMessage[];
  mcpTools: McpToolDeclaration[];
  streamingState: StreamingState;
  sendMessage: (options: SendMessageOptions) => Promise<boolean>;
  clearHistory: () => Promise<void>;
  /** Abort in-progress stream and reset state */
  stop: () => void;
  /** Resume the agentic loop after a human-in-the-loop answer */
  submitHumanAnswer: (toolCallId: string, answer: string) => Promise<void>;
  isReady: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fileUpload: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  routeContext: any;
  /** Temporary debug data — remove after verification */
  debugContext: DebugContext;
  /** Approve a pending tool call */
  approveToolCall: (toolCallId: string, args: Record<string, unknown>) => void;
  /** Reject a pending tool call */
  rejectToolCall: (toolCallId: string) => void;
  /** Append a message from voice input/output directly to history */
  pushVoiceMessage: (role: 'user' | 'assistant', text: string) => void;
  /** Currently selected AI model ID */
  selectedModel: string;
  /** Update the selected AI model */
  setSelectedModel: (model: string) => void;
}

// ═══════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════

/** Available models for the dashboard agent's runtime selector */
export interface AgentModelOption {
  /** Model ID sent to the backend (e.g. 'gemini-3.1-pro', 'deepseek-chat') */
  id: string;
  /** Human-readable label for the dropdown */
  label: string;
  /** Short provider tag shown as badge */
  provider: 'gemini' | 'deepseek' | 'nvidia' | 'kimi';
  /** Which client to use — 'gemini' for direct proxy, 'vyxelflow' for OpenAI gateway */
  client: 'gemini' | 'vyxelflow';
  /** Optional description shown on hover */
  description?: string;
}

export const AGENT_MODELS: AgentModelOption[] = [
  {
    id: 'gemini-3.1-pro',
    label: 'Gemini 3.1 Pro',
    provider: 'gemini',
    client: 'vyxelflow',
    description: 'Best for complex reasoning and tool use (VyxelFlow)',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini Flash Lite',
    provider: 'gemini',
    client: 'gemini',
    description: 'Official Google API — fast and lightweight',
  },
  {
    id: 'deepseek-chat',
    label: 'DeepSeek V4',
    provider: 'deepseek',
    client: 'vyxelflow',
    description: 'DeepSeek V4 — fast and capable',
  },
  {
    id: 'deepseek-reasoner',
    label: 'DeepSeek V4 Reasoning',
    provider: 'deepseek',
    client: 'vyxelflow',
    description: 'DeepSeek V4 — deep reasoning with chain-of-thought',
  },
  {
    id: 'deepseek-chat-search',
    label: 'DeepSeek V4 + Search',
    provider: 'deepseek',
    client: 'vyxelflow',
    description: 'DeepSeek V4 with live web search augmentation',
  },
  {
    id: 'deepseek-reasoner-search',
    label: 'DeepSeek V4 Reasoning + Search',
    provider: 'deepseek',
    client: 'vyxelflow',
    description: 'Deep reasoning with chain-of-thought + live web search',
  },
  {
    id: 'kimi-k2.6',
    label: 'Kimi K2.6',
    provider: 'kimi',
    client: 'vyxelflow',
    description: 'Reverse-proxy (off NVIDIA) — Kimi K2.6, clean tools, no queue',
  },
  // ── NVIDIA NIM (official OpenAI-compatible API — native tools + streaming) ──
  // Routed through the vyxelflow client → /v1/playground/chat/completions →
  // worker handleNvidia → integrate.api.nvidia.com. Free tier = 40 RPM shared.
  // These 5 were empirically verified (test-nvidia-probe.mjs) to be available
  // on the account key AND start streaming in under ~1.5s. TTFB shown in desc.
  {
    id: 'stepfun-ai/step-3.7-flash',
    label: 'Step 3.7 Flash',
    provider: 'nvidia',
    client: 'vyxelflow',
    description: 'NVIDIA NIM — StepFun Step 3.7 Flash, ~380 tok/s, 256K ctx, reliable tools',
  },
  {
    id: 'minimaxai/minimax-m3',
    label: 'MiniMax M3',
    provider: 'nvidia',
    client: 'vyxelflow',
    description: 'NVIDIA NIM — MiniMax M3, fast reasoning + tools (~0.6s TTFB)',
  },
  {
    id: 'z-ai/glm-5.2',
    label: 'GLM 5.2',
    provider: 'nvidia',
    client: 'vyxelflow',
    description: 'NVIDIA NIM — Zhipu GLM 5.2, fast + tool-capable (~0.7s TTFB)',
  },
  {
    id: 'openai/gpt-oss-120b',
    label: 'GPT-OSS 120B',
    provider: 'nvidia',
    client: 'vyxelflow',
    description: 'NVIDIA NIM — OpenAI GPT-OSS 120B open-weight (~0.8s TTFB)',
  },
  {
    id: 'meta/llama-4-maverick-17b-128e-instruct',
    label: 'Llama 4 Maverick',
    provider: 'nvidia',
    client: 'vyxelflow',
    description: 'NVIDIA NIM — Meta Llama 4 Maverick, fast + tool-capable (~0.8s TTFB)',
  },
  {
    id: 'moonshotai/kimi-k2.6',
    label: 'Kimi K2.6 (NIM)',
    provider: 'nvidia',
    client: 'vyxelflow',
    description: 'NVIDIA NIM — Kimi K2.6, capable but slower (~2.7s TTFB)',
  },
];

/** Default model ID (first in the list) */
export const DEFAULT_AGENT_MODEL = AGENT_MODELS[0].id;

export const AGENT_CONFIG = {
  model: import.meta.env.VITE_AI_PROVIDER === 'gemini' ? 'gemini-3.5-flash-lite' : (import.meta.env.VITE_DASHBOARD_AGENT_MODEL || DEFAULT_AGENT_MODEL),
  fallbackModel: import.meta.env.VITE_DASHBOARD_AGENT_FALLBACK_MODEL || null,
  maxAgenticDepth: 6,
  historyLimit: 20,
  maxOutputTokens: 8192,
  topP: 0.95,
  topK: 40,
  rateLimitMs: 2000, // Min 2s between requests
} as const;
