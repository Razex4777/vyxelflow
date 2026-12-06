/**
 * Token usage tracking types — daily-aggregated Gemini token consumption.
 * One row per (user_id, source, page_id, usage_date). Tokens accumulate via upsert.
 * Source: messenger (FB page chatbot), dashboard_agent (in-app AI), tts, urgent_protocol
 */

export type TokenUsageSource = 'messenger' | 'dashboard_agent' | 'tts' | 'urgent_protocol';

export interface TokenUsage {
  id: number;
  user_id: string;
  page_id: string | null;
  source: TokenUsageSource;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  usage_date: string;
  call_count: number;
  created_at: string;
  metadata: Record<string, unknown> | null;
}

export interface TokenUsageInsert {
  id?: never;
  user_id: string;
  page_id?: string | null;
  source: TokenUsageSource;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  usage_date?: string;
  call_count?: number;
  created_at?: string;
  metadata?: Record<string, unknown> | null;
}

export interface TokenUsageUpdate {
  user_id?: string;
  page_id?: string | null;
  source?: TokenUsageSource;
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  usage_date?: string;
  call_count?: number;
  metadata?: Record<string, unknown> | null;
}
