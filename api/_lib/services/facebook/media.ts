/**
 * Facebook Graph API — Media uploads
 * ─────────────────────────────────────────────────────────────────────────
 * Voice notes, images, and videos delivered as Messenger attachments.
 * Supports two delivery modes:
 *   1. base64 → multipart/form-data (sendAudioMessage / sendImageMessage / sendVideoMessage)
 *   2. URL → JSON attachment payload (sendMediaFromUrl) — preferred when a
 *      public URL is already available (e.g. cached feed media).
 *
 * Razex Xelite — keep timeouts proportional to payload size:
 *   audio   → 4× normal
 *   image   → 4× normal
 *   video   → 6× normal
 *   url     → 4× normal (Meta still has to fetch on its side)
 */

import { CHAT_CONFIG } from '../../gemini/config.js';
import { FB_BASE_URL, baseUrlFor } from './constants.js';
import type { SendResult } from './types.js';

// ───────────────────────────────────────────────────────────────────────────
// Audio (voice notes)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Send an audio message (voice note) to a user via base64 multipart upload.
 *
 * @param recipientId - User's PSID
 * @param audioBase64 - Base64-encoded audio data (WAV format)
 * @param token - Page access token
 * @returns SendResult with success status and optional messageId
 */
export async function sendAudioMessage(
    recipientId: string,
    audioBase64: string,
    token: string,
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<SendResult> {
    const trimmedRecipientId = recipientId?.trim();

    if (!trimmedRecipientId) {
        console.error('[FB] sendAudioMessage failed: recipientId is empty');
        return { success: false };
    }
    if (!audioBase64) {
        console.error('[FB] sendAudioMessage failed: audioBase64 is empty');
        return { success: false };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CHAT_CONFIG.fbSendTimeoutMs * 4); // 4x timeout (~40s) for audio uploads

    try {
        // Convert base64 to Buffer for multipart upload
        const audioBuffer = Buffer.from(audioBase64, 'base64');

        // Create form data for file upload
        const boundary = '----FormBoundary' + Math.random().toString(36).substring(2);

        // Build multipart form data manually (Node.js compatible)
        const formParts: string[] = [];

        // Recipient part
        formParts.push(`--${boundary}`);
        formParts.push('Content-Disposition: form-data; name="recipient"');
        formParts.push('Content-Type: application/json');
        formParts.push('');
        formParts.push(JSON.stringify({ id: trimmedRecipientId }));

        // Message part
        formParts.push(`--${boundary}`);
        formParts.push('Content-Disposition: form-data; name="message"');
        formParts.push('Content-Type: application/json');
        formParts.push('');
        formParts.push(
            JSON.stringify({
                attachment: {
                    type: 'audio',
                    payload: { is_reusable: false },
                },
            }),
        );

        // File part header
        const fileHeader = [
            `--${boundary}`,
            'Content-Disposition: form-data; name="filedata"; filename="voice.wav"',
            'Content-Type: audio/wav',
            '',
            '',
        ].join('\r\n');

        // File part footer
        const fileFooter = `\r\n--${boundary}--\r\n`;

        // Combine all parts
        const headerBuffer = Buffer.from(formParts.join('\r\n') + '\r\n' + fileHeader);
        const footerBuffer = Buffer.from(fileFooter);
        const bodyBuffer = Buffer.concat([headerBuffer, audioBuffer, footerBuffer]);

        console.log(`[FB] 🎤 Sending voice message (${Math.round(audioBuffer.length / 1024)}KB)`);

        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/me/messages`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': `multipart/form-data; boundary=${boundary}`,
            },
            body: bodyBuffer,
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            // Full Meta error envelope: code + error_subcode identify the exact
            // cause; fbtrace_id is what Meta support asks for.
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
            console.error(`[FB] Audio send error - status: ${res.status}, code: ${errorCode ?? '?'}, subcode: ${errorSubcode ?? '-'}, fbtrace: ${fbtraceId ?? '-'}, message: ${errorMsg}`);
            return { success: false, error: errorMsg };
        }

        try {
            const data = await res.json();
            const messageId = data?.message_id;
            console.log(`[FB] ✅ Voice message sent successfully`);
            return { success: true, messageId };
        } catch {
            return { success: true };
        }
    } catch (e) {
        clearTimeout(timeoutId);

        if (e instanceof Error && e.name === 'AbortError') {
            console.error(`[FB] sendAudioMessage timeout`);
            return { success: false };
        }

        const errorMsg = e instanceof Error ? e.message : 'Unknown error';
        console.error('[FB] Audio send network error:', errorMsg);
        return { success: false };
    }
}

// ───────────────────────────────────────────────────────────────────────────
// Image
// ───────────────────────────────────────────────────────────────────────────

/**
 * Send an image message via base64 multipart upload.
 *
 * @param recipientId - User's PSID
 * @param imageBase64 - Base64-encoded image data (PNG/JPEG) — accepts data URLs
 * @param token - Page access token
 * @param mimeType - Image MIME type (default: image/png)
 */
export async function sendImageMessage(
    recipientId: string,
    imageBase64: string,
    token: string,
    mimeType: string = 'image/png',
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<SendResult> {
    const trimmedRecipientId = recipientId?.trim();

    if (!trimmedRecipientId) {
        console.error('[FB] sendImageMessage failed: recipientId is empty');
        return { success: false };
    }
    if (!imageBase64) {
        console.error('[FB] sendImageMessage failed: imageBase64 is empty');
        return { success: false };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CHAT_CONFIG.fbSendTimeoutMs * 4); // 4x timeout (~40s) for image uploads

    try {
        // Handle data URL format
        let base64Data = imageBase64;
        if (imageBase64.startsWith('data:')) {
            base64Data = imageBase64.split(',')[1];
            const match = imageBase64.match(/^data:([^;]+);base64,/);
            if (match) mimeType = match[1];
        }

        const imageBuffer = Buffer.from(base64Data, 'base64');
        const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : 'png';
        const boundary = '----FormBoundary' + Math.random().toString(36).substring(2);

        const formParts: string[] = [];

        // Recipient part
        formParts.push(`--${boundary}`);
        formParts.push('Content-Disposition: form-data; name="recipient"');
        formParts.push('Content-Type: application/json');
        formParts.push('');
        formParts.push(JSON.stringify({ id: trimmedRecipientId }));

        // Message part
        formParts.push(`--${boundary}`);
        formParts.push('Content-Disposition: form-data; name="message"');
        formParts.push('Content-Type: application/json');
        formParts.push('');
        formParts.push(
            JSON.stringify({
                attachment: {
                    type: 'image',
                    payload: { is_reusable: false },
                },
            }),
        );

        // File part header
        const fileHeader = [
            `--${boundary}`,
            `Content-Disposition: form-data; name="filedata"; filename="image.${ext}"`,
            `Content-Type: ${mimeType}`,
            '',
            '',
        ].join('\r\n');

        const fileFooter = `\r\n--${boundary}--\r\n`;
        const headerBuffer = Buffer.from(formParts.join('\r\n') + '\r\n' + fileHeader);
        const footerBuffer = Buffer.from(fileFooter);
        const bodyBuffer = Buffer.concat([headerBuffer, imageBuffer, footerBuffer]);

        console.log(`[FB] 🖼️ Sending image message (${Math.round(imageBuffer.length / 1024)}KB)`);

        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/me/messages`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': `multipart/form-data; boundary=${boundary}`,
            },
            body: bodyBuffer,
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            let errorMsg = 'Unknown error';
            try {
                const errData = await res.json();
                errorMsg = (errData?.error?.message || 'Request failed').substring(0, 200);
            } catch {
                errorMsg = 'Failed to parse error response';
            }
            console.error(`[FB] Image send error - status: ${res.status}, message: ${errorMsg}`);
            return { success: false, error: errorMsg };
        }

        try {
            const data = await res.json();
            const messageId = data?.message_id;
            console.log(`[FB] ✅ Image message sent successfully`);
            return { success: true, messageId };
        } catch {
            return { success: true };
        }
    } catch (e) {
        clearTimeout(timeoutId);

        if (e instanceof Error && e.name === 'AbortError') {
            console.error(`[FB] sendImageMessage timeout`);
            return { success: false };
        }

        const errorMsg = e instanceof Error ? e.message : 'Unknown error';
        console.error('[FB] Image send network error:', errorMsg);
        return { success: false };
    }
}

// ───────────────────────────────────────────────────────────────────────────
// Video
// ───────────────────────────────────────────────────────────────────────────

/**
 * Send a video message via base64 multipart upload.
 *
 * @param recipientId - User's PSID
 * @param videoBase64 - Base64-encoded video data (MP4) — accepts data URLs
 * @param token - Page access token
 * @param mimeType - Video MIME type (default: video/mp4)
 */
export async function sendVideoMessage(
    recipientId: string,
    videoBase64: string,
    token: string,
    mimeType: string = 'video/mp4',
    options?: { platform?: 'facebook' | 'instagram' },
): Promise<SendResult> {
    const trimmedRecipientId = recipientId?.trim();

    if (!trimmedRecipientId) {
        console.error('[FB] sendVideoMessage failed: recipientId is empty');
        return { success: false };
    }
    if (!videoBase64) {
        console.error('[FB] sendVideoMessage failed: videoBase64 is empty');
        return { success: false };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CHAT_CONFIG.fbSendTimeoutMs * 6); // 6x timeout (~60s) for video uploads

    try {
        let base64Data = videoBase64;
        if (videoBase64.startsWith('data:')) {
            base64Data = videoBase64.split(',')[1];
            const match = videoBase64.match(/^data:([^;]+);base64,/);
            if (match) mimeType = match[1];
        }

        const videoBuffer = Buffer.from(base64Data, 'base64');
        const boundary = '----FormBoundary' + Math.random().toString(36).substring(2);

        const formParts: string[] = [];

        // Recipient part
        formParts.push(`--${boundary}`);
        formParts.push('Content-Disposition: form-data; name="recipient"');
        formParts.push('Content-Type: application/json');
        formParts.push('');
        formParts.push(JSON.stringify({ id: trimmedRecipientId }));

        // Message part
        formParts.push(`--${boundary}`);
        formParts.push('Content-Disposition: form-data; name="message"');
        formParts.push('Content-Type: application/json');
        formParts.push('');
        formParts.push(
            JSON.stringify({
                attachment: {
                    type: 'video',
                    payload: { is_reusable: false },
                },
            }),
        );

        // File part header
        const fileHeader = [
            `--${boundary}`,
            `Content-Disposition: form-data; name="filedata"; filename="video.mp4"`,
            `Content-Type: ${mimeType}`,
            '',
            '',
        ].join('\r\n');

        const fileFooter = `\r\n--${boundary}--\r\n`;
        const headerBuffer = Buffer.from(formParts.join('\r\n') + '\r\n' + fileHeader);
        const footerBuffer = Buffer.from(fileFooter);
        const bodyBuffer = Buffer.concat([headerBuffer, videoBuffer, footerBuffer]);

        console.log(`[FB] 🎬 Sending video message (${Math.round(videoBuffer.length / 1024)}KB)`);

        const baseUrl = baseUrlFor(options?.platform);
        const res = await fetch(`${baseUrl}/me/messages`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': `multipart/form-data; boundary=${boundary}`,
            },
            body: bodyBuffer,
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            let errorMsg = 'Unknown error';
            try {
                const errData = await res.json();
                errorMsg = (errData?.error?.message || 'Request failed').substring(0, 200);
            } catch {
                errorMsg = 'Failed to parse error response';
            }
            console.error(`[FB] Video send error - status: ${res.status}, message: ${errorMsg}`);
            return { success: false, error: errorMsg };
        }

        try {
            const data = await res.json();
            const messageId = data?.message_id;
            console.log(`[FB] ✅ Video message sent successfully`);
            return { success: true, messageId };
        } catch {
            return { success: true };
        }
    } catch (e) {
        clearTimeout(timeoutId);

        if (e instanceof Error && e.name === 'AbortError') {
            console.error(`[FB] sendVideoMessage timeout`);
            return { success: false };
        }

        const errorMsg = e instanceof Error ? e.message : 'Unknown error';
        console.error('[FB] Video send network error:', errorMsg);
        return { success: false };
    }
}

// ───────────────────────────────────────────────────────────────────────────
// URL-based delivery (preferred when a public URL is already known)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Send media (image/video) from a URL as attachment.
 * Facebook fetches the media from the URL directly — no base64 needed.
 * This is the PREFERRED method when you have a URL (e.g. from feed_cache).
 *
 * @param recipientId - User's PSID
 * @param mediaUrl - Public URL to the image or video
 * @param mediaType - Type of media: 'image' or 'video'
 * @param token - Page access token
 */
export async function sendMediaFromUrl(
    recipientId: string,
    mediaUrl: string,
    mediaType: 'image' | 'video',
    token: string,
): Promise<SendResult> {
    const trimmedRecipientId = recipientId?.trim();
    const trimmedUrl = mediaUrl?.trim();

    if (!trimmedRecipientId) {
        console.error('[FB] sendMediaFromUrl failed: recipientId is empty');
        return { success: false };
    }
    if (!trimmedUrl) {
        console.error('[FB] sendMediaFromUrl failed: mediaUrl is empty');
        return { success: false };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CHAT_CONFIG.fbSendTimeoutMs * 4); // 4x timeout for URL fetching by FB

    try {
        console.log(`[FB] 📤 Sending ${mediaType} from URL: ${trimmedUrl.substring(0, 60)}...`);

        const res = await fetch(`${FB_BASE_URL}/me/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                recipient: { id: trimmedRecipientId },
                message: {
                    attachment: {
                        type: mediaType,
                        payload: {
                            url: trimmedUrl,
                            is_reusable: true, // Cache for reuse
                        },
                    },
                },
            }),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
            let errorMsg = 'Unknown error';
            try {
                const errData = await res.json();
                errorMsg = (errData?.error?.message || 'Request failed').substring(0, 200);
            } catch {
                errorMsg = 'Failed to parse error response';
            }
            console.error(`[FB] Media URL send error - status: ${res.status}, message: ${errorMsg}`);
            return { success: false, error: errorMsg };
        }

        try {
            const data = await res.json();
            const messageId = data?.message_id;
            console.log(`[FB] ✅ ${mediaType} from URL sent successfully`);
            return { success: true, messageId };
        } catch {
            return { success: true };
        }
    } catch (e) {
        clearTimeout(timeoutId);

        if (e instanceof Error && e.name === 'AbortError') {
            console.error(`[FB] sendMediaFromUrl timeout`);
            return { success: false };
        }

        const errorMsg = e instanceof Error ? e.message : 'Unknown error';
        console.error('[FB] Media URL send network error:', errorMsg);
        return { success: false };
    }
}
