/**
 * Dashboard Agent Logs — Supabase Type Definitions
 * Table: public.dashboard_agent_logs
 *
 * Stores conversation history between the business owner
 * and the AI Vyxel agent in the dashboard sidebar.
 */

export type DashboardAgentRole = 'user' | 'assistant' | 'system';

/** Row type — what you get back from a SELECT */
export interface DashboardAgentLog {
  id: string;
  profile_id: string;
  page_id: string | null;
  role: DashboardAgentRole;
  content: string;
  media_urls: string[] | null;
  tools_used: string | null;
  skills_used: string[] | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

/** Insert type — what you send for an INSERT */
export interface DashboardAgentLogInsert {
  id?: string;
  profile_id: string;
  page_id?: string | null;
  role: DashboardAgentRole;
  content: string;
  media_urls?: string[] | null;
  tools_used?: string | null;
  skills_used?: string[] | null;
  metadata?: Record<string, unknown>;
  created_at?: string;
}

/** Update type — what you send for an UPDATE (all fields optional) */
export interface DashboardAgentLogUpdate {
  id?: string;
  profile_id?: string;
  page_id?: string | null;
  role?: DashboardAgentRole;
  content?: string;
  media_urls?: string[] | null;
  tools_used?: string | null;
  skills_used?: string[] | null;
  metadata?: Record<string, unknown>;
  created_at?: string;
}
