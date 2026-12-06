import { supabase } from './core';
import type { BlacklistedUser, BlacklistedUserInsert } from './types';

export const blacklistedUsersService = {
    /**
     * Get all blacklisted users for a specific page
     */
    async getBlacklistedUsers(pageId: string): Promise<BlacklistedUser[]> {
        const { data, error } = await supabase
            .from('blacklisted_users')
            .select('*')
            .eq('page_id', pageId)
            .order('created_at', { ascending: false });

        if (error) throw error;
        return data || [];
    },

    /**
     * Blacklist a user
     */
    async blacklistUser(user: BlacklistedUserInsert): Promise<BlacklistedUser> {
        const { data, error } = await supabase
            .from('blacklisted_users')
            .insert(user as any)
            .select()
            .single();

        if (error) throw error;
        return data;
    },

    /**
     * Remove a user from the blacklist
     */
    async unblacklistUser(pageId: string, userPsid: string): Promise<void> {
        const { error } = await supabase
            .from('blacklisted_users')
            .delete()
            .eq('page_id', pageId)
            .eq('user_psid', userPsid);

        if (error) throw error;
    },

    /**
     * Check if a user is blacklisted
     */
    async isUserBlacklisted(pageId: string, userPsid: string): Promise<boolean> {
        const { data, error } = await supabase
            .from('blacklisted_users')
            .select('id')
            .eq('page_id', pageId)
            .eq('user_psid', userPsid)
            .maybeSingle();

        if (error) throw error;
        return !!data;
    }
};
