import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSupabaseClient } from '../_lib/services/supabase/client.js';
import { getPageConfig } from '../_lib/services/supabase/pages.js';
import { sendMessage } from '../_lib/services/facebook.js';
import { saveChatMessage } from '../_lib/services/supabase/chat-mutations.js';
import { routeToolCall } from '../_lib/mcp/tool-router.js';
import { generateAIResponse } from '../_lib/gemini/index.js';
import { getChatHistory } from '../_lib/services/supabase/chat.js';
import { getChatbotSettings } from '../_lib/services/supabase/pages.js';
import { fetchUserProfile, buildUserContext } from '../_lib/gemini/context/facebook_user.js';
import { buildUserBehaviorContext } from '../_lib/gemini/context/user_behavior.js';
import { runApprovalAgenticResume } from '../_lib/tool-approvals-agentic-resume.js';

interface ResolveRequest {
    id: string;
    action: 'approve' | 'reject';
    note?: string;
}

function isValidRequest(body: unknown): body is ResolveRequest {
    if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch { return false; }
    }
    if (!body || typeof body !== 'object') return false;
    const obj = body as Record<string, unknown>;
    return (
        typeof obj.id === 'string' && obj.id.length > 0 &&
        (obj.action === 'approve' || obj.action === 'reject')
    );
}

/**
 * Unified Tool Approvals API
 * GET  /api/tool-approvals - List pending approvals
 * POST /api/tool-approvals - Resolve (approve/reject) an approval
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    // Auth check for both methods
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized — missing token' });
    }

    const token = authHeader.replace('Bearer ', '');
    const supabase = getSupabaseClient();

    try {
        const { data: { user }, error: authError } = await supabase.auth.getUser(token);
        if (authError || !user) {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }

        const profileId = user.id;

        // ═══════════════════════════════════════════════════════════
        // GET - List pending approvals
        // ═══════════════════════════════════════════════════════════
        if (req.method === 'GET') {
            const { data, error } = await supabase
                .from('tool_approval_queue')
                .select('*')
                .eq('profile_id', profileId)
                .eq('status', 'pending')
                .order('created_at', { ascending: false });

            if (error) {
                console.error('[ApprovalAPI] List error:', error.message);
                return res.status(500).json({ error: 'Failed to fetch approvals' });
            }

            return res.status(200).json({ approvals: data ?? [] });
        }

        // ═══════════════════════════════════════════════════════════
        // POST - Resolve approval (approve/reject)
        // ═══════════════════════════════════════════════════════════
        if (req.method === 'POST') {
            if (!isValidRequest(req.body)) {
                return res.status(400).json({ error: 'Missing or invalid id/action' });
            }

            const parsedBody = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
            const { id, action, note } = parsedBody as ResolveRequest;

            // Fetch the approval request
            const { data: approval, error: fetchErr } = await supabase
                .from('tool_approval_queue')
                .select('*')
                .eq('id', id)
                .eq('profile_id', profileId)
                .single();

            if (fetchErr || !approval) {
                return res.status(404).json({ error: 'Approval request not found' });
            }

            const pageConfig = await getPageConfig(approval.page_id);
            if (!pageConfig?.access_token) {
                console.warn('[ApprovalResolve] ⚠️ No page config / access_token — cannot send follow-up');
            }

            let executionResult: Record<string, unknown> | null = null;
            let finalMessage = '';

            // APPROVE → Execute tool
            if (action === 'approve') {
                console.log(`[ApprovalResolve] ✅ Approving: ${approval.tool_name}`);

                try {
                    const toolResult = await routeToolCall(
                        { name: approval.tool_name, args: approval.tool_args as Record<string, any> },
                        profileId,
                        { bypassApproval: true }
                    );

                    executionResult = {
                        success: toolResult.success,
                        content: toolResult.content?.substring(0, 500),
                        isError: toolResult.isError || false,
                    };

                    finalMessage = `[SYSTEM RESUME — TOOL APPROVED]
Tool '${approval.tool_name}' was just approved by the owner and finished running.
Tool result: ${JSON.stringify(executionResult).substring(0, 500)}
${note ? `Owner note: "${note}"` : ''}

⚠️ CRITICAL — DO NOT JUST REPLY YET. RESUME THE PAUSED WORKFLOW.

You paused a multi-step workflow earlier when this tool needed approval. Now that it ran, you must finish what you started — not just announce the approval.

Do this silently before writing any reply:

1. RE-READ the entire recent conversation. What was the user's original request? Be specific — "send an email", "book a slot", "save this lead", "process this payment", "publish this post", whatever it was.
2. List the steps that request normally requires. The tool that was just approved is ONE of those steps — usually not the last one.
3. Look at the tool result you just got. Does it contain data (an ID, URL, token, record, confirmation code) that another tool now needs as input? If yes, that next tool is your next call.
4. Are there steps after that? Keep chaining. Use sequential thinking — each tool result tells you what's still missing for the user's original ask.
5. Only when EVERY remaining step has been called and returned successfully do you reply to the user.

Hard rules:
- Do NOT ask the user "should I continue?" — they already asked, the owner already approved, just continue.
- Do NOT say "saved", "sent", "booked", "done" until the FINAL step in the chain returned success.
- Do NOT skip a step because you're worried about another approval — call the next tool. If it also needs approval, fine, you'll be resumed again.
- If any tool in the remaining chain returns an error, stop, do not pretend success, and reply with an honest fallback (see your custom prompt's honest-fallback rules if any).

The user is waiting. Resume now.`;

                } catch (toolErr) {
                    console.error('[ApprovalResolve] ❌ Tool execution failed:', toolErr);
                    executionResult = {
                        success: false,
                        error: toolErr instanceof Error ? toolErr.message : 'Tool execution failed',
                    };
                    finalMessage = `[SYSTEM TOOL ERROR] Tool '${approval.tool_name}' was approved but failed to execute with error: ${executionResult.error}. Tell the user there was a technical glitch while executing their request.`;
                }
            }

            // REJECT → Generate rejection message
            if (action === 'reject') {
                console.log(`[ApprovalResolve] ❌ Rejecting: ${approval.tool_name}`);
                finalMessage = `[SYSTEM TOOL REJECTED] The owner explicitly rejected the execution of the tool '${approval.tool_name}'. ` +
                    (note ? `The owner provided this exact reason/note: "${note}". ` : `No specific reason was provided. `) +
                    `Please politely inform the user that their request could not be processed at this time based on the owner's decision.`;
            }

            // Send AI response to customer
            if (pageConfig?.access_token && finalMessage) {
                try {
                    const history = await getChatHistory(approval.page_id, approval.sender_psid, 10);
                    const chatbotSettings = await getChatbotSettings(approval.page_id);
                    const profileResponse = await fetchUserProfile(approval.sender_psid, pageConfig.access_token);
                    const userContext = buildUserContext(profileResponse);
                    const behaviorContext = await buildUserBehaviorContext(approval.page_id, approval.sender_psid, false);

                    let responseText = '';
                    let extraTools: string[] = [];

                    if (action === 'approve') {
                        // ── Resume the paused agentic workflow ──
                        // The bot may need to chain follow-up tool calls (e.g. APPEND
                        // after CREATE_SPREADSHEET) before replying to the customer.
                        const resume = await runApprovalAgenticResume({
                            resumeSystemMessage: finalMessage,
                            history,
                            pageConfig,
                            userContext,
                            chatbotSettings,
                            behaviorContext,
                            profileId,
                        });
                        responseText = resume.text || "تم تأكيد طلبك، سنتواصل معك قريباً.";
                        extraTools = resume.toolsUsed;
                        if (resume.hitMaxDepth) {
                            console.warn('[ApprovalResolve] ⚠️ Resume loop hit max depth.');
                        }
                    } else {
                        // Reject: simple single-shot response, no follow-up tools needed.
                        const aiResponse = await generateAIResponse(
                            finalMessage,
                            history,
                            pageConfig,
                            undefined,
                            userContext,
                            chatbotSettings,
                            behaviorContext,
                            profileId
                        );
                        responseText = aiResponse.text || "عذراً، لا يمكننا معالجة طلبك حالياً.";
                    }

                    await sendMessage(approval.sender_psid, responseText, pageConfig.access_token)
                        .catch(err => console.error('[ApprovalResolve] AI follow-up send failed:', err));

                    const toolsTrail = action === 'approve'
                        ? [`approval:${approval.tool_name}`, ...extraTools].join(',')
                        : `rejected:${approval.tool_name}`;

                    await saveChatMessage({
                        page_id: approval.page_id,
                        user_sender_id: approval.sender_psid,
                        message: responseText,
                        role: 'assistant',
                        tools_used: toolsTrail,
                    }).catch(() => { });

                } catch (genErr) {
                    console.error('[ApprovalResolve] ❌ Failed to generate or send AI response:', genErr);
                    const fallbackMessage = "عذراً، حدث خطأ تقني أثناء معالجة طلبك. يرجى المحاولة لاحقاً.";
                    await sendMessage(approval.sender_psid, fallbackMessage, pageConfig.access_token)
                        .catch(err => console.error('[ApprovalResolve] Fallback send failed:', err));
                    await saveChatMessage({
                        page_id: approval.page_id,
                        user_sender_id: approval.sender_psid,
                        message: fallbackMessage,
                        role: 'assistant',
                        tools_used: `error_fallback:${approval.tool_name}`,
                    }).catch(() => { });
                }
            }

            // Delete the row
            const { error: deleteErr } = await supabase
                .from('tool_approval_queue')
                .delete()
                .eq('id', id);

            if (deleteErr) {
                console.error('[ApprovalResolve] ⚠️ Delete failed (non-fatal):', deleteErr.message);
            }

            return res.status(200).json({
                success: true,
                action,
                tool_name: approval.tool_name,
                execution_result: executionResult,
            });
        }

        return res.status(405).json({ error: 'Method not allowed' });

    } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        console.error('[ApprovalAPI] Handler error:', msg);
        return res.status(500).json({ error: msg });
    }
}
