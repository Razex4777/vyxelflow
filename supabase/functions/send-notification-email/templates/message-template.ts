/**
 * Message Notification Email Template
 * Blue styling for new message notifications
 */

import { getBaseEmailLayout, escapeHtml } from './base-layout.ts';

export function getMessageEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  senderName?: string;
  senderPsid?: string;
  preview?: string;
}): string {
  const { title, body, actionUrl, senderName, senderPsid, preview } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safeSenderName = escapeHtml(senderName || 'Customer');
  const safePreview = escapeHtml(preview || body);

  const content = `
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #dbeafe; color: #1d4ed8; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600;">
        💬 New Message
      </span>
    </div>
    
    <h1 style="margin: 0 0 8px 0; font-size: 20px; font-weight: 700; color: #111827; text-align: center;">
      ${safeTitle}
    </h1>
    
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #6b7280; text-align: center;">
      From: <strong>${safeSenderName}</strong>
    </p>
    
    <div style="background-color: #f9fafb; border-left: 4px solid #3b82f6; border-radius: 0 8px 8px 0; padding: 16px; margin-bottom: 24px;">
      <p style="margin: 0; font-size: 15px; color: #374151; font-style: italic;">
        "${safePreview.substring(0, 200)}${safePreview.length > 200 ? '...' : ''}"
      </p>
    </div>
    
    ${actionUrl ? `
    <div style="text-align: center;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button">
        Reply to Customer
      </a>
    </div>
    ` : ''}
  `;

  return getBaseEmailLayout(content, safeTitle);
}
