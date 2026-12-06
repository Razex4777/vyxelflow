import { supabase } from './core';
import { profilesService } from './profiles';

export interface SignUpData {
  email: string;
  password: string;
  fullName: string;
}

export interface SignInData {
  email: string;
  password: string;
  captchaToken?: string;
}

export const authService = {
  /**
   * Sign up a new user
   * Profile & Subscription are auto-created via database trigger
   */
  async signUp({ email, password, fullName }: SignUpData) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
      },
    });

    if (error) throw error;
    return data;
  },

  /**
   * Sign in with email and password
   */
  async signIn({ email, password, captchaToken }: SignInData) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: captchaToken ? { captchaToken } : undefined,
    });

    if (error) throw error;
    return data;
  },

  /**
   * Sign out the current user
   */
  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  /**
   * Get current session
   */
  async getSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  /**
   * Get current user
   */
  async getUser() {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    return data.user;
  },

  /**
   * Send password reset email
   */
  async resetPassword(email: string) {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    if (!baseUrl) throw new Error('Cannot determine app URL');

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${baseUrl}/reset-password`,
    });
    if (error) throw error;
  },

  /**
   * Update user password
   */
  async updatePassword(newPassword: string) {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) throw error;
  },

  /**
   * Sign in with Google (OAuth)
   * Uses standard redirect flow for maximum compatibility
   */
  async signInWithGoogle() {
    const redirectBase = typeof window !== 'undefined' ? window.location.origin : (process.env.NEXT_PUBLIC_APP_URL ?? '');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectBase + '/auth/callback',
      },
    });

    if (error) throw error;
    return data;
  },

  /**
   * Sign in using a Google ID token from Google Identity Services (GSI)
   */
  async signInWithGoogleIdToken(token: string) {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token,
    });

    if (error) throw error;
    return data;
  },

  /**
   * Sync Google Profile to Supabase Profile table
   * Extracts avatar and name from OAuth metadata
   */
  async syncGoogleProfile() {
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      console.error('[Auth] syncGoogleProfile getUser error:', error.message);
      return;
    }
    const user = data?.user;
    if (!user || !user.email) return;

    // Prioritize metadata keys used by Google
    const meta = user.user_metadata || {};
    const fullName = meta.full_name || meta.name || '';
    const avatarUrl = meta.avatar_url || meta.picture || '';

    if (fullName || avatarUrl) {
      await profilesService.upsertProfile({
        id: user.id,
        email: user.email,
        full_name: fullName,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      });
    }
  },

  /**
   * Listen to auth state changes
   */
  onAuthStateChange(callback: (event: string, session: any) => void) {
    return supabase.auth.onAuthStateChange(callback);
  },

  /**
   * Expose the raw Supabase client (needed for MFA API access)
   */
  getAuthClient() {
    return supabase.auth;
  },
};
