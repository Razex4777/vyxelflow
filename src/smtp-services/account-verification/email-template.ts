/**
 * Professional email template for verification codes
 */
export function getVerificationEmailHtml(code: string, fullName?: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #0a0a0a; font-family: 'Segoe UI', Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #0a0a0a;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" width="100%" style="max-width: 520px; background-color: #111111; border-radius: 16px; border: 1px solid #222;">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; border-bottom: 1px solid #222;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; letter-spacing: 2px;">
                <span style="color: #D4AF37;">VYXEL</span><span style="color: #888;">.AI</span>
              </h1>
            </td>
          </tr>
          
          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 16px; color: #ffffff; font-size: 22px; font-weight: 600; text-align: center;">
                Verify Your Email Address
              </h2>
              <p style="margin: 0 0 24px; color: #999; font-size: 15px; line-height: 1.6; text-align: center;">
                Hi ${fullName || 'there'}, welcome to Vyxel! To complete your registration and unleash your autonomous AI business manager, please use the verification code below.
              </p>
              
              <!-- Code Box -->
              <div style="background-color: #1a1a1a; border: 2px solid #D4AF37; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0;">
                <p style="margin: 0 0 8px; color: #888; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Your Verification Code</p>
                <p style="margin: 0; font-size: 36px; font-weight: 700; color: #D4AF37; letter-spacing: 8px; font-family: 'Courier New', monospace;">${code}</p>
              </div>
              
              <p style="margin: 0 0 8px; color: #666; font-size: 13px; text-align: center;">
                This code will expire in <strong style="color: #999;">15 minutes</strong>.
              </p>
              <p style="margin: 0; color: #666; font-size: 13px; text-align: center;">
                If you didn't create an account with Vyxel, you can safely ignore this email.
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #0d0d0d; border-radius: 0 0 16px 16px; border-top: 1px solid #222;">
              <p style="margin: 0 0 8px; color: #555; font-size: 12px; text-align: center;">
                © 2025 Vyxel. All rights reserved.
              </p>
              <p style="margin: 0; color: #444; font-size: 11px; text-align: center;">
                Automate, scale, and manage your entire business seamlessly with autonomous AI workflow agents.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
