/**
 * Subagents Context — Sequential orchestration instructions
 *
 * Builds the subagents context block for the agent's system prompt.
 * Informs the model about blocking behavior, parallel execution,
 * and best practices for subagent usage.
 */

import type { AgentContext } from '../types';

export function buildSubagentContext(context: AgentContext): string {
    const subagents = context.subagents;

    // Always include the capability docs, even if no subagents exist yet
    const lines = [
        `--- SUBAGENTS (AUTONOMOUS WORKERS) ---`,
        `You can spawn autonomous subagents using the spawn_subagent tool to handle complex subtasks.`,
        ``,
        `EXECUTION MODEL — BLOCKING (SEQUENTIAL THINKING):`,
        `- When you call spawn_subagent, you PAUSE and WAIT until the subagent finishes its work.`,
        `- The subagent's final report is returned to you as the tool result, just like any other tool.`,
        `- You can then reason about the report and decide what to do next — true sequential thinking.`,
        `- This is NOT fire-and-forget. You WILL receive the results before continuing.`,
        ``,
        `PARALLEL EXECUTION:`,
        `- You can call spawn_subagent MULTIPLE TIMES in the SAME turn to run subagents in parallel.`,
        `- All parallel subagents will execute simultaneously, and you will receive ALL their reports at once.`,
        `- Example: spawn 3 subagents (research, analysis, writing) → all 3 run in parallel → you get 3 reports back.`,
        `- Use parallel spawning when subtasks are independent of each other for maximum speed.`,
        ``,
        `BEST PRACTICES:`,
        `- Give each subagent a clear, focused task with specific system instructions.`,
        `- Subagents have access to the same MCP tools as you (except spawn_subagent — no recursion).`,
        `- Budgets (tool calls and runtime) are managed automatically — you don't need to set them.`,
        `- After receiving reports, synthesize findings and present a unified response to the user.`,
        `- Use subagents for: deep research, multi-source data gathering, parallel analysis, complex tool workflows.`,
        `- Do NOT use subagents for simple single-tool tasks you can do yourself.`,
    ];

    // Append current subagent status if any exist
    if (subagents && subagents.length > 0) {
        const active = subagents.filter(s => s.status === 'pending' || s.status === 'running');
        const recentCompleted = subagents
            .filter(s => s.status === 'completed' || s.status === 'failed' || s.status === 'timeout')
            .sort((a, b) => (b.completed_at ?? 0) - (a.completed_at ?? 0))
            .slice(0, 5);

        if (active.length > 0) {
            lines.push(`\nActive Subagents:`);
            active.forEach(s => {
                lines.push(`- ID: ${s.id} | Name: "${s.name}" | Status: ${s.status}`);
                lines.push(`  Task: ${s.initial_task}`);
            });
        }

        if (recentCompleted.length > 0) {
            lines.push(`\nRecent Completed Subagents:`);
            recentCompleted.forEach(s => {
                lines.push(`- ID: ${s.id} | Name: "${s.name}" | Status: ${s.status}`);
                if (s.report) {
                    const reportStr = s.report.length > 300 ? s.report.substring(0, 300) + '... (truncated)' : s.report;
                    lines.push(`  Report: ${reportStr}`);
                }
            });
        }
    }

    return lines.join('\n');
}
