/**
 * System Notification Email Template
 * Neutral gray styling for system alerts, blacklist, sentiment, etc.
 */

import { getBaseEmailLayout, escapeHtml } from './base-layout.ts';

export function getSystemEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  severity?: string;
  extraInfo?: Record<string, string>;
}): string {
  const { title, body, actionUrl, severity, extraInfo } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);

  const isHighSeverity = severity === 'high' || severity === 'critical';
  const badgeColor = isHighSeverity ? '#fef2f2' : '#f3f4f6';
  const badgeTextColor = isHighSeverity ? '#dc2626' : '#374151';
  const badgeText = isHighSeverity ? '⚠️ Alert' : 'ℹ️ System';

  let extraInfoHtml = '';
  if (extraInfo && Object.keys(extraInfo).length > 0) {
    extraInfoHtml = `
      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <table style="width: 100%; border-collapse: collapse;">
    `;
    for (const [key, value] of Object.entries(extraInfo)) {
      extraInfoHtml += `
        <tr>
          <td style="padding: 6px 0; font-size: 14px; color: #6b7280; width: 120px;">${escapeHtml(key)}:</td>
          <td style="padding: 6px 0; font-size: 14px; color: #111827;">${escapeHtml(value)}</td>
        </tr>
      `;
    }
    extraInfoHtml += `
        </table>
      </div>
    `;
  }

  const content = `
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: ${badgeColor}; color: ${badgeTextColor}; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600;">
        ${badgeText}
      </span>
    </div>
    
    <h1 style="margin: 0 0 16px 0; font-size: 22px; font-weight: 700; color: #111827; text-align: center;">
      ${safeTitle}
    </h1>
    
    <p style="margin: 0 0 24px 0; font-size: 16px; color: #4b5563; text-align: center;">
      ${safeBody}
    </p>
    
    ${extraInfoHtml}
    
    ${actionUrl ? `
    <div style="text-align: center;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button">
        View Details
      </a>
    </div>
    ` : ''}
  `;

  return getBaseEmailLayout(content, safeTitle);
}
