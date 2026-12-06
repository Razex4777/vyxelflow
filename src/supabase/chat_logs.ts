import { supabase } from './core';
import type { ChatLog, ChatLogInsert } from './types';

export const chatLogsService = {
    /**
     * Get chat history for a specific page and user
     */
    async getChatHistory(pageId: string, userSenderId: string): Promise<ChatLog[]> {
        const { data, error } = await supabase
            .from('chat_logs')
            .select('*')
            .eq('page_id', pageId)
            .eq('user_sender_id', userSenderId)
            .order('timestamp', { ascending: true });

        if (error) throw error;
        return data || [];
    },

    /**
     * Add a new message to the chat log
     */
    async logMessage(log: ChatLogInsert): Promise<ChatLog> {
        const { data, error } = await supabase
            .from('chat_logs')
            .insert(log as any)
            .select()
            .single();

        if (error) throw error;
        return data;
    }
};
