export interface ChatLog {
    id: number;
    page_id: string;
    user_sender_id: string;
    message: string;
    role: 'user' | 'assistant';
    timestamp: string;
    sentiment: string | null;
    message_id?: string | null;
    user_reaction?: string | null;
    tools_used?: string | null;
    skills_used?: string | null;
    metadata?: any;
}

export interface ChatLogInsert {
    page_id: string;
    user_sender_id: string;
    message: string;
    role: 'user' | 'assistant';
    sentiment?: string | null;
    message_id?: string | null;
    tools_used?: string | null;
    skills_used?: string | null;
    metadata?: any;
}

export interface ChatLogUpdate {
    page_id?: string;
    user_sender_id?: string;
    message?: string;
    role?: 'user' | 'assistant';
    timestamp?: string;
    sentiment?: string | null;
    tools_used?: string | null;
    skills_used?: string | null;
    metadata?: any;
}
