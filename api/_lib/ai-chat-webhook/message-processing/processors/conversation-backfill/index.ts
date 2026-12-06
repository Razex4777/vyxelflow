/**
 * Conversation Backfill — Pre-integration Context Recovery
 * ─────────────────────────────────────────────────────────────────────────
 * When a customer messages the page for the first time after the AI bot is
 * connected, the bot has zero context about conversations that happened
 * before (manual chats in Inbox, prior to webhook setup, etc.).
 *
 * This module fetches the recent conversation history from the Facebook Graph
 * API, runs it through Gemini Flash Lite to generate a concise summary, and
 * stores it in the `conversation_summaries` table. The summary is then
 * injected into the AI's system prompt so the bot can pick up where the
 * human left off.
 *
 * Pipeline:
 *   1. fetchConversationFromGraph() — GET /{page-id}/conversations?user_id={psid}
 *   2. formatMessagesForSummary()   — flatten to text with role labels
 *   3. summarizeWithGemini()        — Gemini Flash Lite generates a concise summary
 *   4. Store in conversation_summaries table
 *   5. getConversationSummary()     — lookup for the message processor
 */

import { getSupabaseClient } from '../../../../services/supabase/client.js';
import { getGeminiApiKey, markKeyRateLimited } from '../../../../gemini/key-rotator.js';
import { FB_API_VERSION, FB_BASE_URL } from '../../../../services/facebook/constants.js';
import { maskPsid } from '../../../../utils/privacy.js';

// ── Config ──────────────────────────────────────────────────────────────────

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const GRAPH_TIMEOUT_MS = 5000;
const GEMINI_TIMEOUT_MS = 8000;
const IMAGE_FETCH_TIMEOUT_MS = 5000;
const MAX_MESSAGES_TO_FETCH = 20;
const MAX_SUMMARY_LENGTH = 500;
/**
 * Messages newer than this are the IN-FLIGHT exchange (the message the
 * customer just sent — Graph API returns it as part of the thread). They are
 * NOT prior history and must not produce a junk "customer initiated contact"
 * summary for users with no real past.
 */
const RECENT_EXCHANGE_WINDOW_MS = 2 * 60_000;
/** Minimum REAL prior messages required before a backfill summary is stored */
const MIN_PRIOR_MESSAGES = 2;
const MAX_IMAGES_TO_FETCH = 5; // Cap to keep payload manageable
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB per image

// ── Types ───────────────────────────────────────────────────────────────────

interface GraphMessage {
    id: string;
    message: string;
    from: { id: string; name?: string };
    created_time: string;
    attachments?: Array<{ type: string; payload?: { url?: string } }>;
}

interface GraphConversation {
    id: string;
    messages?: {
        data: GraphMessage[];
        paging?: { cursors: { before: string; after: string } };
    };
}

interface FormattedMessage {
    role: 'user' | 'assistant';
    text: string;
    timestamp: string;
    imageUrls: string[]; // Image attachment URLs for multimodal summarization
}

interface InlineImage {
    mimeType: string;
    data: string; // base64
}

// ── Graph API Fetcher ───────────────────────────────────────────────────────

/**
 * Fetch recent conversation messages from Facebook Graph API.
 * Returns messages in chronological order (oldest first).
 *
 * @param pageId - The Facebook page ID
 * @param psid - The customer's Page-Scoped ID
 * @param accessToken - Page access token
 * @returns Array of messages with role and text, or null on failure
 */
async function fetchConversationFromGraph(
    pageId: string,
    psid: string,
    accessToken: string,
): Promise<FormattedMessage[] | null> {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), GRAPH_TIMEOUT_MS);

        // Graph API: Get conversation thread for this user
        const url = new URL(`${FB_BASE_URL}/${pageId}/conversations`);
        url.searchParams.set('user_id', psid);
        url.searchParams.set(
            'fields',
            'messages{message,from,created_time,attachments{type,payload{url}}}',
        );
        url.searchParams.set('access_token', accessToken);

        const response = await fetch(url.toString(), {
            signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
            console.warn(`[Backfill] Graph API returned ${response.status} for ${maskPsid(psid)}`);
            return null;
        }

        const data = await response.json();

        // Graph API returns { data: [{ id, messages: { data: [...] } }] }
        const conversations: GraphConversation[] = data?.data || [];
        if (conversations.length === 0) {
            console.log(`[Backfill] No conversations found on Graph API for ${maskPsid(psid)}`);
            return null;
        }

        // Take the first conversation thread (most recent)
        const messages = conversations[0]?.messages?.data || [];
        if (messages.length === 0) {
            console.log(`[Backfill] Conversation thread exists but no messages for ${maskPsid(psid)}`);
            return null;
        }

        // Sort by created_time (oldest first for chronological summary)
        const sorted = [...messages].sort((a, b) =>
            new Date(a.created_time).getTime() - new Date(b.created_time).getTime(),
        );

        // Map to our format: if from.id === psid, it's the customer (user);
        // if from.id === pageId, it's the page (assistant)
        const formatted: FormattedMessage[] = sorted.slice(-MAX_MESSAGES_TO_FETCH).map(msg => {
            const isCustomer = msg.from?.id === psid;
            let text = msg.message || '';
            const imageUrls: string[] = [];

            // Process attachments: collect image URLs for multimodal, note other types as text
            if (msg.attachments && msg.attachments.length > 0) {
                for (const att of msg.attachments) {
                    if (att.type === 'image' && att.payload?.url) {
                        imageUrls.push(att.payload.url);
                    } else if (att.type === 'video' || att.type === 'audio' || att.type === 'file') {
                        const typeLabel = att.type === 'audio' ? 'voice message' : att.type;
                        text += text ? ` [${typeLabel} attachment]` : `[${typeLabel} attachment]`;
                    } else {
                        const typeLabel = att.type || 'unknown';
                        text += text ? ` [${typeLabel} attachment]` : `[${typeLabel} attachment]`;
                    }
                }
            }

            return {
                role: (isCustomer ? 'user' : 'assistant') as 'user' | 'assistant',
                text: text || '[empty message]',
                timestamp: msg.created_time,
                imageUrls,
            };
        });

        console.log(`[Backfill] Fetched ${formatted.length} messages from Graph API for ${maskPsid(psid)}`);
        return formatted;
    } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
            console.warn(`[Backfill] Graph API timeout for ${maskPsid(psid)}`);
        } else {
            console.error('[Backfill] Graph API fetch error:', error instanceof Error ? error.message : error);
        }
        return null;
    }
}

// ── Gemini Summarizer ───────────────────────────────────────────────────────

/**
 * Format messages into a text blob for Gemini to summarize.
 * Image URLs are collected separately for multimodal input.
 */
function formatMessagesForSummary(messages: FormattedMessage[]): { text: string; imageUrls: string[] } {
    const lines: string[] = [];
    const imageUrls: string[] = [];

    for (const m of messages) {
        const who = m.role === 'user' ? 'Customer' : 'Business';
        lines.push(`${who}: ${m.text}`);
        // Collect image URLs (capped at MAX_IMAGES_TO_FETCH total)
        for (const url of m.imageUrls) {
            if (imageUrls.length < MAX_IMAGES_TO_FETCH) {
                imageUrls.push(url);
                lines.push(`[Customer sent an image — see attached]`);
            }
        }
    }

    return { text: lines.join('\n'), imageUrls };
}

/**
 * Download an image from a URL and convert to base64 for Gemini inline_data.
 * Uses the same pattern as comment-bridge/decision.ts.
 * Returns null on any failure.
 */
async function fetchImageAsInline(url: string): Promise<InlineImage | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
            console.warn(`[Backfill] Image fetch ${res.status} for ${url.slice(0, 80)}`);
            return null;
        }
        const buf = await res.arrayBuffer();
        if (buf.byteLength > MAX_IMAGE_BYTES) {
            console.warn(`[Backfill] Image too large: ${(buf.byteLength / 1024 / 1024).toFixed(1)}MB`);
            return null;
        }
        const mimeType = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
        return { mimeType, data: Buffer.from(buf).toString('base64') };
    } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
            console.warn('[Backfill] Image fetch timeout');
        } else {
            console.warn('[Backfill] Image fetch error:', err instanceof Error ? err.message : err);
        }
        return null;
    } finally {
        clearTimeout(timer);
    }
}

/** Optional overrides so other processors (conversation-compact) can reuse
 *  this summarizer with their own prompt and size limits. */
export interface SummarizerOptions {
    systemPrompt?: string;
    maxOutputTokens?: number;
    maxLength?: number;
}

/**
 * Generate a concise summary of the conversation using Gemini Flash Lite.
 * Uses the same key rotation + retry pattern as the main chatbot:
 * loops up to 3 times, rotating to the next API key on each attempt.
 * The summary is in the same language as the conversation (auto-detected by Gemini).
 *
 * Exported for reuse by the conversation-compact processor (rolling memory
 * merge) — pass a custom systemPrompt via options.
 *
 * @param conversationText - The formatted conversation text
 * @returns Concise summary string, or null on failure
 */
export async function summarizeWithGemini(
    conversationText: string,
    images: InlineImage[] = [],
    options: SummarizerOptions = {},
): Promise<string | null> {
    const systemPrompt = options.systemPrompt ?? `You are a conversation summarizer for a customer support chatbot. Summarize the following conversation between a customer and a business page. The summary should:
- Be concise (max 3-4 sentences)
- Capture key topics discussed, decisions made, and any pending actions
- Be in the SAME LANGUAGE as the conversation (Arabic, French, English, etc.)
- Focus on business-relevant information (product interest, pricing, complaints, orders)
- Do NOT include greetings or small talk unless they reveal customer intent
- If images are attached, describe what the customer sent (product photos, screenshots, etc.) and include this in the summary

Output ONLY the summary text, no labels or formatting.`;

    // Custom prompts (compact merge) compose their own input — no prefix.
    const userMessage = options.systemPrompt
        ? conversationText
        : `Summarize this conversation:\n\n${conversationText}`;
    const maxRetries = 3;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
        const apiKey = getGeminiApiKey();
        if (!apiKey) {
            console.warn(`[Backfill] No Gemini API key available (attempt ${attempt + 1}/${maxRetries})`);
            break;
        }

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

            const response = await fetch(GEMINI_API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': apiKey,
                },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [
                        ...images.map(img => ({ inline_data: { mime_type: img.mimeType, data: img.data } })),
                        { text: userMessage },
                    ] }],
                    systemInstruction: { parts: [{ text: systemPrompt }] },
                    generationConfig: {
                        temperature: 0.3,
                        topP: 0.8,
                        topK: 20,
                        maxOutputTokens: options.maxOutputTokens ?? 256,
                    },
                }),
                signal: controller.signal,
            });

            clearTimeout(timeoutId);

            // Rate limited — mark key and rotate to next one
            if (response.status === 429 || response.status === 503) {
                markKeyRateLimited(apiKey);
                console.warn(`[Backfill] Gemini rate limited (${response.status}) on attempt ${attempt + 1}/${maxRetries}, rotating key...`);
                continue; // Try next key
            }

            if (!response.ok) {
                console.warn(`[Backfill] Gemini returned ${response.status} on attempt ${attempt + 1}`);
                break; // Non-retryable error, stop
            }

            const json = await response.json();
            const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;

            if (!text || text.trim().length === 0) {
                console.warn('[Backfill] Gemini returned empty summary');
                break;
            }

            // Success
            console.log(`[Backfill] Gemini summarization succeeded on attempt ${attempt + 1}`);
            return text.trim().substring(0, options.maxLength ?? MAX_SUMMARY_LENGTH);
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') {
                console.warn(`[Backfill] Gemini timeout on attempt ${attempt + 1}, rotating key...`);
                markKeyRateLimited(apiKey);
                continue; // Try next key on timeout
            } else {
                console.error(`[Backfill] Gemini error on attempt ${attempt + 1}:`, error instanceof Error ? error.message : error);
                break; // Non-retryable error
            }
        }
    }

    console.warn('[Backfill] Gemini summarization failed after all retries');
    return null;
}

// ── Storage ─────────────────────────────────────────────────────────────────

/**
 * Store or update a conversation summary in the conversation_summaries table.
 */
async function storeSummary(
    pageId: string,
    psid: string,
    summary: string,
    messageCount: number,
): Promise<boolean> {
    try {
        const supabase = getSupabaseClient();

        const { error } = await supabase
            .from('conversation_summaries')
            .upsert({
                page_id: pageId,
                psid: psid,
                summary,
                message_count: messageCount,
                last_summarized_at: new Date().toISOString(),
            }, {
                onConflict: 'page_id,psid',
            });

        if (error) {
            console.error('[Backfill] Failed to store summary:', error.message);
            return false;
        }

        return true;
    } catch (error) {
        console.error('[Backfill] Store error:', error instanceof Error ? error.message : error);
        return false;
    }
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Backfill conversation context for a customer.
 * Fetches the conversation from Graph API, summarizes it with Gemini,
 * and stores the summary in Supabase.
 *
 * This should be called when chat_logs is empty for a PSID (first interaction
 * with the bot) to give the AI context about pre-integration conversations.
 *
 * @param pageId - The Facebook page ID
 * @param psid - The customer's Page-Scoped ID
 * @param accessToken - Page access token
 * @returns The generated summary, or null if backfill failed/not needed
 */
export async function backfillConversationSummary(
    pageId: string,
    psid: string,
    accessToken: string,
): Promise<string | null> {
    try {
        console.log(`[Backfill] Starting conversation backfill for ${maskPsid(psid)}`);

        // 1. Fetch conversation from Graph API
        const messages = await fetchConversationFromGraph(pageId, psid, accessToken);
        if (!messages || messages.length === 0) {
            console.log(`[Backfill] No messages to summarize for ${maskPsid(psid)}`);
            return null;
        }

        // 1b. Drop the in-flight exchange: Graph returns the message the
        // customer JUST sent as part of the thread. If nothing meaningful
        // remains, this user has NO real prior history — store nothing
        // (prevents junk "customer initiated contact" summary rows).
        const priorCutoff = Date.now() - RECENT_EXCHANGE_WINDOW_MS;
        const priorMessages = messages.filter(
            (m) => new Date(m.timestamp).getTime() < priorCutoff,
        );
        if (priorMessages.length < MIN_PRIOR_MESSAGES) {
            console.log(`[Backfill] No real prior history for ${maskPsid(psid)} (${priorMessages.length} prior msg(s) after excluding in-flight exchange) — skipping summary`);
            return null;
        }

        // 2. Format for Gemini (text + collect image URLs)
        const { text: conversationText, imageUrls } = formatMessagesForSummary(priorMessages);
        console.log(`[Backfill] Formatted ${priorMessages.length} prior messages (${conversationText.length} chars, ${imageUrls.length} images) for Gemini`);

        // 3. Download images for multimodal input (up to MAX_IMAGES_TO_FETCH)
        const inlineImages: InlineImage[] = [];
        for (const url of imageUrls) {
            const img = await fetchImageAsInline(url);
            if (img) {
                inlineImages.push(img);
                console.log(`[Backfill] Downloaded image (${img.mimeType}, ${(img.data.length * 0.75 / 1024).toFixed(0)}KB)`);
            }
        }

        // 4. Summarize with Gemini (multimodal: text + images)
        const summary = await summarizeWithGemini(conversationText, inlineImages);
        if (!summary) {
            console.warn(`[Backfill] Gemini summarization failed for ${maskPsid(psid)}`);
            return null;
        }

        console.log(`[Backfill] Summary generated (${summary.length} chars): "${summary.substring(0, 80)}..."`);

        // 5. Store in Supabase
        await storeSummary(pageId, psid, summary, priorMessages.length);

        console.log(`[Backfill] Completed successfully for ${maskPsid(psid)}`);
        return summary;
    } catch (error) {
        console.error('[Backfill] Error:', error instanceof Error ? error.message : error);
        return null;
    }
}

/**
 * Fetch a stored conversation summary for a customer.
 * Called from message-processing to inject prior conversation context
 * into the AI's system prompt.
 *
 * @param pageId - The Facebook page ID
 * @param psid - The customer's Page-Scoped ID
 * @returns The summary text, or null if none exists
 */
export async function getConversationSummary(pageId: string, psid: string): Promise<string | null> {
    try {
        const supabase = getSupabaseClient();

        const { data, error } = await supabase
            .from('conversation_summaries')
            .select('summary')
            .eq('page_id', pageId)
            .eq('psid', psid)
            .single();

        if (error || !data) {
            return null;
        }

        return data.summary;
    } catch {
        return null;
    }
}
