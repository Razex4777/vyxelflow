export interface FacebookMessagingEvent {
    sender: { id: string };
    recipient: { id: string };
    timestamp: number;
    message?: {
        mid: string;
        text?: string;
        attachments?: Array<{ type: string; payload: { url: string } }>;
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
}

export interface FacebookWebhookEntry {
    id: string;
    time: number;
    messaging: FacebookMessagingEvent[];
}

export interface FacebookWebhookPayload {
    object: string;
    entry: FacebookWebhookEntry[];
}
