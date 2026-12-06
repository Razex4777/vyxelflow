import { supabase } from './core';
import type { ChatbotSettings, ChatbotSettingsUpdate } from './types';

export const chatbotSettingsService = {
    /**
     * Get chatbot settings for a specific Facebook page
     */
    async getSettings(pageId: string): Promise<ChatbotSettings | null> {
        const { data, error } = await supabase
            .from('chatbot_settings')
            .select('*')
            .eq('page_id', pageId)
            .single();

        if (error && error.code !== 'PGRST116') throw error;
        return data;
    },

    /**
     * Create default settings for a new page
     * Note: Engagement settings (reactions, quick_replies, TTS) are now in protocols.engagement
     */
    async createDefaultSettings(pageId: string): Promise<ChatbotSettings> {
        const { data, error } = await supabase
            .from('chatbot_settings')
            // @ts-ignore: bypass strict generic check
            .upsert({
                page_id: pageId,
                is_custom_prompt_enabled: false,
                system_prompt_custom: '',
                preferred_language: 'ar_DZ',
                conversation_style: 'friendly',
                auto_blacklist_enabled: false,
                chatbot_active: true
            } as any, { onConflict: 'page_id' })
            .select()
            .single();

        if (error) throw error;
        if (!data) throw new Error('Failed to create default settings');
        return data;
    },

    /**
     * Update chatbot settings
     */
    async updateSettings(pageId: string, updates: ChatbotSettingsUpdate): Promise<ChatbotSettings> {
        const { data, error } = await supabase
            .from('chatbot_settings')
            // @ts-ignore: bypass strict generic check
            .update({
                ...updates,
                updated_at: new Date().toISOString()
            } as any)
            .eq('page_id', pageId)
            .select()
            .single();

        if (error) throw error;
        if (!data) throw new Error('Failed to update settings');
        return data;
    }
};
