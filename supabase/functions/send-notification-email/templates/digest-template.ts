/**
 * Weekly Digest Email Template
 * Clean report styling with stats cards
 */

import { getBaseEmailLayout, escapeHtml } from './base-layout.ts';

export interface DigestStats {
  totalMessages?: number;
  uniqueUsers?: number;
  positiveSentiment?: number;
  negativeSentiment?: number;
  avgResponseTime?: string;
  topTool?: string;
}

export function getDigestEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  stats?: DigestStats;
}): string {
  const { title, body, actionUrl, stats } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);

  const {
    totalMessages = 0,
    uniqueUsers = 0,
    positiveSentiment = 0,
    negativeSentiment = 0,
    avgResponseTime = 'N/A',
    topTool = 'None'
  } = stats || {};

  const content = `
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #d1fae5; color: #047857; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600;">
        📊 Weekly Digest
      </span>
    </div>
    
    <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 700; color: #111827; text-align: center;">
      ${safeTitle}
    </h1>
    
    <p style="margin: 0 0 32px 0; font-size: 16px; color: #4b5563; text-align: center;">
      ${safeBody}
    </p>
    
    <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-bottom: 32px;">
      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; text-align: center;">
        <div style="font-size: 28px; font-weight: 700; color: #D4AF37; margin-bottom: 4px;">${totalMessages}</div>
        <div style="font-size: 13px; color: #6b7280;">Total Messages</div>
      </div>
      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; text-align: center;">
        <div style="font-size: 28px; font-weight: 700; color: #3b82f6; margin-bottom: 4px;">${uniqueUsers}</div>
        <div style="font-size: 13px; color: #6b7280;">Unique Customers</div>
      </div>
      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; text-align: center;">
        <div style="font-size: 28px; font-weight: 700; color: #10b981; margin-bottom: 4px;">${positiveSentiment}%</div>
        <div style="font-size: 13px; color: #6b7280;">Positive Sentiment</div>
      </div>
      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; text-align: center;">
        <div style="font-size: 28px; font-weight: 700; color: #ef4444; margin-bottom: 4px;">${negativeSentiment}%</div>
        <div style="font-size: 13px; color: #6b7280;">Negative Sentiment</div>
      </div>
    </div>
    
    <div style="background-color: #f9fafb; border-radius: 8px; padding: 16px; margin-bottom: 24px; text-align: center;">
      <span style="font-size: 14px; color: #6b7280;">Top Tool Used: </span>
      <strong style="color: #7c3aed;">${escapeHtml(topTool)}</strong>
    </div>
    
    ${actionUrl ? `
    <div style="text-align: center;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button">
        View Full Dashboard
      </a>
    </div>
    ` : ''}
  `;

  return getBaseEmailLayout(content, safeTitle);
}
