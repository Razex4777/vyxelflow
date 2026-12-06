/**
 * Referral Handler — Ad & Link Acquisition Context
 * ─────────────────────────────────────────────────────────────────────────
 * Processes `messaging_referrals` webhook events. When a user messages the
 * page from a Click-to-Messenger ad, m.me link, or Messenger Code, Meta sends
 * a referral event BEFORE the first message event.
 *
 * The referral data (ad_id, ref param, source) is persisted to the
 * `user_referrals` table keyed by (page_id, psid). When the message event
 * arrives moments later, `getReferralContext()` is called to fetch the
 * stored referral and inject it into the AI's system prompt.
 *
 * Pipeline:
 *   1. processReferralEvent() — called from handler.ts when referral event arrives
 *   2. Upsert into user_referrals table (PK = page_id + psid, so re-visits update)
 *   3. getReferralContext() — called from message-processing to fetch stored referral
 */

import { getSupabaseClient } from '../../../../services/supabase/client.js';
import { maskPsid } from '../../../../utils/privacy.js';
import type { FacebookMessagingEvent } from '../../../../services/supabase/types/index.js';

export interface ReferralContext {
    source: string;        // 'ADS', 'MESSENGER_CODE', 'SHORTLINK', etc.
    refType: string;       // 'OPEN_THREAD' typically
    refParam: string | null;  // custom ref string (e.g. 'summer_sale_2026')
    adId: number | null;
    campaignId: number | null;
    createdAt: string;
}

/**
 * Process a referral webhook event.
 * Stores the referral data in user_referrals table for later lookup.
 *
 * @param event - The Facebook messaging event containing a `referral` field
 */
export async function processReferralEvent(event: FacebookMessagingEvent): Promise<void> {
    try {
        const pageId = event.recipient?.id;
        const psid = event.sender?.id;
        const referral = event.referral;

        if (!pageId || !psid || !referral) {
            console.warn('[ReferralHandler] Missing pageId, psid, or referral data, skipping');
            return;
        }

        console.log(`[ReferralHandler] 📣 Referral received — page ${pageId}, user ${maskPsid(psid)}, source: ${referral.source}, ref: ${referral.ref || 'none'}`);

        const supabase = getSupabaseClient();

        // Upsert: if the user already has a referral record, update it (they may have
        // clicked a different ad or link on a subsequent visit).
        const { error } = await supabase
            .from('user_referrals')
            .upsert({
                page_id: pageId,
                psid: psid,
                source: referral.source,
                ref_type: referral.type,
                ref_param: referral.ref || null,
                ad_id: referral.ad_id || null,
                adgroup_id: referral.adgroup_id || null,
                campaign_id: referral.campaign_id || null,
                created_at: new Date().toISOString(),
            }, {
                onConflict: 'page_id,psid',
            });

        if (error) {
            console.error('[ReferralHandler] Failed to store referral:', error.message);
            return;
        }

        console.log(`[ReferralHandler] ✅ Referral stored for ${maskPsid(psid)} (source: ${referral.source})`);
    } catch (error) {
        console.error('[ReferralHandler] Error processing referral event:', error instanceof Error ? error.message : 'Unknown error');
    }
}

/**
 * Fetch stored referral context for a user.
 * Called from message-processing when building the AI's system prompt.
 *
 * @param pageId - The Facebook page ID
 * @param psid - The customer's Page-Scoped ID
 * @returns ReferralContext if found, null otherwise
 */
export async function getReferralContext(pageId: string, psid: string): Promise<ReferralContext | null> {
    try {
        const supabase = getSupabaseClient();

        const { data, error } = await supabase
            .from('user_referrals')
            .select('source, ref_type, ref_param, ad_id, campaign_id, created_at')
            .eq('page_id', pageId)
            .eq('psid', psid)
            .single();

        if (error || !data) {
            return null;
        }

        return {
            source: data.source,
            refType: data.ref_type,
            refParam: data.ref_param,
            adId: data.ad_id,
            campaignId: data.campaign_id,
            createdAt: data.created_at,
        };
    } catch (error) {
        console.error('[ReferralHandler] Error fetching referral context:', error instanceof Error ? error.message : 'Unknown error');
        return null;
    }
}
