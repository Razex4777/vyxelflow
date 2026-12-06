export interface FacebookMessagingEvent {
    sender: { id: string };
    recipient: { id: string };
    timestamp: number;
    message?: {
        mid: string;
        text?: string;
        is_echo?: boolean;  // True when message is FROM the page (echo event)
        app_id?: number;    // Present when sent via Send API (AI). Absent when sent from Inbox (human).
        // `type` also carries story/post context: 'story_mention' | 'share' |
        // 'reel' | 'ig_reel' — each with a plain CDN media url in the payload.
        attachments?: Array<{ type: string; payload: { url: string; title?: string } }>;
        reply_to?: {
            mid?: string;   // Set when the user quote-replied to an earlier message
            // Set when the user replied to one of OUR STORIES. Meta sends the story's
            // own CDN url + id here — this is the only pointer to what the customer
            // was looking at when they typed. The url expires (~24h).
            story?: { url?: string; id?: string };
        };
    };
    postback?: { payload: string; title: string };
    reaction?: {
        mid: string;
        action: 'react' | 'unreact';
        reaction?: string;
        emoji?: string;
    };
    read?: {
        watermark: number;
    };
    referral?: {
        ref: string;
        source: string;    // e.g. 'ADS', 'MESSENGER_CODE', 'POSTBACK', 'SHORTLINK'
        type: string;       // e.g. 'OPEN_THREAD'
        ad_id?: number;
        adgroup_id?: number;
        campaign_id?: number;
    };
    object?: 'page' | 'instagram';
}

export interface FacebookWebhookEntry {
    id: string;
    time: number;
    messaging?: FacebookMessagingEvent[];
    changes?: any[]; // For feed events (The Comment Bridge)
}

export interface FacebookWebhookPayload {
    object: string;
    entry: FacebookWebhookEntry[];
}
