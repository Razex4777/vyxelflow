import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

export type SoulDecision = 'FOLLOW_UP' | 'WAIT' | 'FINISHED' | 'ESCALATE';
export type StrategyKey = 'guidance' | 'reassurance' | 'progress_summary' | 'resource' | 'human_help';

export interface SoulScore {
  decision: SoulDecision;
  confidence: number;
  current_goal: string;
  mission_progress: number;
  blocker_key: string;
  blocker_summary: string;
  urgency: number;
  confusion: number;
  trust_gap: number;
  emotional_risk: number;
  safe_deadline_minutes: number;
  recommended_strategies: StrategyKey[];
  reasoning: string;
}

export interface SoulMission {
  key: string;
  purpose: string;
  success_definition: string;
}

export interface ContactConstitution {
  timezone: string;
  quiet_hours_start: number;
  quiet_hours_end: number;
  max_proactive_per_7d: number;
  min_gap_hours: number;
  auto_send_min_confidence: number;
  sensitive_topics: string[];
}

export interface NudgeLabConfig {
  enabled: boolean;
  exploration_rate: number;
  min_samples: number;
  approved_strategies: StrategyKey[];
}

export interface GovernanceConfig {
  enabled: boolean;
  min_samples: number;
  negative_rate_threshold: number;
}

export interface SoulConfig {
  enabled: boolean;
  wait_hours: number;
  max_repetitions: number;
  repetition_interval_hours: number;
  custom_instruction: string | null;
  mission: SoulMission;
  constitution: ContactConstitution;
  nudge_lab: NudgeLabConfig;
  director_governance: GovernanceConfig;
}

export interface ProtocolRow { page_id: string; anticipatory_soul: unknown; voice: Record<string, unknown> | null }
export interface EngagementState {
  id: string; page_id: string; sender_id: string; conversation_status: string;
  follow_up_count: number; last_follow_up_at: string | null; last_read_at: string;
  last_message_at: string | null; do_not_nudge: boolean;
  // V3 lease + scheduling + intelligence columns (migration 20260711143000).
  // processing_token is nullable — release_anticipatory_soul_claim resets it to null.
  processing_token: string | null;
  processing_until: string | null;
  next_evaluation_at: string | null;
  soul_score: Record<string, unknown> | null;
  soul_strategy: string | null;
  soul_last_decision: string | null;
  soul_last_evaluated_at: string | null;
}
export interface ChatMessage { role: string; content: string; timestamp: string | null }
export interface StrategyStat { strategy: StrategyKey; attempts: number; successes: number; negatives: number }
export interface PageContext {
  accessToken: string;
  ownerId: string;
  pageName: string;
  systemPrompt: string | null;
  preferredLanguage: string;
  conversationStyle: string;
}
export interface RuntimeEnv {
  SUPABASE_URL: string; SUPABASE_SERVICE_ROLE_KEY: string; VYXELFLOW_INTERNAL_SECRET: string;
  GEMINI_API_KEY?: string; GEMINI_API_KEYS?: string;
}
export interface RunCounters { pages: number; candidates: number; sent: number; escalated: number; blocked: number; errors: number }
export type Database = SupabaseClient;
