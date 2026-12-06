export type ConversationStatus =
  | 'active'
  | 'seen_waiting'
  | 'hesitating'
  | 'abandoned'
  | 'followed_up'
  | 'finished'
  | 'converted'
  | 'cold';

export interface MessengerEngagementStateRow {
  id: string;
  page_id: string;
  sender_id: string;
  last_read_at: string | null;
  last_read_watermark: number | null;
  last_message_at: string | null;
  conversation_status: ConversationStatus;
  status_reason: string | null;
  follow_up_count: number;
  last_follow_up_at: string | null;
  converted_at: string | null;
  finished_at: string | null;
  updated_at: string;
}

export interface MessengerEngagementStateInsert {
  page_id: string;
  sender_id: string;
  conversation_status?: ConversationStatus;
  last_read_at?: string | null;
  last_read_watermark?: number | null;
  last_message_at?: string | null;
  status_reason?: string | null;
  follow_up_count?: number;
  last_follow_up_at?: string | null;
}

export type MessengerEngagementStateUpdate = Partial<Omit<MessengerEngagementStateInsert, 'page_id' | 'sender_id'>>;
