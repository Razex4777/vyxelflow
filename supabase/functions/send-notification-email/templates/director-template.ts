/**
 * Director Review Email Template
 * Golden-yellow accent styling matching the Vyxel Flow brand.
 * Used when the Director starts a scheduled review.
 */

import { getBaseEmailLayout, escapeHtml } from './base-layout.ts';

export function getDirectorEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  pageName?: string;
}): string {
  const { title, body, actionUrl, pageName } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safePageName = pageName ? escapeHtml(pageName) : null;

  const accentColor = '#c5f04a';
  const accentBg = 'rgba(197, 240, 74, 0.1)';

  const content = `
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: ${accentBg}; color: ${accentColor}; padding: 8px 16px; border-radius: 20px; font-size: 14px; font-weight: 600; border: 1px solid rgba(197, 240, 74, 0.3);">
        👔 Director Review
      </span>
    </div>
    
    <h1 style="margin: 0 0 16px 0; font-size: 22px; font-weight: 700; color: #111827; text-align: center;">
      ${safeTitle}
    </h1>
    
    <p style="margin: 0 0 24px 0; font-size: 16px; color: #4b5563; text-align: center;">
      ${safeBody}
    </p>
    
    ${safePageName ? `
    <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px 20px; margin-bottom: 24px; text-align: center;">
      <p style="margin: 0; font-size: 14px; color: #6b7280;">
        <strong style="color: #111827;">Page:</strong> ${safePageName}
      </p>
    </div>
    ` : ''}
    
    ${actionUrl ? `
    <div style="text-align: center;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button" style="background-color: ${accentColor}; color: #0a0b0d;">
        Open AI Agent
      </a>
    </div>
    ` : ''}
    
    <div style="margin-top: 32px; padding: 16px; background-color: #f9fafb; border-radius: 8px; text-align: center;">
      <p style="margin: 0; font-size: 13px; color: #9ca3af;">
        The Director reviews your agent's shift on your schedule — catching missed comments, unlogged customers, and protocol drift.
      </p>
    </div>
  `;

  return getBaseEmailLayout(content, safeTitle);
}
