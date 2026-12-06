import { supabase, getAvatarUrl } from './core';
import type { Profile } from './types';

export type UpdateProfileData = Partial<Pick<Profile, 'full_name' | 'phone' | 'avatar_url'>>;

export const profilesService = {
  /**
   * Get current user's profile
   */
  async getProfile(): Promise<Profile | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Get profile with plan details
   */
  async getProfileWithPlan() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select(`
        *,
        plan:plans(*)
      `)
      .eq('id', user.id)
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Update current user's profile
   */
  async updateProfile(updates: UpdateProfileData): Promise<Profile> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('profiles')
      // @ts-ignore: bypass strict generic check
      .update(updates as any)
      .eq('id', user.id)
      .select()
      .single();

    if (error) throw error;
    return data as Profile;
  },

  /**
   * Upsert profile (create or update)
   * Useful for OAuth flows where profile might not exist
   * Security: Only allows upserting the authenticated user's own profile
   */
  async upsertProfile(profile: Partial<Profile> & { id: string; email: string }): Promise<Profile> {
    // Verify the authenticated user matches the profile being upserted
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) {
      console.error('[Profiles] upsertProfile auth error:', authError.message);
      throw new Error('Authentication failed');
    }
    if (!user) {
      throw new Error('Not authenticated');
    }
    if (user.id !== profile.id) {
      console.error('[Profiles] upsertProfile unauthorized: user.id mismatch');
      throw new Error('Unauthorized: Cannot modify another user\'s profile');
    }

    const { data, error } = await supabase
      .from('profiles')
      // @ts-ignore: bypass strict generic check
      .upsert(profile as any, { onConflict: 'id' })
      .select()
      .single();

    if (error) throw error;
    return data as Profile;
  },

  /**
   * Upload avatar image
   * @param file - Image file to upload
   * @returns Public URL of the uploaded avatar
   */
  async uploadAvatar(file: File): Promise<string> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const fileExt = file.name.split('.').pop();
    const fileName = `${user.id}/avatar.${fileExt}`;

    // Upload to storage
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(fileName, file, { upsert: true });

    if (uploadError) throw uploadError;

    // Update profile with new avatar path
    await this.updateProfile({ avatar_url: fileName });

    return getAvatarUrl(fileName) || '';
  },

  /**
   * Delete avatar
   */
  async deleteAvatar(): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const profile = await this.getProfile();
    if (!profile?.avatar_url) return;

    // Delete from storage
    const { error } = await supabase.storage
      .from('avatars')
      .remove([profile.avatar_url]);

    if (error) throw error;

    // Update profile
    await this.updateProfile({ avatar_url: undefined });
  },

  /**
   * Check if current user is admin
   */
  async isAdmin(): Promise<boolean> {
    const profile = await this.getProfile();
    return profile?.user_type === 'admin';
  },
};
