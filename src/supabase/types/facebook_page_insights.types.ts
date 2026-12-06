export interface MessengerUserProfile {
  psid: string;
  name: string | null;
  profile_pic: string | null;
  first_seen: string;
  last_seen: string;
  message_count: number;
  locale: string | null;
  platform: string;
}

export interface FacebookPageInsights {
  page_id: string;
  total_ai_messages: number;
  unique_users_count: number;
  tools_utilization: Record<string, number>;
  topics_distribution: Record<string, number>;
  protocol_utilization: Record<string, number>;
  sentiment_positive: number;
  sentiment_neutral: number;
  sentiment_negative: number;
  protocol_urgence: number;
  protocol_anti_spam: number;
  messenger_users: MessengerUserProfile[];
  updated_at: string;
}

export interface FacebookPageInsightsInsert {
  page_id: string;
  total_ai_messages?: number;
  unique_users_count?: number;
  tools_utilization?: Record<string, number>;
  topics_distribution?: Record<string, number>;
  protocol_utilization?: Record<string, number>;
  sentiment_positive?: number;
  sentiment_neutral?: number;
  sentiment_negative?: number;
  protocol_urgence?: number;
  protocol_anti_spam?: number;
  messenger_users?: MessengerUserProfile[];
}

export type FacebookPageInsightsUpdate = Partial<Omit<FacebookPageInsightsInsert, 'page_id'>>;
