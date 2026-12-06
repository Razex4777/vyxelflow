// Send Verification - Step 1 of Registration
// Stores pending registration WITHOUT creating user in auth.users
// User is only created after 6-digit code is verified in verify-code function

// @ts-ignore
/// <reference types="https://esm.sh/@supabase/functions-js/src/edge-runtime.d.ts" />
// @ts-ignore
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
}

// Rate limiting config
const MAX_ATTEMPTS = 3
const CODE_EXPIRY_MINUTES = 15
const CLEANUP_HOURS = 24 // Auto-delete pending registrations older than 24 hours

// Input validation helpers
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function isStrongPassword(password: string): { valid: boolean; message: string } {
  if (password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one uppercase letter' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one lowercase letter' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one digit' };
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one special character' };
  }
  return { valid: true, message: '' };
}

function isValidFullName(fullName: string): boolean {
  const trimmed = fullName.trim();
  if (trimmed.length < 2) return false;
  if (/^\d+$/.test(trimmed)) return false;
  return true;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

// @ts-ignore Deno global is available in edge functions
Deno.serve(async (req: Request) => {
  // Handle CORS preflight — must return 200, not crash
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: CORS_HEADERS })
  }

  try {
    // Validate required env vars INSIDE the handler, not at module level
    // @ts-ignore Deno global is valid here
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    // @ts-ignore
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    // @ts-ignore
    const resendApiKey = Deno.env.get('RESEND_API_KEY')

    if (!supabaseUrl || !supabaseServiceKey) {
      return jsonResponse({ error: 'Server configuration error' }, 500)
    }
    if (!resendApiKey) {
      return jsonResponse({ error: 'Email service not configured' }, 500)
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { email, password, fullName } = await req.json()

    if (!email || !password || !fullName) {
      return jsonResponse({ error: 'Email, password, and full name are required' }, 400)
    }

    // Validate email format
    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Invalid email format' }, 400)
    }

    // Validate password strength
    const passwordCheck = isStrongPassword(password);
    if (!passwordCheck.valid) {
      return jsonResponse({ error: passwordCheck.message }, 400)
    }

    // Validate fullName
    if (!isValidFullName(fullName)) {
      return jsonResponse({ error: 'Invalid full name. Must be at least 2 characters and not purely numeric.' }, 400)
    }

    // AUTO-CLEANUP: Delete pending registrations older than 24 hours
    const cleanupThreshold = new Date(Date.now() - CLEANUP_HOURS * 60 * 60 * 1000).toISOString()
    await supabase.from('pending_registrations').delete().lt('created_at', cleanupThreshold)

    // Check if email already exists in auth.users (existing account) - with pagination
    let emailExists = false;
    let page = 1;
    const perPage = 1000;
    while (true) {
      const { data: usersPage, error: listError } = await supabase.auth.admin.listUsers({ page, perPage });
      if (listError) {
        console.error('Error listing users:', listError);
        return jsonResponse({ error: 'Failed to verify email availability. Please try again.' }, 500)
      }
      if (!usersPage?.users || usersPage.users.length === 0) break;

      const found = usersPage.users.some((u: { email?: string }) => u.email?.toLowerCase() === email.toLowerCase());
      if (found) { emailExists = true; break; }
      if (usersPage.users.length < perPage) break;
      page++;
    }

    if (emailExists) {
      return jsonResponse({ error: 'An account with this email already exists' }, 400)
    }

    // Check if there's a pending registration
    const { data: existingPending } = await supabase
      .from('pending_registrations')
      .select('*')
      .eq('email', email.toLowerCase())
      .single()

    // If exists and not expired, check attempts
    if (existingPending && new Date(existingPending.expires_at) > new Date()) {
      if (existingPending.attempts >= MAX_ATTEMPTS) {
        return jsonResponse({ error: 'Too many attempts. Please try again later or request a new code.' }, 429)
      }
    }

    // Generate 6-digit code using secure RNG
    const secureRandom = new Uint32Array(1);
    globalThis.crypto.getRandomValues(secureRandom);
    const verificationCode = (secureRandom[0] % 900000 + 100000).toString();
    const expiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000).toISOString()

    // Generate session token for verification step
    const sessionToken = crypto.randomUUID()

    // Hash the password for storage - salt with sessionToken
    const passwordBuffer = new TextEncoder().encode(password + sessionToken);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', passwordBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const passwordHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    // Upsert pending registration - always reset attempts to 0 when issuing new code
    const { error: upsertError } = await supabase
      .from('pending_registrations')
      .upsert({
        email: email.toLowerCase(),
        password_hash: passwordHash,
        full_name: fullName,
        verification_code: verificationCode,
        expires_at: expiresAt,
        attempts: 0,
        session_token: sessionToken,
        created_at: new Date().toISOString()
      }, { onConflict: 'email' })

    if (upsertError) {
      console.error('Upsert error:', upsertError)
      return jsonResponse({ error: 'Failed to create pending registration' }, 500)
    }

    // Send verification email via Resend
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${resendApiKey}`
      },
      body: JSON.stringify({
        from: Deno.env.get('RESEND_FROM_EMAIL') || 'Vyxel Flow <noreply@confirmily-dz.com>',
        to: email,
        subject: 'Your verification code',
        html: `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #0f172a; color: #f8fafc;">
              <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
                <tr>
                  <td align="center">
                    <h1 style="color: #D4AF37; font-size: 28px; margin-bottom: 8px;">VYXEL.FLOW</h1>
                    <p style="color: #94a3b8; font-size: 14px; margin-top: 0;">The Ultimate AI Business Manager</p>
                  </td>
                </tr>
                <tr>
                  <td style="background: #1e293b; border-radius: 12px; padding: 32px; margin-top: 24px;">
                    <h2 style="color: #f8fafc; font-size: 20px; margin: 0 0 16px 0;">Verify Your Email</h2>
                    <p style="color: #94a3b8; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">
                      Your verification code is:
                    </p>
                    <div style="background: #0f172a; border-radius: 8px; padding: 16px; text-align: center; margin-bottom: 24px;">
                      <span style="font-size: 32px; font-weight: bold; color: #D4AF37; letter-spacing: 8px;">${verificationCode}</span>
                    </div>
                    <p style="color: #64748b; font-size: 12px; margin: 0;">
                      This code expires in ${CODE_EXPIRY_MINUTES} minutes.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top: 24px;">
                    <p style="color: #475569; font-size: 12px; margin: 0;">
                      If you didn't request this, please ignore this email.
                    </p>
                  </td>
                </tr>
              </table>
            </body>
          </html>
        `
      })
    })

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text()
      console.error('Resend error:', errorText)
      return jsonResponse({ error: 'Failed to send verification email' }, 500)
    }

    return jsonResponse({
      success: true,
      message: 'Verification code sent',
      sessionToken
    })

  } catch (error) {
    console.error('Error:', error)
    return jsonResponse({ error: 'Internal server error' }, 500)
  }
})
