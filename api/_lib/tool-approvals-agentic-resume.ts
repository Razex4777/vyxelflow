/**
 * Agentic resume loop for the post-approval path.
 *
 * When the boss approves a queued tool, we don't just want to fire the tool
 * and reply "done" — we need to RE-ENGAGE the agent so it can finish the
 * multi-step workflow it paused. Example: lead-capture flow paused at
 * CREATE_SPREADSHEET → after approval, the bot must run APPEND with the
 * new sheet's ID before saying "saved".
 *
 * This mirrors the loop in `api/_lib/ai-chat-webhook/message-processing/index.ts`
 * but is invoked from the approval handler with a synthetic resume message
 * already in history.
 */
import type { FacebookPage } from '../_lib/services/supabase/types/facebook_page.types.js';
import type { ChatbotSettings } from '../_lib/services/supabase/types/chatbot_settings.types.js';
import type { ChatMessage } from '../_lib/services/supabase/types/chat_log.types.js';
import type { UserContext } from '../_lib/gemini/context/facebook_user.js';
import type { UserBehaviorContext } from '../_lib/gemini/context/user_behavior.js';
import { generateAIResponse } from '../_lib/gemini/index.js';
import { routeToolCall, tryParseToolCallFromText } from '../_lib/mcp/tool-router.js';
import { CHAT_CONFIG } from '../_lib/gemini/config.js';

interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

interface ResumeArgs {
  resumeSystemMessage: string;   // The [SYSTEM RESUME — TOOL APPROVED] payload
  history: ChatMessage[];        // Recent chat history (already fetched by caller)
  pageConfig: FacebookPage;
  userContext: UserContext | null;
  chatbotSettings: ChatbotSettings | null;
  behaviorContext: UserBehaviorContext | null;
  profileId: string;
}

interface ResumeResult {
  text: string;
  toolsUsed: string[];
  hitMaxDepth: boolean;
}

/**
 * Run the resume agentic loop. Returns the final assistant text + tools used.
 * The caller is responsible for sending the text to Messenger and persisting
 * the chat row.
 */
export async function runApprovalAgenticResume(args: ResumeArgs): Promise<ResumeResult> {
  const {
    resumeSystemMessage,
    pageConfig,
    userContext,
    chatbotSettings,
    behaviorContext,
    profileId,
  } = args;

  const MAX_DEPTH = CHAT_CONFIG.maxAgenticDepth;
  const toolsUsed: string[] = [];

  // Seed the conversation with the resume signal as a "user" turn so the model
  // treats it as the next thing to react to.
  let history: ChatMessage[] = [
    ...args.history,
    { role: 'user', content: resumeSystemMessage } as ChatMessage,
  ];

  // First model call — let it decide whether to call tools or just reply.
  let response = await generateAIResponse(
    '',
    history,
    pageConfig,
    undefined,
    userContext ?? undefined,
    chatbotSettings ?? undefined,
    behaviorContext ?? undefined,
    profileId,
    null,
  );

  let activeToolCalls: ToolCall[] | undefined =
    response.functionCalls ||
    (response.functionCall ? [response.functionCall] : undefined);

  if ((!activeToolCalls || activeToolCalls.length === 0) && response.text) {
    const parsed = tryParseToolCallFromText(response.text);
    if (parsed) activeToolCalls = [parsed];
  }

  // No tools requested → bot just wants to reply. Use that text.
  if (!activeToolCalls || activeToolCalls.length === 0) {
    return {
      text: response.text || '',
      toolsUsed,
      hitMaxDepth: false,
    };
  }

  // Tool-execution loop (mirrors message-processing/index.ts).
  let depth = 0;
  let finalText = '';

  while (activeToolCalls && activeToolCalls.length > 0 && depth < MAX_DEPTH) {
    const currentBatch = activeToolCalls;
    toolsUsed.push(...currentBatch.map(t => t.name));
    console.log(
      `[ApprovalResume] 🔄 Depth ${depth + 1}/${MAX_DEPTH} | Executing ${currentBatch.length} tool(s): ${currentBatch.map(t => t.name).join(', ')}`,
    );

    const settled = await Promise.allSettled(
      currentBatch.map(async (call) => {
        const result = await routeToolCall(
          { name: call.name, args: call.args as Record<string, any> },
          profileId,
        );
        return { name: call.name, result };
      }),
    );

    const results = settled.map((s, i) =>
      s.status === 'fulfilled'
        ? s.value
        : {
          name: currentBatch[i].name,
          result: { isError: true, content: String(s.reason), success: false },
        },
    );

    // Feed tool results back to the model so it can pick the next step
    // or write the final user-facing reply.
    const toolResultMessages = results.map(({ name, result }) => {
      const safe = result?.content != null ? String(result.content) : '';
      return result.isError
        ? `[SYSTEM: Tool "${name}" returned an error:]\n${safe}`
        : `[SYSTEM: Tool "${name}" returned data:]\n${safe.substring(0, 4000)}`;
    });

    history = [
      ...history,
      { role: 'assistant', content: `[Continuing workflow with tools: ${currentBatch.map(t => t.name).join(', ')}...]` } as ChatMessage,
      { role: 'user', content: toolResultMessages.join('\n\n') } as ChatMessage,
    ];

    const followUp = await generateAIResponse(
      '',
      history,
      pageConfig,
      undefined,
      userContext ?? undefined,
      chatbotSettings ?? undefined,
      behaviorContext ?? undefined,
      profileId,
      null,
    );

    let nextCalls: ToolCall[] | undefined =
      followUp.functionCalls ||
      (followUp.functionCall ? [followUp.functionCall] : undefined);

    if ((!nextCalls || nextCalls.length === 0) && followUp.text) {
      const parsed = tryParseToolCallFromText(followUp.text);
      if (parsed) nextCalls = [parsed];
    }

    if (nextCalls && nextCalls.length > 0) {
      activeToolCalls = nextCalls;
      depth++;
    } else {
      finalText = followUp.text || '';
      activeToolCalls = undefined;
    }
  }

  if (depth >= MAX_DEPTH && !finalText) {
    console.warn(`[ApprovalResume] ⚠️ Hit max depth (${MAX_DEPTH}). Asking for summary.`);
    const summary = await generateAIResponse(
      '',
      [
        ...history,
        {
          role: 'user',
          content: '[SYSTEM: Tool execution paused due to multi-step limits. Reply to the user summarizing the outcome so far. Do not request more tools.]',
        } as ChatMessage,
      ],
      pageConfig,
      undefined,
      userContext ?? undefined,
      chatbotSettings ?? undefined,
      behaviorContext ?? undefined,
      undefined, // block more tool calls
      null,
    );
    finalText = summary.text || '';
    return { text: finalText, toolsUsed, hitMaxDepth: true };
  }

  return { text: finalText, toolsUsed, hitMaxDepth: false };
}
