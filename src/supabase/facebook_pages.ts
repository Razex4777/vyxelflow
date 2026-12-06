import { supabase } from './core';
import type { FacebookPage, FacebookPageUpdate } from './types';

export const facebookPagesService = {
    supabase,
    /**
     * Get all connected Facebook pages for the current user
     */
    async getPages(): Promise<FacebookPage[]> {
        const { data, error } = await supabase
            .from('facebook_pages')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    },

    /**
     * Get a specific Facebook page by ID
     */
    async getPageById(pageId: string): Promise<FacebookPage | null> {
        const { data, error } = await supabase
            .from('facebook_pages')
            .select('*')
            .eq('page_id', pageId)
            .maybeSingle();

        if (error) throw error;
        return data;
    },

    /**
     * Update page information
     */
    async updatePage(pageId: string, updates: FacebookPageUpdate): Promise<FacebookPage> {
        const { data, error } = await (supabase as any)
            .from('facebook_pages')
            .update({
                ...updates,
                updated_at: new Date().toISOString()
            })
            .eq('page_id', pageId)
            .select()
            .maybeSingle();

        if (error) throw error;
        return data as FacebookPage;
    },

    /**
     * Delete a page connection AND all associated data (cascade).
     * Calls the cascade_delete_page_data RPC which wipes 35 page-scoped
     * tables (KB, protocols, director, urgence, chat logs, bot config,
     * voice personas, studio, moderation, etc.) + the facebook_pages row.
     */
    async deletePage(pageId: string): Promise<void> {
        // (supabase as any) — typed rpc() collapses to never with the hand-maintained
        // Database type; same idiom as every other rpc call site in src/supabase.
        const { data, error } = await (supabase as any).rpc('cascade_delete_page_data', {
            p_page_id: pageId,
        });
        if (error) throw error;
        // The RPC reports soft failures (e.g. page_not_found) in the payload
        // WITHOUT a Postgres error — surface those too, no false positives.
        if (data && data.success === false) {
            throw new Error(data.error || 'Cascade delete failed');
        }
    }
};
