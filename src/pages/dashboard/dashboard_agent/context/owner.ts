import type { AgentContext } from '../types';

export function buildOwnerContext(context: AgentContext): string {
    return `--- OWNER PROFILE ---
Owner: ${context.owner.name || 'Owner'}
Email: ${context.owner.email}
Plan: ${context.owner.planName}`;
}
