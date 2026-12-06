/**
 * Tool Approval Email Template
 * Purple styling with approve/reject action buttons
 */

import { getBaseEmailLayout, escapeHtml } from './base-layout.ts';

export function getApprovalEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  toolName?: string;
  providerName?: string;
  aiReason?: string;
  senderName?: string;
}): string {
  const { title, body, actionUrl, toolName, providerName, aiReason, senderName } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safeToolName = escapeHtml(toolName || 'Unknown Tool');
  const safeProviderName = escapeHtml(providerName || 'Unknown Provider');
  const safeAiReason = escapeHtml(aiReason || 'No reason provided');
  const safeSenderName = escapeHtml(senderName || 'Customer');

  const content = `
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #ede9fe; color: #7c3aed; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600;">
        🔧 Approval Needed
      </span>
    </div>
    
    <h1 style="margin: 0 0 16px 0; font-size: 22px; font-weight: 700; color: #111827; text-align: center;">
      ${safeTitle}
    </h1>
    
    <p style="margin: 0 0 24px 0; font-size: 16px; color: #4b5563; text-align: center;">
      ${safeBody}
    </p>
    
    <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 8px 0; font-size: 14px; color: #6b7280; width: 100px;">Tool:</td>
          <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #7c3aed;">${safeToolName}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-size: 14px; color: #6b7280;">Provider:</td>
          <td style="padding: 8px 0; font-size: 14px; color: #111827;">${safeProviderName}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-size: 14px; color: #6b7280; vertical-align: top;">AI Reason:</td>
          <td style="padding: 8px 0; font-size: 14px; color: #4b5563; font-style: italic;">"${safeAiReason}"</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-size: 14px; color: #6b7280;">From:</td>
          <td style="padding: 8px 0; font-size: 14px; color: #111827;">${safeSenderName}</td>
        </tr>
      </table>
    </div>
    
    ${actionUrl ? `
    <div style="text-align: center; margin-bottom: 16px;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button" style="background-color: #7c3aed;">
        Review & Approve
      </a>
    </div>
    ` : ''}
    
    <p style="margin: 0; font-size: 13px; color: #9ca3af; text-align: center;">
      The AI is waiting for your approval before proceeding.
    </p>
  `;

  return getBaseEmailLayout(content, safeTitle);
}
