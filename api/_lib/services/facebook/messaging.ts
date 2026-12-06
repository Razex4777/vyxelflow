/**
 * Facebook Graph API — Messaging
 * ─────────────────────────────────────────────────────────────────────────
 * Send a text message (with optional quick replies / quote-reply / multi-
 * bubble splitting), set the typing indicator, and mark a thread as seen.
 *
 * Razex Xelite — keep behavior IDENTICAL to the pre-split monolith.
 */

import { CHAT_CONFIG } from '../../gemini/config.js';
import { baseUrlFor } from './constants.js';
import type { SendOptions, SendResult } from './types.js';

/** Hard cap from Meta — never push more text than this in a single bubble. */
const FB_MAX_TEXT_LENGTH = 2000;
/** Failsafe bubble cap — the prompt targets 1-2 bubbles per reply; anything
 *  beyond this merges into the last bubble so a chatty model can't spam the
 *  customer with a burst of messages. */
const MAX_BUBBLES = 3;

/**
 * Split text into chunks that respect Facebook's 2000-char limit.
 * Splits at paragraph breaks first, then sentence boundaries, then word
 * boundaries. Never splits mid-word.
 */
function splitTextIntoChunks(text: string, maxLength: number): string[] {
    if (text.length <= maxLength) return [text];

    const chunks: string[] = [];
    let remaining = text;

    while (remaining.length > 0) {
        if (remaining.length <= maxLength) {
            chunks.push(remaining);
            break;
        }

        // Find the best split point within maxLength
        let splitAt = maxLength;

        // Priority 1: Split at double newline (paragraph break)
        const paragraphBreak = remaining.lastIndexOf('\n\n', maxLength);
        if (paragraphBreak > maxLength * 0.3) {
            splitAt = paragraphBreak;
        } else {
            // Priority 2: Split at single newline
            const lineBreak = remaining.lastIndexOf('\n', maxLength);
            if (lineBreak > maxLength * 0.3) {
                splitAt = lineBreak;
            } else {
                // Priority 3: Split at sentence boundary (. ! ?)
                const sentenceEnd = Math.max(
                    remaining.lastIndexOf('. ', maxLength),
                    remaining.lastIndexOf('! ', maxLength),
                    remaining.lastIndexOf('? ', maxLength),
                );
                if (sentenceEnd > maxLength * 0.3) {
                    splitAt = sentenceEnd + 1; // Include the punctuation
                } else {
                    // Priority 4: Split at last space (word boundary)
                    const lastSpace = remaining.lastIndexOf(' ', maxLength);
                    if (lastSpace > maxLength * 0.3) {
                        splitAt = lastSpace;
                    }
                    // Fallback: hard cut at maxLength (rare — only for 600+ char words)
                }
            }
        }

        chunks.push(remaining.substring(0, splitAt).trim());
        remaining = remaining.substring(splitAt).trim();
    }

    return chunks.filter((c) => c.length > 0);
}

/**
 * Send a text message with optional quick replies.
 *
 * @param recipientId - User's PSID
 * @param text - Message text (max 2000 chars per bubble; auto-chunked above)
 * @param token - Page access token
 * @param options - Optional: quickReplies, replyToMessageId, platform
 */
export async function sendMessage(
    recipientId: string,
    text: string,
    token: string,
    options?: SendOptions,
): Promise<SendResult> {
    // Input validation
    const trimmedRecipientId = recipientId?.trim();
    const trimmedText = text?.trim();

    if (!trimmedRecipientId) {
        console.error('[FB] sendMessage failed: recipientId is empty or invalid');
        return { success: false };
    }
    if (!trimmedText) {
        console.error('[FB] sendMessage failed: text is empty or invalid');
        return { success: false };
    }

    // Safety: Strip any [VOICE] markers that might have leaked from AI response
    const deliveryText = trimmedText
        .replace(/\[🔊 VOICE\]/g, '')
        .replace(/\[VOICE\]/g, '')
        .trim();

    if (!deliveryText) {
        console.warn('[FB] sendMessage aborted: body empty after stripping markers');
        return { success: false };
    }

    // ── Human-like multi-bubble delivery ──
    // Split at paragraph breaks (double newline) so each thought = its own bubble.
    // Only splits further at 2000 chars if a single paragraph exceeds FB's limit.
    let paragraphs = deliveryText
        .split(/\n\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);

    // Merge overflow: if too many paragraphs, concatenate tail into last allowed
    // bubble. Join with a SINGLE newline — the per-bubble send below re-enters
    // sendMessage, and a tail still containing "\n\n" would re-split there and
    // defeat this cap entirely (the old '\n\n' join made the cap a no-op).
    if (paragraphs.length > MAX_BUBBLES) {
        console.log(`[FB] ⚠️ ${paragraphs.length} paragraphs exceed cap of ${MAX_BUBBLES}, merging tail`);
        const head = paragraphs.slice(0, MAX_BUBBLES - 1);
        const tail = paragraphs.slice(MAX_BUBBLES - 1).join('\n');
        paragraphs = [...head, tail];
    }

    if (paragraphs.length > 1) {
        console.log(`[FB] 💬 Splitting into ${paragraphs.length} chat bubbles`);
        let lastResult: SendResult = { success: false };

        for (let i = 0; i < paragraphs.length; i++) {
            const isFirstParagraph = i === 0;
            const isLastParagraph = i === paragraphs.length - 1;

            // Show typing indicator between bubbles (human-like delay)
            if (i > 0) {
                await setTypingIndicator(trimmedRecipientId, token, true, { platform: options?.platform });
                await new Promise((r) => setTimeout(r, 600 + Math.random() * 400)); // 600-1000ms natural delay
            }

            // Build per-bubble options:
            // - First bubble: attach replyToMessageId (quote-reply context)
            // - Last bubble: attach quickReplies
            // - Both on single bubble: merge all
            let perBubbleOptions: SendOptions | undefined;
            if (isFirstParagraph && isLastParagraph) {
                perBubbleOptions = options;
            } else if (isFirstParagraph && options?.replyToMessageId) {
                perBubbleOptions = { replyToMessageId: options.replyToMessageId, platform: options?.platform };
            } else if (isLastParagraph && options) {
                // Last bubble gets quickReplies (but NOT replyToMessageId — that's for first only)
                const { replyToMessageId: _unused, ...rest } = options;
                perBubbleOptions = Object.keys(rest).length > 0 ? rest : undefined;
            } else {
                perBubbleOptions = options?.platform ? { platform: options.platform } : undefined;
            }

            lastResult = await sendMessage(recipientId, paragraphs[i], token, perBubbleOptions);
            if (!lastResult.success) {
                console.error(`[FB] Bubble ${i + 1}/${paragraphs.length} failed to send`);
                // Clear typing indicator on failure so "typing…" doesn't stay stuck
                await setTypingIndicator(trimmedRecipientId, token, false, { platform: options?.platform });
                return lastResult;
            }
        }

        return lastResult;
    }

    // Single paragraph that exceeds FB limit → chunk it
    if (deliveryText.length > FB_MAX_TEXT_LENGTH) {
        console.log(`[FB] Response too long (${deliveryText.length} chars), splitting into chunks`);
        const chunks = splitTextIntoChunks(deliveryText, FB_MAX_TEXT_LENGTH);
        let lastResult: SendResult = { success: false };

        for (let i = 0; i < chunks.length; i++) {
            const isLastChunk = i === chunks.length - 1;
            // Only attach quick replies to the final chunk
            lastResult = await sendMessage(recipientId, chunks[i], token, isLastChunk ? options : undefined);
            if (!lastResult.success) {
                console.error(`[FB] Chunk ${i + 1}/${chunks.length} failed to send`);
                return lastResult;
            }
        }

        return lastResult;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CHAT_CONFIG.fbSendTimeoutMs);

    try {
        // Build message payload
        const message: Record<string, unknown> = { text: deliveryText };

        // Add quick replies if provided (max 13)
        if (options?.quickReplies && options.quickReplies.length > 0) {
            message.quick_replies = options.quickReplies.slice(0, 13);
            console.log(`[FB] Sending with ${options.quickReplies.length} quick replies`);
        }

        // Build request body
        const body: Record<string, unknown> = {
            recipient: { id: trimmedRecipientId },
            message,
            messaging_type: 'RESPONSE',
        };

        // Add reply_to for quote-reply feature
        if (options?.replyToMessageId) {
            body.reply_to = { mid: options.replyToMessageId };
        }

        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/me/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(body),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            // Log the FULL Meta error envelope — code + error_subcode pinpoint
            // the exact cause (e.g. #10/2018278 = outside 24h window vs #10
            // with no subcode = app lacks pages_messaging advanced access);
            // fbtrace_id is what Meta support asks for.
            let errorMsg = 'Unknown error';
            let errorCode: number | undefined;
            let errorSubcode: number | undefined;
            let fbtraceId: string | undefined;
            try {
                const errData = await res.json();
                const metaMessage = errData?.error?.message;
                errorMsg = typeof metaMessage === 'string' ? metaMessage.substring(0, 200) : 'Request failed';
                errorCode = errData?.error?.code;
                errorSubcode = errData?.error?.error_subcode;
                fbtraceId = errData?.error?.fbtrace_id;
            } catch {
                errorMsg = 'Failed to parse error response';
            }
            console.error(`[FB] Send error - status: ${res.status}, code: ${errorCode ?? '?'}, subcode: ${errorSubcode ?? '-'}, fbtrace: ${fbtraceId ?? '-'}, message: ${errorMsg}`);
            return { success: false, error: errorMsg };
        }

        // Extract message_id from response
        try {
            const data = await res.json();
            const messageId = data?.message_id;
            return { success: true, messageId };
        } catch {
            return { success: true };
        }
    } catch (e) {
        clearTimeout(timeoutId);

        if (e instanceof Error && e.name === 'AbortError') {
            console.error(`[FB] sendMessage timeout after ${CHAT_CONFIG.fbSendTimeoutMs}ms`);
            return { success: false };
        }

        const errorMsg = e instanceof Error ? e.message : 'Unknown error';
        console.error('[FB] Network error:', errorMsg);
        return { success: false };
    }
}

/** Toggle the "typing…" indicator in the user's thread. */
export async function setTypingIndicator(
    senderId: string,
    token: string,
    isTyping: boolean,
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<void> {
    const baseUrl = baseUrlFor(options?.platform);
    await fetch(`${baseUrl}/me/messages`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
            recipient: { id: senderId },
            sender_action: isTyping ? 'typing_on' : 'typing_off',
        }),
    }).catch(() => {});
}

/** Mark the user's most recent message as seen. */
export async function markAsSeen(
    senderId: string,
    token: string,
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<void> {
    const baseUrl = baseUrlFor(options?.platform);
    await fetch(`${baseUrl}/me/messages`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
            recipient: { id: senderId },
            sender_action: 'mark_seen',
        }),
    }).catch(() => {});
}
