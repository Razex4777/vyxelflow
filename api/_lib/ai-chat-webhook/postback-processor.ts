/**
 * Postback Processing (Quick Reply / Menu Clicks)
 */

import type { FacebookMessagingEvent } from '../services/supabase/types/index.js';
import { processMessage } from './message-processor.js';
import { debugLog, PAYLOAD_TO_MESSAGE } from './constants.js';

/**
 * Process postback events (quick reply clicks, menu clicks)
 */
export async function processPostback(event: FacebookMessagingEvent): Promise<void> {
  const senderId = event.sender.id;
  const pageId = event.recipient.id;
  const payload = event.postback?.payload || '';
  const title = event.postback?.title || '';

  debugLog(`[Webhook] 📱 Postback received: ${payload} (${title})`);

  // Convert payload to natural message for AI
  const naturalMessage = PAYLOAD_TO_MESSAGE[payload] || title || payload;

  // Create a synthetic message event and process it
  const syntheticEvent: FacebookMessagingEvent = {
    sender: { id: senderId },
    recipient: { id: pageId },
    timestamp: Date.now(),
    object: event.object,
    message: {
      mid: `postback_${Date.now()}`,
      text: naturalMessage
    }
  };

  // Process as regular message (AI will respond contextually)
  await processMessage(syntheticEvent);
}
