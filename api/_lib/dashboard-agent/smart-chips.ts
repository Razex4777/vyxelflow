/**
 * api/dashboard_agent/smart-chips.ts — AI-Powered Smart Chips Generator
 *
 * Uses NVIDIA NIM to generate fully contextual follow-up chips
 * grounded in the actual conversation — no fixed words, no templates.
 *
 * POST /api/dashboard_agent/smart-chips
 * Body: { messages: AgentMessage[] }
 * Returns: { chips: ActionChip[] }
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { generateNvidiaCompletion, NVIDIA_BACKGROUND_MODEL } from '../nvidia/index.js';

const supabaseUrl = [
    process.env.SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.VITE_SUPABASE_URL,
].find(v => v && v.startsWith('https://'));

const supabaseKey = [
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
].find(v => v && v.length > 20);

interface ActionChip {
    label: string;
    prompt: string;
    icon: string;
    variant: 'default' | 'accent';
}

interface AgentMessage {
    role: 'user' | 'assistant' | 'system';
    content: string;
    toolsUsed?: string[];
    toolCalls?: Array<{ name: string; args: Record<string, unknown> }>;
}

interface SmartChipsBody {
    messages: AgentMessage[];
    language?: string;
}

// ─── System Prompt ────────────────────────────────────────────────────────────
// Completely open-ended. No examples. No fixed words.
// Gemini must infer what the user would logically want to do next.

const SYSTEM_PROMPT = `You are an expert conversation analyst for a business AI assistant dashboard.

Your ONLY job: read the last few messages and infer 2-4 follow-up actions the user is MOST LIKELY to want next.

WHAT THE ASSISTANT CAN DO (chips must stay INSIDE these abilities):
- Write, rewrite, translate, shorten or restyle text/content it produced in this conversation.
- Analyze, compare or explain business data it already showed (analytics, conversations, campaigns).
- Re-use tools it ALREADY used in this conversation (visible in the "tools used" context) with different inputs.
- Answer follow-up questions about topics already discussed.

HARD BANS — NEVER suggest chips that:
- Ask the assistant to debug, inspect, or fix code, a codebase, servers, logs, or errors. It has NO access to any of those.
- Require tools, apps, permissions or integrations NOT already used in this conversation (no "check the database", no "open the browser", no "restart the server").
- React to an error/failure message by suggesting troubleshooting. If the LAST assistant message is an error or apology about a failure, the ONLY acceptable chip is retrying the user's ORIGINAL request (label like "Try again"), or output [] if there is no clear request to retry.
- Are generic filler ("Summarize", "Translate", "Shorter") unless the conversation content genuinely calls for it.

CRITICAL RULES:
1. Generate between 2-4 chips (vary the count naturally). Output [] when nothing grounded fits — an empty array is BETTER than an off-topic chip.
2. Base chips 100% on the actual conversation content and stay strictly within the abilities above.
3. Each chip's LABEL must be a sharp, specific action (2-4 words max). Examples of good specificity:
   - If the AI wrote a Facebook caption → "Add hashtags", "Make it viral", "Try formal tone"
   - If the AI analyzed ad performance → "Compare last week", "Show worst campaigns"
   - If the AI answered a customer question → "Draft a reply", "Explain the sentiment"
4. The PROMPT must be a 1-sentence, unambiguous instruction the assistant can execute immediately with what it already has.
5. Choose the ICON that best fits the action from this list (string, no other values allowed):
   scissors, file, message, languages, list, sparkles, code, send, copy, chart, image, arrow-right, refresh, user, star, alert, eye, edit, trash, download
6. Set "variant": "accent" only for the most exciting/high-value chip. Everything else is "default".
7. NEVER output markdown. ONLY output a raw JSON array with this shape:
[{"label":"...", "prompt":"...", "icon":"...", "variant":"default"}]`;

// ─── Handler ──────────────────────────────────────────────────────────────────

export async function smartChipsHandler(req: VercelRequest, res: VercelResponse) {
    if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        return res.status(204).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing authorization header' });
    }

    const token = authHeader.slice(7);

    if (!supabaseUrl || !supabaseKey) {
        console.error('[smart-chips] Missing SUPABASE config');
        return res.status(500).json({ error: 'Server configuration error' });
    }

    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
    try {
        const { data: { user }, error: authError } = await supabase.auth.getUser(token);
        if (authError || !user) {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }
    } catch {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }

    try {
        // Guard: missing/malformed body is a client error, not a 500
        if (!req.body || typeof req.body !== 'object') {
            return res.status(400).json({ error: 'Missing request body' });
        }
        const body = req.body as SmartChipsBody;
        const messages = Array.isArray(body.messages) ? body.messages : [];

        if (messages.length === 0) {
            return res.status(200).json({ chips: [] });
        }

        // Build rich conversation context — last 8 messages, up to 600 chars each
        // Include tool usage so Gemini knows what the agent actually DID
        const conversationLines: string[] = messages.slice(-8).map(m => {
            const role =
                m.role === 'user' ? 'User' :
                    m.role === 'assistant' ? 'Assistant' :
                        m.role === 'system' ? 'System' :
                            'Unknown';
            // Strip any <think> blocks if present to keep it clean
            const cleanContent = m.content.replace(/<think>[\s\S]*?<\/think>/gi, '').substring(0, 600);
            return `${role}: ${cleanContent}`;
        });

        // Extract last assistant message topic for extra focus
        const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant');
        const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');

        // Ground "re-use tools" suggestions in what the agent actually fired
        const toolsUsed = Array.from(new Set(
            messages.flatMap(m => [
                ...(m.toolsUsed || []),
                ...((m.toolCalls || []).map(tc => tc.name)),
            ])
        )).slice(0, 15);

        const contextBlock = [
            `=== Recent Conversation ===`,
            conversationLines.join('\n\n'),
            ``,
            `=== Tools the assistant ACTUALLY used in this conversation ===`,
            toolsUsed.length > 0 ? toolsUsed.join(', ') : '(none — do NOT suggest any tool-based action)',
            ``,
            `=== Focus ===`,
            `Last user request: "${lastUserMsg?.content?.replace(/<think>[\s\S]*?<\/think>/gi, '').substring(0, 200) ?? ''}"`,
            `Last assistant response summary: "${lastAssistant?.content?.replace(/<think>[\s\S]*?<\/think>/gi, '').substring(0, 300) ?? ''}"`,
            ``,
            `Based on this conversation, what are the 2-4 most useful follow-up actions for the user? Remember the hard bans. Output ONLY the JSON array.`,
        ].filter(Boolean).join('\n');

        const llmResult = await generateNvidiaCompletion([
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: contextBlock }
        ], {
            model: NVIDIA_BACKGROUND_MODEL,
            // Measured 2026-07-21: at 1024 this prompt returned EMPTY in 2 of 3
            // runs — the model's reasoning phase alone spent the full budget.
            // 2048 was 3/3, taking 17-48s, hence the matching timeout.
            maxTokens: 2048,
            timeoutMs: 50_000,
            temperature: 0.8
        });

        // Metadata only — never log conversation-derived content
        console.log('[smart-chips] LLM result:', {
            success: llmResult.success,
            textLength: llmResult.text?.length ?? 0,
        });

        const chips = llmResult.success && llmResult.text ? parseChips(llmResult.text) : [];

        console.log('[smart-chips] Parsed chips:', chips.length);

        return res.status(200).json({ chips });
    } catch (error) {
        console.error('[smart-chips] Error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}



// ─── Parser & Validator ───────────────────────────────────────────────────────

const VALID_ICONS = new Set([
    'scissors', 'file', 'message', 'languages', 'list', 'sparkles',
    'code', 'send', 'copy', 'chart', 'image', 'arrow-right', 'refresh',
    'user', 'star', 'alert', 'eye', 'edit', 'trash', 'download',
]);

function parseChips(rawText: string): ActionChip[] {
    if (!rawText) return [];

    try {
        // Strip markdown fences if Gemini wraps in ```json
        const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const jsonMatch = cleaned.match(/\[[\s\S]*\]/);
        if (!jsonMatch) return [];

        const parsed = JSON.parse(jsonMatch[0]) as ActionChip[];

        return parsed
            .filter(c => c.label && c.prompt)
            .slice(0, 4)
            .map(c => ({
                label: String(c.label).substring(0, 24),
                prompt: String(c.prompt).substring(0, 250),
                icon: VALID_ICONS.has(c.icon) ? c.icon : 'message',
                variant: c.variant === 'accent' ? 'accent' : 'default',
            }));
    } catch {
        return [];
    }
}
