import type { AgentContext } from '../types';

export function buildRouteContext(context: AgentContext): string {
    const lines = [
        `--- CONTEXT AWARENESS ---`,
        `The owner is currently viewing: ${context.route.path}`,
        `Section: ${context.route.description}`,
    ];

    if (context.route.dataSummary?.trim()) {
        lines.push(`\nVisible Data Summary:\n${context.route.dataSummary}`);
    }

    // Strategic question: Route-aware proactive suggestions
    lines.push('');
    lines.push(`💡 ROUTE-AWARE BEHAVIOR:`);
    lines.push(`Should I proactively suggest relevant actions based on the current section? For example:`);
    lines.push(`- If viewing Protocols → suggest checking recent logs or toggling settings`);
    lines.push(`- If viewing Analytics → highlight anomalies or trends`);
    lines.push(`- If viewing Inbox → prioritize urgent conversations`);
    lines.push(`- If viewing Tools → suggest enabling useful disabled providers`);

    return lines.join('\n');
}
