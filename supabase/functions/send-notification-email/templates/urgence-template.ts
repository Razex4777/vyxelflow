/**
 * Urgence Alert Email Template
 * Critical/High severity - Red/Amber styling for urgent notifications
 */

import { getBaseEmailLayout, escapeHtml } from './base-layout.ts';

export function getUrgenceEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  senderName?: string;
  senderPsid?: string;
  reason?: string;
}): string {
  const { title, body, actionUrl, senderName, senderPsid, reason } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safeSenderName = escapeHtml(senderName || 'Customer');
  const safeReason = escapeHtml(reason || 'No reason provided');

  const content = `
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #fef3c7; color: #92400e; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600;">
        🚨 URGENT
      </span>
    </div>
    
    <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 700; color: #111827; text-align: center;">
      ${safeTitle}
    </h1>
    
    <p style="margin: 0 0 24px 0; font-size: 16px; color: #4b5563; text-align: center;">
      ${safeBody}
    </p>
    
    <div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 8px 0; font-size: 14px; color: #6b7280; width: 120px;">Customer:</td>
          <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #111827;">${safeSenderName}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-size: 14px; color: #6b7280;">PSID:</td>
          <td style="padding: 8px 0; font-size: 14px; color: #4b5563; font-family: monospace;">${escapeHtml(senderPsid || 'N/A')}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-size: 14px; color: #6b7280;">Reason:</td>
          <td style="padding: 8px 0; font-size: 14px; color: #dc2626; font-weight: 500;">${safeReason}</td>
        </tr>
      </table>
    </div>
    
    ${actionUrl ? `
    <div style="text-align: center;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button" style="background-color: #dc2626;">
        View Conversation
      </a>
    </div>
    ` : ''}
    
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #9ca3af; text-align: center;">
      This is an automated alert. Please respond promptly.
    </p>
  `;

  return getBaseEmailLayout(content, safeTitle);
}
