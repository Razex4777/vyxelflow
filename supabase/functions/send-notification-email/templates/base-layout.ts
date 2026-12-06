/**
 * Base Email Layout Template
 * Shared HTML wrapper for all notification emails - LIGHT themed (white background)
 */

export function getBaseEmailLayout(content: string, title: string): string {
  const safeTitle = escapeHtml(title);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #f8f9fa;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333333;
    }
    .email-container {
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
    }
    .email-card {
      background-color: #ffffff;
      border-radius: 12px;
      border: 1px solid #e5e7eb;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    }
    .email-header {
      background: linear-gradient(135deg, #D4AF37 0%, #B8962E 100%);
      padding: 24px 32px;
      text-align: center;
    }
    .email-logo {
      font-size: 24px;
      font-weight: 700;
      color: #ffffff;
      letter-spacing: 1px;
    }
    .email-logo span {
      color: #ffffff;
      opacity: 0.8;
    }
    .email-body {
      padding: 32px;
    }
    .email-footer {
      background-color: #f9fafb;
      padding: 20px 32px;
      text-align: center;
      border-top: 1px solid #e5e7eb;
    }
    .footer-text {
      font-size: 12px;
      color: #6b7280;
      margin: 0;
    }
    .footer-link {
      color: #D4AF37;
      text-decoration: none;
    }
    .cta-button {
      display: inline-block;
      background-color: #D4AF37;
      color: #ffffff !important;
      text-decoration: none;
      padding: 14px 28px;
      border-radius: 8px;
      font-weight: 600;
      margin-top: 20px;
    }
    .cta-button:hover {
      background-color: #B8962E;
    }
    @media (max-width: 640px) {
      .email-container {
        padding: 12px;
      }
      .email-header {
        padding: 20px;
      }
      .email-body {
        padding: 24px;
      }
    }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="email-card">
      <div class="email-header">
        <div class="email-logo">VYXEL<span>AI</span></div>
      </div>
      <div class="email-body">
        ${content}
      </div>
      <div class="email-footer">
        <p class="footer-text">
          © 2025 Vyxel Flow. All rights reserved.<br>
          <a href="https://vyxelflow.com/dashboard/settings" class="footer-link">Notification Settings</a> · 
          <a href="https://vyxelflow.com/unsubscribe" class="footer-link">Unsubscribe</a>
        </p>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
