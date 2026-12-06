// Re-export all types
export * from './plans.types';
export * from './profiles.types';
export * from './subscriptions.types';
export * from './facebook_page.types';
export * from './chat_log.types';
export * from './chatbot_settings.types';
export * from './messenger_user.types';
export * from './blacklisted_user.types';
export * from './protocols.types';
export * from './webhook.types';
export * from './ui.types';
export * from './facebook_page_insights.types';
export * from './edge_mcp.types';
export * from './user_agent_config.types';
export * from './messenger_engagement_state.types';
export * from './message_processing_status.types';
export * from './pending_registration.types';
export * from './dashboard_agent_log.types';
export * from './token_usage.types';
export * from './knowledge.types';

// Database schema type for Supabase client
import type { Plan, PlanInsert, PlanUpdate } from './plans.types';
import type { Profile, ProfileInsert, ProfileUpdate } from './profiles.types';
import type { Subscription, SubscriptionInsert, SubscriptionUpdate } from './subscriptions.types';
import type { FacebookPage, FacebookPageInsert, FacebookPageUpdate } from './facebook_page.types';
import type { ChatLog, ChatLogInsert, ChatLogUpdate } from './chat_log.types';
import type { ChatbotSettings, ChatbotSettingsInsert, ChatbotSettingsUpdate } from './chatbot_settings.types';
import type { BlacklistedUser, BlacklistedUserInsert } from './blacklisted_user.types';
import type { MessengerUser, MessengerUserInsert, MessengerUserUpdate } from './messenger_user.types';
import type { PageProtocols, PageProtocolsInsert, PageProtocolsUpdate, UrgenceTicket, UrgenceTicketInsert, UrgenceTicketUpdate } from './protocols.types';
import type { FacebookPageInsights, FacebookPageInsightsInsert, FacebookPageInsightsUpdate } from './facebook_page_insights.types';
import type { EdgeMcpRow, EdgeMcpInsert, EdgeMcpUpdate } from './edge_mcp.types';
import type { UserAgentConfigRow, UserAgentConfigInsert, UserAgentConfigUpdate } from './user_agent_config.types';
import type { MessengerEngagementStateRow, MessengerEngagementStateInsert, MessengerEngagementStateUpdate } from './messenger_engagement_state.types';
import type { MessageProcessingStatusRow, MessageProcessingStatusInsert, MessageProcessingStatusUpdate } from './message_processing_status.types';
import type { PendingRegistrationRow, PendingRegistrationInsert, PendingRegistrationUpdate } from './pending_registration.types';
import type { DashboardAgentLog, DashboardAgentLogInsert, DashboardAgentLogUpdate } from './dashboard_agent_log.types';
import type { TokenUsage, TokenUsageInsert, TokenUsageUpdate } from './token_usage.types';
import type { KnowledgeGap, KnowledgeGapInsert, KnowledgeGapUpdate, KnowledgeBaseEntry, KnowledgeBaseInsert, KnowledgeBaseUpdate } from './knowledge.types';

export interface Database {
  public: {
    Tables: {
      plans: {
        Row: Plan;
        Insert: PlanInsert;
        Update: PlanUpdate;
        Relationships: any[];
      };
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: any[];
      };
      subscriptions: {
        Row: Subscription;
        Insert: SubscriptionInsert;
        Update: SubscriptionUpdate;
        Relationships: any[];
      };
      facebook_pages: {
        Row: FacebookPage;
        Insert: FacebookPageInsert;
        Update: FacebookPageUpdate;
        Relationships: any[];
      };
      chat_logs: {
        Row: ChatLog;
        Insert: ChatLogInsert;
        Update: ChatLogUpdate;
        Relationships: any[];
      };
      chatbot_settings: {
        Row: ChatbotSettings;
        Insert: ChatbotSettingsInsert;
        Update: ChatbotSettingsUpdate;
        Relationships: any[];
      };
      blacklisted_users: {
        Row: BlacklistedUser;
        Insert: BlacklistedUserInsert;
        Update: Partial<BlacklistedUserInsert>;
        Relationships: any[];
      };
      messenger_users: {
        Row: MessengerUser;
        Insert: MessengerUserInsert;
        Update: MessengerUserUpdate;
        Relationships: any[];
      };
      protocols: {
        Row: PageProtocols;
        Insert: PageProtocolsInsert;
        Update: PageProtocolsUpdate;
        Relationships: any[];
      };
      facebook_page_insights: {
        Row: FacebookPageInsights;
        Insert: FacebookPageInsightsInsert;
        Update: FacebookPageInsightsUpdate;
        Relationships: any[];
      };
      edge_mcp: {
        Row: EdgeMcpRow;
        Insert: EdgeMcpInsert;
        Update: EdgeMcpUpdate;
        Relationships: any[];
      };
      user_agent_config: {
        Row: UserAgentConfigRow;
        Insert: UserAgentConfigInsert;
        Update: UserAgentConfigUpdate;
        Relationships: any[];
      };
      messenger_engagement_state: {
        Row: MessengerEngagementStateRow;
        Insert: MessengerEngagementStateInsert;
        Update: MessengerEngagementStateUpdate;
        Relationships: any[];
      };
      message_processing_status: {
        Row: MessageProcessingStatusRow;
        Insert: MessageProcessingStatusInsert;
        Update: MessageProcessingStatusUpdate;
        Relationships: any[];
      };
      pending_registrations: {
        Row: PendingRegistrationRow;
        Insert: PendingRegistrationInsert;
        Update: PendingRegistrationUpdate;
        Relationships: any[];
      };
      dashboard_agent_logs: {
        Row: DashboardAgentLog;
        Insert: DashboardAgentLogInsert;
        Update: DashboardAgentLogUpdate;
        Relationships: any[];
      };
      token_usage: {
        Row: TokenUsage;
        Insert: TokenUsageInsert;
        Update: TokenUsageUpdate;
        Relationships: any[];
      };
      knowledge_gaps: {
        Row: KnowledgeGap;
        Insert: KnowledgeGapInsert;
        Update: KnowledgeGapUpdate;
        Relationships: any[];
      };
      knowledge_base: {
        Row: KnowledgeBaseEntry;
        Insert: KnowledgeBaseInsert;
        Update: KnowledgeBaseUpdate;
        Relationships: any[];
      };
      urgence_tickets: {
        Row: UrgenceTicket;
        Insert: UrgenceTicketInsert;
        Update: UrgenceTicketUpdate;
        Relationships: any[];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_sentiment_counts: {
        Args: { p_page_id: string };
        Returns: { positive: number; neutral: number; negative: number; total: number }[];
      };
      get_ai_messages_by_bucket: {
        Args: { p_user_id: string; p_bucket: string; p_start_date: string; p_end_date: string };
        Returns: { bucket: string; msg_count: number }[];
      };
      get_token_usage_by_bucket: {
        Args: { p_user_id: string; p_bucket: string; p_start_date: string; p_end_date: string };
        Returns: { bucket: string; input_tokens: number; output_tokens: number; total_tokens: number; call_count: number }[];
      };
      upsert_token_usage: {
        Args: {
          p_user_id: string;
          p_source: string;
          p_page_id?: string | null;
          p_input_tokens?: number;
          p_output_tokens?: number;
          p_total_tokens?: number;
          p_metadata?: Record<string, unknown> | null;
        };
        Returns: void;
      };
      cascade_delete_page_data: {
        Args: { p_page_id: string };
        Returns: { success: boolean; deleted?: Record<string, number>; error?: string };
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
