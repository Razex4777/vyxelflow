/**
 * Main Webhook Handler (Vercel Serverless Function Entry)
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { FacebookMessagingEvent, FacebookWebhookPayload } from '../services/supabase/types/index.js';
import { processMessage } from './message-processor.js';
import { processPostback } from './postback-processor.js';
import { processReaction } from '../messenger/reaction-handler.js';
import { debugLog } from './constants.js';
import { maskPsid } from '../utils/privacy.js';
import { log } from '../utils/logger.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const _startTime = Date.now();


  // GET: Webhook Verification
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === process.env.META_VERIFY_TOKEN) {
      console.log('[Webhook] ✅ Verified');
      // Ensure challenge is a string
      const challengeStr = Array.isArray(challenge) ? challenge[0] : String(challenge || '');
      res.status(200).send(challengeStr);
      return;
    }

    res.status(403).json({ error: 'Verification failed' });
    return;
  }

  // POST: Webhook Events
  if (req.method === 'POST') {
    const body = req.body as FacebookWebhookPayload;



    // DEBUG: Log sanitized payload only when DEBUG_WEBHOOK is enabled
    if (process.env.DEBUG_WEBHOOK === 'true') {
      // Sanitize payload by masking PSIDs before logging
      const sanitizedBody = JSON.parse(JSON.stringify(body));
      for (const entry of sanitizedBody.entry || []) {
        for (const event of entry.messaging || []) {
          if (event.sender?.id) event.sender.id = maskPsid(event.sender.id);
          if (event.recipient?.id) event.recipient.id = maskPsid(event.recipient.id);
          // Mask message content if present (PII risk)
          if (event.message?.text) event.message.text = '[REDACTED]';
        }
      }
      console.log(`[Webhook] 📝 SANITIZED PAYLOAD:`, JSON.stringify(sanitizedBody, null, 2));
    }

    if (body.object !== 'page' && body.object !== 'instagram') {
      debugLog(`[Webhook] ❌ Non-page/instagram object: ${body.object}, ignoring`);
      res.status(200).send('EVENT_RECEIVED');
      return;
    }



    // Collect events by type
    const messageEvents: FacebookMessagingEvent[] = [];
    const echoEvents: FacebookMessagingEvent[] = [];
    const referralEvents: FacebookMessagingEvent[] = [];
    const reactionEvents: FacebookMessagingEvent[] = [];
    const postbackEvents: FacebookMessagingEvent[] = [];
    const readEvents: FacebookMessagingEvent[] = [];
    const feedEvents: any[] = [];

    for (const entry of body.entry || []) {
      // Handle feed changes (Comments)
      if (entry.changes) {
        for (const change of entry.changes) {
          if (change.field === 'feed') {
            feedEvents.push({ page_id: entry.id, change, platform: body.object === 'instagram' ? 'instagram' : 'facebook' });
          }
        }
      }

      for (const event of entry.messaging || []) {
        // Echo events: messages sent FROM the page (by AI via Send API OR by human from Inbox)
        // Route to the echo handler which detects human takeover and filters out AI echoes.
        if (event.message?.is_echo) {
          echoEvents.push(event);
          continue;
        }

        // ATTACH PLATFORM IDENTIFIER: Mark event with the source object (e.g. 'instagram' or 'page')
        event.object = body.object as 'page' | 'instagram';

        if (event.message?.text || (event.message?.attachments && event.message.attachments.length > 0)) {
          messageEvents.push(event);
        }
        if (event.reaction) {
          reactionEvents.push(event);
        }
        if (event.postback) {
          postbackEvents.push(event);
        }
        if (event.read) {
          readEvents.push(event);
        }
        if (event.referral) {
          referralEvents.push(event);
        }
      }
    }

    // Classification results → structured logger only
    const eventCounts = {
      messages: messageEvents.length,
      echoes: echoEvents.length,
      referrals: referralEvents.length,
      reactions: reactionEvents.length,
      postbacks: postbackEvents.length,
      reads: readEvents.length,
      feeds: feedEvents.length,
    };
    log.info('Webhook', 'Events classified', eventCounts);

    // Process feed events: Comment Moderation runs FIRST, then Comment Bridge.
    // Moderation can hide/delete the comment; if it does, we skip the bridge
    // because there's nothing public left to convert into a DM.
    if (feedEvents.length > 0) {
      console.info(`🛡️ Processing ${feedEvents.length} feed event(s)...`);
      const [
        { processCommentModeration },
        { processCommentBridge },
      ] = await Promise.all([
        import('./message-processing/processors/comment-moderation/index.js'),
        import('./message-processing/processors/comment-bridge/index.js'),
      ]);

      for (const item of feedEvents) {
        try {
          const modOutcome = await processCommentModeration(item.page_id, item.change, item.platform);
          if (modOutcome.wasHandled) {
            console.info(`🛡️ Comment moderated (${modOutcome.action}/${modOutcome.reason}) — skipping bridge`);
            continue;
          }
        } catch (err) {
          console.error('❌ Comment Moderation failed', {
            error: err instanceof Error ? err.message : String(err),
            page_id: item.page_id,
          });
          // Fall through — moderation failure must not block the bridge
        }

        await processCommentBridge(item.page_id, item.change, item.platform).catch(err => {
          console.error('❌ Comment Bridge failed', {
            error: err instanceof Error ? err.message : String(err),
            page_id: item.page_id
          });
        });
      }
    }

    // Process echo events — detect human takeover from Inbox replies
    // (AI-sent echoes are filtered by app_id inside the handler)
    if (echoEvents.length > 0) {
      console.info(`👤 Processing ${echoEvents.length} echo event(s)...`);
      const { processEchoEvent } = await import('./message-processing/processors/echo-handler/index.js');
      for (const event of echoEvents) {
        await processEchoEvent(event).catch(err => {
          console.error('❌ Echo Handler failed:', err instanceof Error ? err.message : 'Unknown error');
        });
      }
    }

    // Process referral events — capture ad/link acquisition source
    // (must run BEFORE message processing so the referral is stored when the
    //  message processor looks it up via getReferralContext())
    if (referralEvents.length > 0) {
      console.info(`📣 Processing ${referralEvents.length} referral event(s)...`);
      const { processReferralEvent } = await import('./message-processing/processors/referral-handler/index.js');
      for (const event of referralEvents) {
        await processReferralEvent(event).catch(err => {
          console.error('❌ Referral Handler failed:', err instanceof Error ? err.message : 'Unknown error');
        });
      }
    }

    // ALWAYS log read events count for visibility (not just debugLog)
    if (readEvents.length > 0) {
      console.log(`[Webhook] 👁️ READ EVENTS DETECTED: ${readEvents.length}`);
    }

    // Process read events (Seen status)
    for (const event of readEvents) {
      // Log sanitized event info (mask PSIDs)
      const maskedSender = event.sender?.id ? maskPsid(event.sender.id) : 'unknown';
      const maskedRecipient = event.recipient?.id ? maskPsid(event.recipient.id) : 'unknown';
      console.log(`[Webhook] 👁️ Processing read event - sender: ${maskedSender}, recipient: ${maskedRecipient}, watermark: ${event.read?.watermark || 'none'}`);

      if (event.read?.watermark) {
        const pageId = event.recipient.id;
        const senderId = event.sender.id;
        const watermark = event.read.watermark;

        console.log(`[Webhook] 👁️ READ event parsed - Page: ${maskPsid(pageId)}, Sender: ${maskPsid(senderId)}, Watermark: ${watermark}`);

        try {
          const { updateEngagementReadStatus } = await import('../services/supabase/index.js');
          console.log(`[Webhook] 👁️ Calling updateEngagementReadStatus...`);

          await updateEngagementReadStatus(pageId, senderId, watermark);
          console.log(`[Webhook] ✅ Engagement state updated successfully for ${maskPsid(senderId)}`);
        } catch (err) {
          console.error('[Webhook] ❌ Read status update EXCEPTION:', err instanceof Error ? err.stack || err.message : err);
        }
      } else {
        console.log(`[Webhook] ⚠️ Read event missing watermark`);
      }
    }

    // Process reaction events
    for (const event of reactionEvents) {
      await processReaction(event).catch(err => {
        console.error('[Webhook] ❌ Reaction processing failed:', err instanceof Error ? err.message : 'Unknown error');
      });
    }

    // Process postback events
    for (const event of postbackEvents) {
      await processPostback(event).catch(err => {
        console.error('[Webhook] ❌ Postback processing failed:', err instanceof Error ? err.message : 'Unknown error');
      });
    }

    // Group and merge message events by sender ID
    const mergedMessageEvents: FacebookMessagingEvent[] = [];
    const senderMap = new Map<string, FacebookMessagingEvent>();

    for (const event of messageEvents) {
      const senderId = event.sender?.id;
      if (!senderId) {
        mergedMessageEvents.push(event);
        continue;
      }

      const existing = senderMap.get(senderId);
      if (existing) {
        // Merge text and attachments
        if (event.message?.text) {
          existing.message!.text = existing.message!.text
            ? `${existing.message!.text}\n${event.message.text}`
            : event.message.text;
        }
        if (event.message?.attachments) {
          existing.message!.attachments = [
            ...(existing.message!.attachments || []),
            ...event.message.attachments
          ];
        }
        // Keep the latest message MID for locking? 
        // Actually, individual MIDs should be deduplicated, but merging them is fine.
      } else {
        // Clone event so we don't mutate original if needed elsewhere
        const clonedEvent = JSON.parse(JSON.stringify(event));
        senderMap.set(senderId, clonedEvent);
        mergedMessageEvents.push(clonedEvent);
      }
    }



    // Process messages
    if (mergedMessageEvents.length > 0) {


      const results = await Promise.allSettled(
        mergedMessageEvents.map((event, index) =>
          processMessage(event).catch(err => {
            console.error(`[Webhook] Message ${index} failed:`, err instanceof Error ? err.message : err);
            throw err;
          })
        )
      );

      const succeeded = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      results.forEach((r, i) => {
        if (r.status === 'rejected') {
          console.error(`[Webhook] Message ${i} failed:`, r.reason);
        }
      });

      log.info('Webhook', 'Messages processed', {
        total: mergedMessageEvents.length,
        succeeded,
        failed,
        durationMs: Date.now() - _startTime,
      });
    }

    await log.flush();
    res.status(200).send('EVENT_RECEIVED');
    return;
  }

  await log.flush();
  res.status(405).json({ error: 'Method not allowed' });
}
