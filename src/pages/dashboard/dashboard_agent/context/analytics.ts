/**
 * Analytics Context — Page Performance & Insights
 *
 * Builds the analytics context block for the agent's system prompt.
 */

import type { EnrichedContext } from '../types';

export function buildAnalyticsContext(enriched: EnrichedContext | null): string {
    const a = enriched?.analytics;
    if (!a) return '';

    const lines = [
        `--- PAGE ANALYTICS ---`,
        `Total AI Messages: ${a.totalAiMessages.toLocaleString()}`,
        `Unique Users: ${a.uniqueUsersCount.toLocaleString()}`,
    ];

    // Sentiment breakdown
    const totalSentiment = a.sentimentPositive + a.sentimentNeutral + a.sentimentNegative;
    if (totalSentiment > 0) {
        const pctPos = Math.round((a.sentimentPositive / totalSentiment) * 100);
        const pctNeu = Math.round((a.sentimentNeutral / totalSentiment) * 100);
        const pctNeg = Math.round((a.sentimentNegative / totalSentiment) * 100);
        lines.push(`Sentiment: ${pctPos}% positive, ${pctNeu}% neutral, ${pctNeg}% negative`);
    }

    // Top topics
    const topicEntries = Object.entries(a.topicsDistribution);
    if (topicEntries.length > 0) {
        const sorted = topicEntries.sort(([, a], [, b]) => b - a).slice(0, 5);
        const topicStr = sorted.map(([topic, count]) => `${topic} (${count})`).join(', ');
        lines.push(`Top Topics: ${topicStr}`);
    }

    // Protocol triggers
    if (a.protocolUrgence > 0 || a.protocolAntiSpam > 0) {
        lines.push(`Protocol Triggers: Urgence=${a.protocolUrgence}, Anti-Spam=${a.protocolAntiSpam}`);
    }

    // Protocol utilization
    const protocolEntries = Object.entries(a.protocolUtilization);
    if (protocolEntries.length > 0) {
        const utilStr = protocolEntries.map(([name, count]) => `${name}=${count}`).join(', ');
        lines.push(`Protocol Usage: ${utilStr}`);
    }

    // Strategic questions: Analytics interpretation
    lines.push('');
    lines.push(`💡 ANALYTICS INTERPRETATION:`);
    lines.push(`Should I proactively highlight unusual patterns in the data?`);
    lines.push(`- Sentiment shifts: If negative sentiment > 30%, should I suggest investigating recent conversations?`);
    lines.push(`- Topic spikes: If a topic suddenly dominates, should I mention it unprompted?`);
    lines.push(`- Protocol anomalies: If urgency triggers spike, should I recommend reviewing the protocol settings?`);

    return lines.join('\n');
}
