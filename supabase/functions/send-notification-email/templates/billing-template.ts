/**
 * Billing Email Templates
 * Success (green) and Expiry Warning (amber) variants for subscription lifecycle.
 */

import { getBaseEmailLayout, escapeHtml } from './base-layout.ts';

// ─── Success Template ──────────────────────────────────────────

export function getBillingSuccessEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  planName?: string;
  amount?: string;
  billingCycle?: string;
  autoRenew?: boolean;
}): string {
  const { title, body, actionUrl, planName, amount, billingCycle, autoRenew } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safePlan = escapeHtml(planName || 'Pro');
  const safeAmount = escapeHtml(amount || '');
  const cycleLabel = billingCycle === 'annual' ? 'year' : 'month';
  const renewBadge = autoRenew !== false
    ? '<span style="display:inline-block;background:#ecfdf5;color:#059669;padding:4px 12px;border-radius:12px;font-size:12px;font-weight:600;">Auto-renew ON</span>'
    : '<span style="display:inline-block;background:#fef3c7;color:#d97706;padding:4px 12px;border-radius:12px;font-size:12px;font-weight:600;">Auto-renew OFF</span>';

  const content = `
    <div style="text-align:center;margin-bottom:24px;">
      <div style="display:inline-block;width:64px;height:64px;background:#ecfdf5;border-radius:50%;line-height:64px;font-size:32px;">
        &#x2705;
      </div>
    </div>

    <h1 style="margin:0 0 8px 0;font-size:24px;font-weight:700;color:#111827;text-align:center;">
      ${safeTitle}
    </h1>

    <p style="margin:0 0 24px 0;font-size:16px;color:#4b5563;text-align:center;">
      ${safeBody}
    </p>

    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:24px;margin-bottom:24px;">
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="padding:8px 0;font-size:14px;color:#6b7280;">Plan</td>
          <td style="padding:8px 0;font-size:14px;color:#111827;font-weight:600;text-align:right;">${safePlan}</td>
        </tr>
        ${safeAmount ? `
        <tr>
          <td style="padding:8px 0;font-size:14px;color:#6b7280;border-top:1px solid #d1fae5;">Amount</td>
          <td style="padding:8px 0;font-size:14px;color:#111827;font-weight:600;text-align:right;border-top:1px solid #d1fae5;">${safeAmount} DZD/${cycleLabel}</td>
        </tr>
        ` : ''}
        <tr>
          <td style="padding:8px 0;font-size:14px;color:#6b7280;border-top:1px solid #d1fae5;">Renewal</td>
          <td style="padding:8px 0;text-align:right;border-top:1px solid #d1fae5;">${renewBadge}</td>
        </tr>
      </table>
    </div>

    ${actionUrl ? `
    <div style="text-align:center;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button" style="background:#059669;">
        Go to Dashboard
      </a>
    </div>
    ` : ''}

    <p style="margin:24px 0 0 0;font-size:13px;color:#9ca3af;text-align:center;">
      Thank you for choosing Vyxel Flow. We're excited to have you on board!
    </p>
  `;

  return getBaseEmailLayout(content, safeTitle);
}

// ─── Expiry Warning Template ───────────────────────────────────

export function getBillingExpiryEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  planName?: string;
  daysLeft?: string;
  expiresAt?: string;
  isExpired?: boolean;
}): string {
  const { title, body, actionUrl, planName, daysLeft, expiresAt, isExpired } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safePlan = escapeHtml(planName || '');
  const safeDays = escapeHtml(daysLeft || '5');
  const safeExpiry = escapeHtml(expiresAt || '');

  const icon = isExpired ? '&#x274C;' : '&#x23F0;';
  const iconBg = isExpired ? '#fef2f2' : '#fffbeb';
  const badgeBg = isExpired ? '#fef2f2' : '#fffbeb';
  const badgeColor = isExpired ? '#dc2626' : '#d97706';
  const badgeText = isExpired ? 'Expired' : `${safeDays} days left`;
  const ctaBg = isExpired ? '#dc2626' : '#d97706';
  const ctaText = isExpired ? 'Reactivate Now' : 'Renew Now';

  const content = `
    <div style="text-align:center;margin-bottom:24px;">
      <div style="display:inline-block;width:64px;height:64px;background:${iconBg};border-radius:50%;line-height:64px;font-size:32px;">
        ${icon}
      </div>
    </div>

    <h1 style="margin:0 0 8px 0;font-size:24px;font-weight:700;color:#111827;text-align:center;">
      ${safeTitle}
    </h1>

    <p style="margin:0 0 24px 0;font-size:16px;color:#4b5563;text-align:center;">
      ${safeBody}
    </p>

    <div style="background:${badgeBg};border:1px solid ${isExpired ? '#fecaca' : '#fde68a'};border-radius:12px;padding:24px;margin-bottom:24px;text-align:center;">
      <span style="display:inline-block;background:${badgeBg};color:${badgeColor};padding:6px 16px;border-radius:20px;font-size:14px;font-weight:700;border:1px solid ${badgeColor}40;">
        ${badgeText}
      </span>
      ${safePlan ? `<p style="margin:12px 0 0 0;font-size:14px;color:#4b5563;">Plan: <strong>${safePlan}</strong></p>` : ''}
      ${safeExpiry ? `<p style="margin:4px 0 0 0;font-size:13px;color:#6b7280;">Expires: ${safeExpiry}</p>` : ''}
    </div>

    ${actionUrl ? `
    <div style="text-align:center;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button" style="background:${ctaBg};">
        ${ctaText}
      </a>
    </div>
    ` : ''}

    <p style="margin:24px 0 0 0;font-size:13px;color:#9ca3af;text-align:center;">
      ${isExpired
        ? "Your account has been moved to the free plan. Upgrade anytime to restore your features."
        : "Renew your plan to avoid any interruption to your service."}
    </p>
  `;

  return getBaseEmailLayout(content, safeTitle);
}

// ─── Auto-Renewal Confirmation Template ────────────────────────

export function getBillingRenewalEmailHtml(data: {
  title: string;
  body: string;
  actionUrl?: string;
  planName?: string;
  newExpiresAt?: string;
}): string {
  const { title, body, actionUrl, planName, newExpiresAt } = data;
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safePlan = escapeHtml(planName || 'Pro');
  const safeExpiry = escapeHtml(newExpiresAt || '');

  const content = `
    <div style="text-align:center;margin-bottom:24px;">
      <div style="display:inline-block;width:64px;height:64px;background:#ecfdf5;border-radius:50%;line-height:64px;font-size:32px;">
        &#x1F504;
      </div>
    </div>

    <h1 style="margin:0 0 8px 0;font-size:24px;font-weight:700;color:#111827;text-align:center;">
      ${safeTitle}
    </h1>

    <p style="margin:0 0 24px 0;font-size:16px;color:#4b5563;text-align:center;">
      ${safeBody}
    </p>

    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:24px;margin-bottom:24px;text-align:center;">
      <span style="display:inline-block;background:#ecfdf5;color:#059669;padding:6px 16px;border-radius:20px;font-size:14px;font-weight:700;border:1px solid #05966940;">
        &#x2705; Renewed
      </span>
      ${safePlan ? `<p style="margin:12px 0 0 0;font-size:14px;color:#4b5563;">Plan: <strong>${safePlan}</strong></p>` : ''}
      ${safeExpiry ? `<p style="margin:4px 0 0 0;font-size:13px;color:#6b7280;">Valid until: ${safeExpiry}</p>` : ''}
    </div>

    ${actionUrl ? `
    <div style="text-align:center;">
      <a href="${escapeHtml(actionUrl)}" class="cta-button" style="background:#059669;">
        View Billing
      </a>
    </div>
    ` : ''}

    <p style="margin:24px 0 0 0;font-size:13px;color:#9ca3af;text-align:center;">
      Your subscription has been automatically renewed. No action needed!
    </p>
  `;

  return getBaseEmailLayout(content, safeTitle);
}
