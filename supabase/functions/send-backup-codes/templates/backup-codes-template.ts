/**
 * Backup Codes Email Template
 * Professional layout showing recovery codes with security warnings.
 * Self-contained — includes base layout (cross-function imports not allowed in Supabase).
 */

function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getBaseEmailLayout(content: string, title: string): string {
  const safeTitle = escapeHtml(title);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
    body { margin:0;padding:0;background-color:#f8f9fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;line-height:1.6;color:#333; }
    .email-container { max-width:600px;margin:0 auto;padding:20px; }
    .email-card { background-color:#fff;border-radius:12px;border:1px solid #e5e7eb;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08); }
    .email-header { background:linear-gradient(135deg,#D4AF37 0%,#B8962E 100%);padding:24px 32px;text-align:center; }
    .email-logo { font-size:24px;font-weight:700;color:#fff;letter-spacing:1px; }
    .email-logo span { color:#fff;opacity:0.8; }
    .email-body { padding:32px; }
    .email-footer { background-color:#f9fafb;padding:20px 32px;text-align:center;border-top:1px solid #e5e7eb; }
    .footer-text { font-size:12px;color:#6b7280;margin:0; }
    .footer-link { color:#D4AF37;text-decoration:none; }
    .cta-button { display:inline-block;background-color:#D4AF37;color:#fff!important;text-decoration:none;padding:14px 28px;border-radius:8px;font-weight:600;margin-top:20px; }
    .cta-button:hover { background-color:#B8962E; }
    @media(max-width:640px) { .email-container{padding:12px;} .email-header{padding:20px;} .email-body{padding:24px;} }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="email-card">
      <div class="email-header"><div class="email-logo">VYXEL<span>AI</span></div></div>
      <div class="email-body">${content}</div>
      <div class="email-footer">
        <p class="footer-text">&copy; 2025 Vyxel Flow. All rights reserved.<br>
          <a href="https://vyxelflow.com/dashboard/settings" class="footer-link">Security Settings</a> &middot;
          <a href="https://vyxelflow.com/unsubscribe" class="footer-link">Unsubscribe</a>
        </p>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function getBackupCodesEmailHtml(data: {
  backup_codes: string[];
}): string {
  const { backup_codes } = data;

  const codeRows = backup_codes.map((code, i) => `
    <tr>
      <td style="padding:10px 16px;font-size:13px;color:#6b7280;width:30px;text-align:center;">${i + 1}</td>
      <td style="padding:10px 16px;font-size:16px;color:#111827;font-family:'SF Mono','Fira Code','Courier New',monospace;letter-spacing:2px;font-weight:600;">${escapeHtml(code)}</td>
    </tr>
  `).join('');

  const content = `
    <div style="text-align:center;margin-bottom:24px;">
      <span style="display:inline-block;background-color:#fef3c7;color:#92400e;padding:8px 16px;border-radius:20px;font-size:14px;font-weight:600;">
        &#x1F511; Recovery Codes
      </span>
    </div>
    <h1 style="margin:0 0 16px 0;font-size:22px;font-weight:700;color:#111827;text-align:center;">Your Backup Recovery Codes</h1>
    <p style="margin:0 0 24px 0;font-size:15px;color:#4b5563;text-align:center;">
      Store these codes in a safe place. Each code can be used <strong>once</strong> to sign in if you lose access to your authenticator app.
    </p>
    <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:14px 18px;margin-bottom:24px;">
      <p style="margin:0;font-size:14px;color:#92400e;font-weight:500;">You won't be able to view these codes again. Save them now.</p>
    </div>
    <div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:24px;">
      <table style="width:100%;border-collapse:collapse;">${codeRows}</table>
    </div>
    <div style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px 18px;margin-bottom:24px;">
      <p style="margin:0 0 8px 0;font-size:14px;font-weight:600;color:#166534;">How to use backup codes</p>
      <ul style="margin:0;padding-left:20px;font-size:13px;color:#15803d;line-height:1.8;">
        <li>Enter any unused code during the 2FA login step</li>
        <li>Each code can only be used once</li>
        <li>Generate new codes from your security settings if you run out</li>
        <li>Never share these codes with anyone</li>
      </ul>
    </div>
    <div style="text-align:center;">
      <a href="https://confirmily-ai.vercel.app/dashboard/settings" class="cta-button">Security Settings</a>
    </div>
  `;

  return getBaseEmailLayout(content, 'Your Backup Recovery Codes');
}
