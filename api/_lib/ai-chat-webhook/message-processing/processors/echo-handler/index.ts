/**
 * Echo Handler — Human Takeover Detection
 * ─────────────────────────────────────────────────────────────────────────
 * Processes `message_echoes` webhook events to detect when a human agent
 * replies to a customer from Facebook Inbox / Business Suite / Messenger app.
 *
 * When a human reply is detected:
 *   1. Save the message to chat_logs (so AI and dashboard see what was said)
 *   2. Activate or refresh handover (mute AI for this customer)
 *
 * The AI's own messages (sent via Send API) are filtered out by comparing
 * the echo's `app_id` against our Facebook App ID. Messages from Inbox
 * have a different app_id (Meta Business Suite) or no app_id at all.
 *
 * Pipeline:
 *   1. Filter: skip echoes where app_id matches OUR app (AI-sent)
 *   2. Extract customer PSID (recipient.id in echo events)
 *   3. Save the human message to chat_logs
 *   4. Check current handover status
 *   5. Activate or refresh handover accordingly
 */

import type { FacebookMessagingEvent } from '../../../../services/supabase/types/index.js';
import { HandoverService } from '../../../../messenger/handover-service.js';
import { maskPsid } from '../../../../utils/privacy.js';
import { getSupabaseClient } from '../../../../services/supabase/client.js';

/**
 * Get our Facebook App ID from environment variables.
 * Used to distinguish AI-sent messages (our app) from Inbox-sent messages (human).
 */
function getOurAppId(): string | null {
    return process.env.VITE_FACEBOOK_APP_ID
        || process.env.FACEBOOK_APP_ID
        || null;
}

/**
 * Save a human reply to chat_logs so the AI and dashboard can see it.
 * Stored with role: 'assistant' and a metadata flag indicating it was from Inbox.
 */
async function saveHumanReplyToChatLogs(
    pageId: string,
    customerPsid: string,
    messageText: string,
    messageId?: string,
): Promise<void> {
    try {
        await getSupabaseClient()
            .from('chat_logs')
            .insert({
                page_id: pageId,
                user_sender_id: customerPsid,
                message: messageText,
                role: 'assistant',
                message_id: messageId || null,
                metadata: { source: 'human_inbox' },
            });
    } catch (err) {
        // Non-critical: if save fails, handover still activates
        console.warn('[EchoHandler] Failed to save human reply to chat_logs:', err instanceof Error ? err.message : err);
    }
}

/**
 * Process an echo event (message sent FROM the page).
 *
 * In echo events, the structure is inverted from normal messages:
 *   - sender.id   = page ID (who sent the message)
 *   - recipient.id = customer PSID (who received the message)
 *
 * @param event - The Facebook messaging event with is_echo = true
 */
export async function processEchoEvent(event: FacebookMessagingEvent): Promise<void> {
    try {
        const pageId = event.sender?.id;
        const customerPsid = event.recipient?.id;

        if (!pageId || !customerPsid) {
            console.warn('[EchoHandler] Missing pageId or customerPsid in echo event, skipping');
            return;
        }

        // ── 1. Filter: Skip AI-sent messages ──
        // Compare the echo's app_id against our own Facebook App ID.
        // If they match, the message was sent by our AI via the Send API.
        // If they don't match (or no app_id), it was sent by a human from Inbox.
        const ourAppId = getOurAppId();
        const echoAppId = event.message?.app_id;

        if (ourAppId && echoAppId && String(echoAppId) === String(ourAppId)) {
            // This is our AI's own message — not a human reply. Skip it.
            return;
        }

        // If we don't have our App ID configured, fall back to the old heuristic:
        // messages with app_id but no text are likely system/AI messages.
        // Messages with text and no app_id, or a different app_id, are human.
        if (!ourAppId && echoAppId) {
            // We can't tell if this is our AI or Inbox — log a warning and skip
            // to be safe (better to miss a human takeover than to mute the AI on its own messages).
            console.warn(`[EchoHandler] No VITE_FACEBOOK_APP_ID configured, skipping echo with app_id ${echoAppId} (could be AI or Inbox). Set VITE_FACEBOOK_APP_ID to enable human takeover detection.`);
            return;
        }

        // ── 2. Human reply detected ──
        const messageText = event.message?.text || '';
        const attachments = event.message?.attachments || [];

        // Build a display message that includes attachment indicators
        // so the AI and dashboard know what was sent even if there's no text.
        let displayMessage = messageText;
        if (attachments.length > 0 && !messageText) {
            const attachmentTypes = attachments.map(a => {
                if (a.type === 'image') return '🖼️ [صورة]';
                if (a.type === 'audio') return '🎵 [مقطع صوتي]';
                if (a.type === 'video') return '🎥 [فيديو]';
                if (a.type === 'file') return '📎 [ملف]';
                return `📎 [${a.type}]`;
            });
            displayMessage = attachmentTypes.join(' ');
        } else if (attachments.length > 0) {
            // Text + attachments — note the attachments after the text
            const attachmentNote = attachments.map(a => `[${a.type}]`).join(', ');
            displayMessage = `${messageText} (${attachmentNote})`;
        }

        console.log(`[EchoHandler] Human reply detected — page ${pageId} → customer ${maskPsid(customerPsid)}`);
        if (messageText) {
            const preview = messageText.substring(0, 60);
            console.log(`[EchoHandler]    Message preview: "${preview}${messageText.length > 60 ? '...' : ''}"`);
        } else if (attachments.length > 0) {
            console.log(`[EchoHandler]    Attachments: ${attachments.map(a => a.type).join(', ')}`);
        }

        // ── 3. Save the human reply to chat_logs ──
        // This ensures the AI knows what was said during handover and the dashboard
        // inbox shows the complete conversation.
        if (displayMessage) {
            await saveHumanReplyToChatLogs(pageId, customerPsid, displayMessage, event.message?.mid);
        }

        // ── 4. Check if handover is already active ──
        const handoverStatus = await HandoverService.getStatus(pageId, customerPsid);

        if (handoverStatus.isActive) {
            // ── 5a. Handover already active → just refresh the timer ──
            console.log(`[EchoHandler] Handover already active — refreshing timer for ${maskPsid(customerPsid)}`);
            await HandoverService.refreshHandover(pageId, customerPsid);
        } else {
            // ── 5b. No active handover → activate it ──
            console.log(`[EchoHandler] Activating handover for ${maskPsid(customerPsid)} — human agent took over`);
            await HandoverService.requestHandover(pageId, customerPsid, 'Human agent replied manually from Inbox');
        }
    } catch (error) {
        console.error('[EchoHandler] Error processing echo event:', error instanceof Error ? error.message : 'Unknown error');
    }
}
