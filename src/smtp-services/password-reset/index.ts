import { supabase } from '../../supabase/core';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

interface SendResetCodeResponse {
  success: boolean;
  message: string;
  sessionToken?: string;
}

interface VerifyResetCodeResponse {
  success: boolean;
  message: string;
}

export const passwordResetService = {
  /**
   * Send password reset code to email
   */
  async sendResetCode(email: string): Promise<SendResetCodeResponse> {
    const { data: { session } } = await supabase.auth.getSession();
    
    const response = await fetch(`${SUPABASE_URL}/functions/v1/send-reset-code`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ email }),
    });

    const result = await response.json();
    
    if (!response.ok) {
      throw new Error(result.error || 'Failed to send reset code');
    }

    return result;
  },

  /**
   * Verify reset code and update password
   */
  async verifyCodeAndResetPassword(email: string, code: string, sessionToken: string, newPassword: string): Promise<VerifyResetCodeResponse> {
    if (!sessionToken || !email) {
      throw new Error('Session expired. Please request a new reset code.');
    }

    const { data: { session } } = await supabase.auth.getSession();

    const response = await fetch(`${SUPABASE_URL}/functions/v1/verify-reset-code`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ email, code, sessionToken, newPassword }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to verify code');
    }

    return result;
  },

  /**
   * Get stored email for reset flow
   */
  getStoredEmail(): string | null {
    return sessionStorage.getItem('reset_email');
  },

  /**
   * Clear reset session data
   */
  clearResetSession(): void {
    sessionStorage.removeItem('reset_session_token');
    sessionStorage.removeItem('reset_email');
  },
};
