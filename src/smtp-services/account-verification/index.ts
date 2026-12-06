// Uses Supabase Edge Functions
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Session storage keys — only session token, NO password stored
const SESSION_TOKEN_KEY = 'vyxel_session_token';
const RESEND_COUNT_KEY = 'vyxel_resend_count';
const RESEND_LAST_KEY = 'vyxel_resend_last';

// Security constants
export const RESEND_COOLDOWN_SECONDS = 60;
export const MAX_RESENDS = 3;

export interface SendVerificationData {
  email: string;
  password: string;
  fullName: string;
}

export interface VerifyCodeData {
  email: string;
  code: string;
  password: string; // sent directly, never stored
}

interface SendVerificationResponse {
  success: boolean;
  message: string;
  sessionToken: string;
}

// Helper to safely parse JSON response
async function safeParseResponse(response: Response): Promise<{ data: unknown; error?: string }> {
  const contentType = response.headers.get('content-type');

  if (contentType?.includes('application/json')) {
    try {
      const data = await response.json();
      return { data };
    } catch {
      return { data: null, error: 'Invalid response format' };
    }
  }

  const text = await response.text();
  return { data: null, error: text || `HTTP ${response.status}` };
}

export const accountVerificationService = {
  /**
   * Send verification email with 6-digit code (initial send)
   */
  async sendVerificationCode({ email, password, fullName }: SendVerificationData) {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/send-verification`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ email, password, fullName }),
    });

    const { data, error: parseError } = await safeParseResponse(response);

    if (!response.ok) {
      const errorData = data as { error?: string; retryAfter?: number } | null;
      throw new Error(errorData?.error || parseError || `Request failed: ${response.status}`);
    }

    const responseData = data as SendVerificationResponse;

    // Store ONLY the session token — password is passed via React Router state
    if (responseData.sessionToken) {
      try {
        sessionStorage.setItem(SESSION_TOKEN_KEY, responseData.sessionToken);
        // Reset resend counter for fresh registrations
        sessionStorage.setItem(RESEND_COUNT_KEY, '0');
        sessionStorage.setItem(RESEND_LAST_KEY, Date.now().toString());
      } catch {
        console.warn('Could not store session state');
      }
    }

    return responseData;
  },

  /**
   * Resend verification code — enforces cooldown & max attempts
   * Returns the new sessionToken so VerifyEmail can update its in-memory ref
   */
  async resendVerificationCode({ email, password, fullName }: SendVerificationData): Promise<SendVerificationResponse> {
    // Enforce max resends
    const resendCount = parseInt(sessionStorage.getItem(RESEND_COUNT_KEY) || '0', 10);
    if (resendCount >= MAX_RESENDS) {
      throw new Error(`Maximum resend limit reached (${MAX_RESENDS}). Please register again.`);
    }

    // Enforce cooldown
    const lastSent = parseInt(sessionStorage.getItem(RESEND_LAST_KEY) || '0', 10);
    const elapsed = (Date.now() - lastSent) / 1000;
    if (elapsed < RESEND_COOLDOWN_SECONDS) {
      throw new Error(`Please wait ${Math.ceil(RESEND_COOLDOWN_SECONDS - elapsed)} seconds before resending.`);
    }

    const response = await fetch(`${SUPABASE_URL}/functions/v1/send-verification`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ email, password, fullName }),
    });

    const { data, error: parseError } = await safeParseResponse(response);

    if (!response.ok) {
      const errorData = data as { error?: string } | null;
      throw new Error(errorData?.error || parseError || `Request failed: ${response.status}`);
    }

    const responseData = data as SendVerificationResponse;

    // Update session token and tracking
    if (responseData.sessionToken) {
      try {
        sessionStorage.setItem(SESSION_TOKEN_KEY, responseData.sessionToken);
        sessionStorage.setItem(RESEND_COUNT_KEY, (resendCount + 1).toString());
        sessionStorage.setItem(RESEND_LAST_KEY, Date.now().toString());
      } catch {
        console.warn('Could not store session state');
      }
    }

    return responseData;
  },

  /**
   * Verify the 6-digit code and create the account
   */
  async verifyCode({ email, code, password }: VerifyCodeData) {
    let sessionToken = '';
    try {
      sessionToken = sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
    } catch {
      console.warn('Could not retrieve session token');
    }

    if (!sessionToken) {
      throw new Error('Session expired. Please register again.');
    }

    const response = await fetch(`${SUPABASE_URL}/functions/v1/verify-code`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ email, code, sessionToken, password }),
    });

    const { data, error: parseError } = await safeParseResponse(response);

    if (!response.ok) {
      const errorData = data as { error?: string; attemptsLeft?: number } | null;
      throw new Error(errorData?.error || parseError || `Verification failed: ${response.status}`);
    }

    // Clear all session data on success
    this.clearSession();
    return data;
  },

  /**
   * Get remaining resend count
   */
  getResendInfo(): { count: number; cooldownLeft: number; maxResends: number } {
    try {
      const count = parseInt(sessionStorage.getItem(RESEND_COUNT_KEY) || '0', 10);
      const lastSent = parseInt(sessionStorage.getItem(RESEND_LAST_KEY) || '0', 10);
      const elapsed = (Date.now() - lastSent) / 1000;
      const cooldownLeft = Math.max(0, Math.ceil(RESEND_COOLDOWN_SECONDS - elapsed));
      return { count, cooldownLeft, maxResends: MAX_RESENDS };
    } catch {
      return { count: 0, cooldownLeft: 0, maxResends: MAX_RESENDS };
    }
  },

  hasActiveSession(): boolean {
    try {
      return !!sessionStorage.getItem(SESSION_TOKEN_KEY);
    } catch {
      return false;
    }
  },

  clearSession() {
    try {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      sessionStorage.removeItem(RESEND_COUNT_KEY);
      sessionStorage.removeItem(RESEND_LAST_KEY);
    } catch { /* ignore */ }
  },
};
