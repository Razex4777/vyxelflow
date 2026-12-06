import { supabase } from './core/client';
import type { PageProtocols, PageProtocolsInsert, PageProtocolsUpdate } from './types/protocols.types';

import { DEFAULT_URGENCE_CONFIG, DEFAULT_ANTI_SPAM_CONFIG, DEFAULT_ENGAGEMENT_CONFIG, DEFAULT_VOICE_CONFIG, DEFAULT_ANTICIPATORY_SOUL_CONFIG, DEFAULT_COMMENT_BRIDGE_CONFIG, DEFAULT_COMMENT_MODERATION_CONFIG } from './types/protocols.types';

export const protocolsService = {
    /**
     * Get protocols configuration for a specific page
     */
    async getProtocolsByPage(pageId: string): Promise<PageProtocols | null> {
        const { data, error } = await (supabase.from('protocols') as any)
            .select('*')
            .eq('page_id', pageId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') return null; // Not found
            console.error('[DB] getProtocolsByPage error:', error.message);
            return null;
        }

        return {
            ...data,
            urgence: { ...DEFAULT_URGENCE_CONFIG, ...data.urgence },
            anti_spam: { ...DEFAULT_ANTI_SPAM_CONFIG, ...data.anti_spam },
            engagement: { ...DEFAULT_ENGAGEMENT_CONFIG, ...data.engagement },
            voice: { ...DEFAULT_VOICE_CONFIG, ...data.voice },
            anticipatory_soul: { ...DEFAULT_ANTICIPATORY_SOUL_CONFIG, ...data.anticipatory_soul },
            comment_bridge: { ...DEFAULT_COMMENT_BRIDGE_CONFIG, ...data.comment_bridge },
            comment_moderation: {
                ...DEFAULT_COMMENT_MODERATION_CONFIG,
                ...data.comment_moderation,
                keyword_filter: { ...DEFAULT_COMMENT_MODERATION_CONFIG.keyword_filter, ...(data.comment_moderation?.keyword_filter || {}) },
                ai_filter: { ...DEFAULT_COMMENT_MODERATION_CONFIG.ai_filter, ...(data.comment_moderation?.ai_filter || {}) },
                pii_protection: { ...DEFAULT_COMMENT_MODERATION_CONFIG.pii_protection, ...(data.comment_moderation?.pii_protection || {}) },
                spam_patterns: { ...DEFAULT_COMMENT_MODERATION_CONFIG.spam_patterns, ...(data.comment_moderation?.spam_patterns || {}) },
                repeat_offender: { ...DEFAULT_COMMENT_MODERATION_CONFIG.repeat_offender, ...(data.comment_moderation?.repeat_offender || {}) },
                coordinated_detection: { ...DEFAULT_COMMENT_MODERATION_CONFIG.coordinated_detection, ...(data.comment_moderation?.coordinated_detection || {}) },
                media_moderation: { ...DEFAULT_COMMENT_MODERATION_CONFIG.media_moderation, ...(data.comment_moderation?.media_moderation || {}) },
                attachment_guard: { ...DEFAULT_COMMENT_MODERATION_CONFIG.attachment_guard, ...(data.comment_moderation?.attachment_guard || {}) },
            },
        } as PageProtocols;
    },

    /**
     * Create or update protocols configuration
     */
    async upsertProtocols(protocols: PageProtocolsInsert | (PageProtocolsUpdate & { page_id: string; user_id: string })): Promise<PageProtocols | null> {
        const { data, error } = await (supabase.from('protocols') as any)
            .upsert(protocols, { onConflict: 'page_id' })
            .select()
            .single();

        if (error) {
            console.error('[DB] upsertProtocols error:', error.message);
            return null;
        }

        return data as PageProtocols;
    },

    /**
     * Update specific protocol settings
     */
    async updateProtocols(pageId: string, updates: PageProtocolsUpdate): Promise<PageProtocols | null> {
        const { data, error } = await (supabase.from('protocols') as any)
            .update({ ...updates, updated_at: new Date().toISOString() })
            .eq('page_id', pageId)
            .select()
            .single();

        if (error) {
            // Handle "no rows returned" as not-found (same as getProtocolsByPage)
            if (error.code === 'PGRST116') return null;
            console.error('[DB] updateProtocols error:', error.message);
            return null;
        }

        return data as PageProtocols;
    }
};
