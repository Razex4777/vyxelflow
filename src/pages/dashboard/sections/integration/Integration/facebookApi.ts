import type { FBPage } from './types';

const GRAPH_API_VERSION = 'v25.0';

/**
 * Fetch page details using fetch() instead of FB.api
 * FB.api cannot be called from HTTP pages (localhost), so we use direct Graph API calls
 */
export const fetchPageDetails = async (
  pageId: string,
  pageToken: string,
  pageName: string,
  timeoutMs: number = 10000
): Promise<FBPage> => {
  const fields = [
    'id',
    'name',
    'about',
    'category',
    'category_list',
    'fan_count',
    'followers_count',
    'talking_about_count',
    'were_here_count',
    'rating_count',
    'overall_star_rating',
    'picture.type(large)',
    'cover',
    'website',
    'phone',
    'emails',
    'location',
    'hours',
    'is_verified',
    'link',
    'username',
  ].join(',');

  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(pageId)}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(pageToken)}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.warn(`[FB API] Failed to fetch details for ${pageName}:`, errorData);
      return { id: pageId, name: pageName, access_token: pageToken };
    }

    const data = await response.json();

    return {
      id: data.id,
      name: data.name || pageName,
      access_token: pageToken,
      about: data.about,
      category: data.category,
      category_list: data.category_list,
      fan_count: data.fan_count,
      followers_count: data.followers_count,
      talking_about_count: data.talking_about_count,
      were_here_count: data.were_here_count,
      rating_count: data.rating_count,
      overall_star_rating: data.overall_star_rating,
      picture: data.picture,
      cover: data.cover,
      website: data.website,
      phone: data.phone,
      emails: data.emails,
      location: data.location,
      hours: data.hours,
      is_verified: data.is_verified,
      link: data.link,
      username: data.username,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.warn(`[FB API] Timeout fetching details for ${pageName}`);
    } else {
      console.warn(`[FB API] Error fetching details for ${pageName}:`, error);
    }
    return { id: pageId, name: pageName, access_token: pageToken };
  }
};


export const subscribePageToWebhook = async (
  pageId: string,
  pageAccessToken: string,
  apiVersion: string = 'v25.0'
): Promise<boolean> => {
  try {
    const encodedPageId = encodeURIComponent(pageId);
    const encodedVersion = encodeURIComponent(apiVersion);
    const url = `https://graph.facebook.com/${encodedVersion}/${encodedPageId}/subscribed_apps`;

    // All essential Messenger webhook fields for full functionality
    const allWebhookFields = [
      'messages',              // Core: receive user messages
      'messaging_postbacks',   // Core: button/quick reply clicks
      'message_reactions',     // Engagement: user reactions to bot messages
      'message_reads',         // Anticipatory Soul: detect "seen" status
      'message_deliveries',    // Tracking: message delivery confirmations
      'messaging_optins',      // Opt-in: user opt-in events
      'messaging_optouts',     // Opt-out: user opt-out events
      'messaging_referrals',   // Referrals: m.me links, ads, etc.
      'messaging_handovers',   // Handover Protocol: pass thread control
      'message_echoes',        // Echo: bot's own messages (for logging)
      'messaging_feedback',    // Feedback: user feedback on bot responses
      'standby',               // Standby: receive events when not primary
      'feed',                  // Comment Bridge: post comments → captured & bridged to Messenger
    ].join(',');

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${pageAccessToken}`
      },
      body: JSON.stringify({
        subscribed_fields: allWebhookFields
      }),
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      const safeError = {
        status: response.status,
        errorCode: data?.error?.code,
        errorType: data?.error?.type,
        errorMessage: data?.error?.message,
      };
      console.error('[Webhook] Subscription failed:', safeError);
      return false;
    }

    console.log(`[Webhook] ✅ Page ${pageId} subscribed to ALL fields: ${allWebhookFields}`);
    return true;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[Webhook] Subscription error:', errorMessage);
    return false;
  }
};

/**
 * Check current webhook subscription status for a page
 * Returns the list of subscribed fields or null on error
 */
export const getPageSubscriptionStatus = async (
  pageId: string,
  pageAccessToken: string,
  apiVersion: string = 'v25.0'
): Promise<string[] | null> => {
  try {
    const encodedPageId = encodeURIComponent(pageId);
    const encodedVersion = encodeURIComponent(apiVersion);
    const url = `https://graph.facebook.com/${encodedVersion}/${encodedPageId}/subscribed_apps`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${pageAccessToken}`
      }
    });
    const data = await response.json();

    if (!response.ok || data.error) {
      console.error('[Webhook] Failed to get subscription status:', data?.error?.message);
      return null;
    }

    // Find our app in the subscribed apps
    const apps = data.data || [];
    if (apps.length === 0) {
      console.log('[Webhook] No apps subscribed to this page');
      return [];
    }

    // Return subscribed_fields from first app (usually our app)
    const subscribedFields = apps[0]?.subscribed_fields || [];
    console.log(`[Webhook] Page ${pageId} subscribed fields:`, subscribedFields);
    return subscribedFields;
  } catch (error) {
    console.error('[Webhook] Error checking subscription:', error);
    return null;
  }
};
