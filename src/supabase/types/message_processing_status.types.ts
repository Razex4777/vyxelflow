export interface MessageProcessingStatusRow {
  psid: string;
  message_mid: string | null;
  status: 'processing' | 'done';
  created_at: string;
  updated_at: string;
}

export interface MessageProcessingStatusInsert {
  psid: string;
  message_mid?: string | null;
  status?: 'processing' | 'done';
}

export type MessageProcessingStatusUpdate = Partial<Omit<MessageProcessingStatusInsert, 'psid'>>;
