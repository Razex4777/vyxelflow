# 👥 Specialists

![Specialists](/assets/help/10-4-specialists-banner.jpg)

For complex work, Dashboard Agent can delegate focused parts of the request to **specialists**,
wait for their findings, and combine the result in the parent conversation.

## What You See

| Status | Meaning |
|---|---|
| **Queued** | Waiting to begin |
| **Working / Running** | Actively completing the assigned task |
| **Approval Needed** | A connected action needs your decision |
| **Done / Completed** | A final report is ready |
| **Failed** | The task could not complete |
| **Timeout** | The safety time limit was reached |

Each specialist card shows its name, focused task, progress, elapsed time, tools used, and retry
count. If approval is needed, the decision appears in the parent chat and the specialist continues.

## Inspect the Work

Open a specialist to view its **read-only work stream**. The details panel includes:

- assigned task and instructions;
- connected tools used;
- elapsed time and message count;
- final report when completed.

The read-only view preserves a clear audit trail. Continue directing the overall job from the parent
chat instead of trying to message a specialist directly.

## Safety Guardrails

Each specialist is limited to **30 connected-tool calls** and **10 minutes**. Automatic retries are
shown when used. These guardrails prevent one delegated task from running indefinitely.

Dashboard Agent decides when focused delegation is useful. There is no need to manually create a
specialist for every task.

## Best Requests for Specialists

| Good fit | Example |
|---|---|
| **Parallel investigation** | Compare customer sentiment, content performance, and unresolved cases |
| **Focused research** | Investigate a competitor while the main chat prepares positioning |
| **Multi-part review** | Audit several operating areas and combine prioritized findings |

💡 Ask for one final decision or ranked action list so delegated findings converge into a useful
business outcome.

---

## Next Step ➜

Reopen and recover work in **[History, Recovery & Usage](10-5-history-recovery.md)**.
