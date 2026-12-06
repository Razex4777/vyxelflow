/**
 * Facebook Graph API — Reactions
 * ─────────────────────────────────────────────────────────────────────────
 * Send / remove reactions on Messenger messages via the Page Messages
 * endpoint (sender_action REACT/UNREACT with reply_to.mid + payload).
 */

import { CHAT_CONFIG } from '../../gemini/config.js';
import { baseUrlFor } from './constants.js';

/**
 * Send a reaction emoji on a specific message.
 *
 * @param pageId - Page ID (the actor)
 * @param senderId - The user's PSID (Page-Scoped ID)
 * @param messageId - The message ID to react to
 * @param reactionEmoji - The reaction emoji to apply
 * @param token - Page access token
 * @returns true if successful, false otherwise
 */
export async function sendReaction(
    pageId: string,
    senderId: string,
    messageId: string,
    reactionEmoji: string,
    token: string,
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<boolean> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CHAT_CONFIG.fbSendTimeoutMs);

    try {
        const trimmedPageId = pageId?.trim();
        const trimmedSenderId = senderId?.trim();
        const trimmedMessageId = messageId?.trim();
        const trimmedEmoji = reactionEmoji?.trim();

        if (!trimmedPageId) {
            console.error('[FB] sendReaction failed: pageId is empty or invalid');
            clearTimeout(timeoutId);
            return false;
        }
        if (!trimmedSenderId) {
            console.error('[FB] sendReaction failed: senderId is empty or invalid');
            clearTimeout(timeoutId);
            return false;
        }
        if (!trimmedMessageId) {
            console.error('[FB] sendReaction failed: messageId is empty or invalid');
            clearTimeout(timeoutId);
            return false;
        }
        if (!trimmedEmoji) {
            console.error('[FB] sendReaction failed: reactionEmoji is empty or invalid');
            clearTimeout(timeoutId);
            return false;
        }

        console.log(`[FB] Attempting reaction: ${trimmedEmoji} on message ${trimmedMessageId}`);

        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/${trimmedPageId}/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            // Shape per Meta's Sender Actions spec (updated Jan 2026): the
            // target mid and the emoji BOTH live inside `payload`. An earlier
            // version sent `reply_to: {mid}` + a bare string payload, which the
            // Send API rejects. Re-POSTing with a new emoji edits the reaction.
            body: JSON.stringify({
                recipient: { id: trimmedSenderId },
                sender_action: 'react',
                payload: {
                    message_id: trimmedMessageId,
                    reaction: trimmedEmoji,
                },
            }),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            let errorMsg = 'Unknown error';
            let errorCode: number | undefined;
            let errorSubcode: number | undefined;
            let errorType: string | undefined;
            try {
                const errData = await res.json();
                errorMsg = (errData?.error?.message || 'Request failed').substring(0, 200);
                errorCode = errData?.error?.code;
                errorSubcode = errData?.error?.error_subcode;
                errorType = errData?.error?.type;
            } catch {
                errorMsg = 'Failed to parse error response';
            }
            const extra = [
                errorCode != null ? `code: ${errorCode}` : null,
                errorSubcode != null ? `subcode: ${errorSubcode}` : null,
                errorType ? `type: ${errorType}` : null,
            ]
                .filter(Boolean)
                .join(', ');
            console.error(`[FB] Reaction error - status: ${res.status}, message: ${errorMsg}${extra ? ` (${extra})` : ''}`);
            return false;
        }

        console.log(`[FB] ✅ Reaction sent: ${trimmedEmoji} on message ${trimmedMessageId}`);
        return true;
    } catch (e) {
        clearTimeout(timeoutId);

        if (e instanceof Error && e.name === 'AbortError') {
            console.error(`[FB] sendReaction timeout after ${CHAT_CONFIG.fbSendTimeoutMs}ms`);
            return false;
        }

        const errorMsg = e instanceof Error ? e.message : 'Unknown error';
        console.error('[FB] Reaction network error:', errorMsg);
        return false;
    }
}

/**
 * Remove a reaction from a message (UNREACT).
 *
 * @param pageId - Page ID (the actor)
 * @param senderId - The user's PSID
 * @param messageId - The message ID to unreact from
 * @param token - Page access token
 * @returns true if successful, false otherwise
 */
export async function removeReaction(
    pageId: string,
    senderId: string,
    messageId: string,
    token: string,
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<boolean> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CHAT_CONFIG.fbSendTimeoutMs);

    try {
        const trimmedPageId = pageId?.trim();
        const trimmedSenderId = senderId?.trim();
        const trimmedMessageId = messageId?.trim();

        if (!trimmedPageId) {
            console.error('[FB] removeReaction failed: pageId is empty or invalid');
            clearTimeout(timeoutId);
            return false;
        }
        if (!trimmedSenderId) {
            console.error('[FB] removeReaction failed: senderId is empty or invalid');
            clearTimeout(timeoutId);
            return false;
        }
        if (!trimmedMessageId) {
            console.error('[FB] removeReaction failed: messageId is empty or invalid');
            clearTimeout(timeoutId);
            return false;
        }

        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/${trimmedPageId}/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            // Per spec: same shape as react, but `sender_action: 'unreact'` and
            // the payload carries ONLY message_id (no `reaction` field).
            body: JSON.stringify({
                recipient: { id: trimmedSenderId },
                sender_action: 'unreact',
                payload: { message_id: trimmedMessageId },
            }),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            console.error(`[FB] Remove reaction error - status: ${res.status}`);
            return false;
        }

        console.log(`[FB] Reaction removed from message ${trimmedMessageId}`);
        return true;
    } catch (e) {
        clearTimeout(timeoutId);
        console.error('[FB] Remove reaction error:', e instanceof Error ? e.message : e);
        return false;
    }
}
