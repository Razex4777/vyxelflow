/**
 * Page Context — Full Page Identity, Metrics, Contact & Feed
 *
 * Builds a comprehensive page context block from the expanded PageContext type.
 * This gives the agent deep knowledge of the selected Facebook/Instagram page.
 */

import type { AgentContext } from '../types';

export function buildPageContext(context: AgentContext): string {
    if (!context.page) return '';

    const p = context.page;
    const lines = [`--- SELECTED PAGE ---`];

    // ── Identity ──
    lines.push(`Page: ${p.pageName}`);
    lines.push(`Page ID: ${p.pageId}`);
    if (p.username) lines.push(`Username: @${p.username}`);
    if (p.category) lines.push(`Category: ${p.category}`);
    if (p.founded) lines.push(`Founded: ${p.founded}`);
    if (p.about) lines.push(`About: ${p.about}`);
    if (p.bio) lines.push(`Bio: ${p.bio}`);
    if (p.description) lines.push(`Description: ${p.description}`);
    if (p.mission) lines.push(`Mission: ${p.mission}`);
    if (p.companyOverview) lines.push(`Company Overview: ${p.companyOverview}`);
    if (p.generalInfo) lines.push(`General Info: ${p.generalInfo}`);

    // ── Metrics ──
    const metrics: string[] = [];
    if (p.fanCount != null) metrics.push(`Fans: ${p.fanCount.toLocaleString()}`);
    if (p.followersCount != null) metrics.push(`Followers: ${p.followersCount.toLocaleString()}`);
    if (p.talkingAboutCount != null) metrics.push(`Talking About: ${p.talkingAboutCount.toLocaleString()}`);
    if (p.wereHereCount != null) metrics.push(`Were Here: ${p.wereHereCount.toLocaleString()}`);
    if (p.overallStarRating != null) metrics.push(`Rating: ${p.overallStarRating}/5 (${p.ratingCount ?? 0} reviews)`);
    if (metrics.length > 0) lines.push(`Metrics: ${metrics.join(' | ')}`);

    // ── Contact ──
    const contact: string[] = [];
    if (p.website) contact.push(`Web: ${p.website}`);
    if (p.phone) contact.push(`Phone: ${p.phone}`);
    if (p.emails?.length) contact.push(`Email: ${p.emails.join(', ')}`);
    if (p.whatsappNumber) contact.push(`WhatsApp: ${p.whatsappNumber}`);
    if (p.singleLineAddress) contact.push(`Address: ${p.singleLineAddress}`);
    if (contact.length > 0) lines.push(`Contact: ${contact.join(' | ')}`);

    // ── Location ──
    if (p.location) {
        const loc = p.location;
        const parts = [loc.street, loc.city, loc.state, loc.country, loc.zip].filter(Boolean);
        if (parts.length > 0) lines.push(`Location: ${parts.join(', ')}`);
    }

    // ── Hours ──
    if (p.hours && Object.keys(p.hours).length > 0) {
        const hourStr = Object.entries(p.hours)
            .map(([day, time]) => `${day}: ${time}`)
            .join(', ');
        lines.push(`Hours: ${hourStr}`);
    }

    // ── Status ──
    const status: string[] = [];
    if (p.isVerified) status.push('Verified');
    if (p.isPublished !== undefined) status.push(p.isPublished ? 'Published' : 'Unpublished');
    if (p.botActive !== undefined) status.push(p.botActive ? 'Bot Active' : 'Bot Inactive');
    if (status.length > 0) lines.push(`Status: ${status.join(', ')}`);

    return lines.join('\n');
}

export function buildCustomPromptContext(context: AgentContext): string {
    const parts: string[] = [];
    const custom = context.enriched?.customPrompt;

    // 1. Custom prompt text
    const customPromptEnabled = context.page?.customPromptEnabled ?? custom?.enabled;
    const customPromptText = context.page?.customPrompt ?? custom?.text;

    if (customPromptEnabled && customPromptText?.trim()) {
        parts.push(`--- CUSTOM INSTRUCTIONS FROM OWNER (FOR CLIENT-FACING BEHAVIOR) ---
IMPORTANT CONTEXT: These instructions define how you should behave when talking to EXTERNAL CLIENTS/CUSTOMERS (e.g., on Messenger, WhatsApp, or other channels). They do NOT apply to your current conversation with the business OWNER in this dashboard.

When talking to the OWNER (right now): Be yourself — Vyxel, the executive assistant. Do NOT follow client-facing scripts or try to collect client intake data from the owner.
When talking to CLIENTS (on channels): Follow these instructions precisely.

Owner's custom instructions for client interactions:
${customPromptText}`);
    }

    // 2. Chatbot settings: preferred language and conversation style
    const preferredLanguage = context.page?.preferredLanguage ?? custom?.preferredLanguage;
    const conversationStyle = context.page?.conversationStyle ?? custom?.conversationStyle;

    const roleAdjustments: string[] = [];
    if (preferredLanguage) {
        roleAdjustments.push(`- PREFERRED LANGUAGE: Always communicate with the owner in ${preferredLanguage}, regardless of the default prompt language.`);
    }
    if (conversationStyle) {
        roleAdjustments.push(`- CONVERSATION STYLE: The owner requested a '${conversationStyle}' tone. Adapt your Vyxel personality to lean noticeably into this style while maintaining your core identity.`);
    }

    if (roleAdjustments.length > 0) {
        parts.push(`--- COMMUNICATION PREFERENCES ---\n${roleAdjustments.join('\n\n')}`);
    }

    return parts.join('\n\n');
}
