import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import {
    sendMessage,
    sendImageMessage,
    sendVideoMessage,
    sendAudioMessage,
    setTypingIndicator,
    markAsSeen,
} from '../_lib/services/facebook.js';
import { saveChatMessage } from '../_lib/services/supabase/chat-mutations.js';
import { getPageConfig } from '../_lib/services/supabase/pages.js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

interface InboxReplyRequest {
    pageId: string;
    psid: string;
    text?: string;
    mediaType?: 'image' | 'video' | 'audio';
    mediaBase64?: string;
    mimeType?: string;
}

function isValidRequest(body: unknown): body is InboxReplyRequest {
    if (!body || typeof body !== 'object') return false;
    const o = body as Record<string, unknown>;
    if (typeof o.pageId !== 'string' || !o.pageId) return false;
    if (typeof o.psid !== 'string' || !o.psid) return false;
    const hasText = typeof o.text === 'string' && o.text.trim().length > 0;
    const hasMedia = typeof o.mediaBase64 === 'string' && o.mediaBase64.length > 0 && typeof o.mediaType === 'string';
    return hasText || hasMedia;
}

async function authorize(req: VercelRequest): Promise<{ userId: string; token: string } | { error: string; status: number }> {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return { error: 'Missing Authorization header', status: 401 };
    const token = auth.slice('Bearer '.length).trim();
    if (!token) return { error: 'Invalid Authorization header', status: 401 };
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return { error: 'Unauthorized', status: 401 };
    return { userId: data.user.id, token };
}

async function verifyPageOwnership(userId: string, pageId: string, authToken: string): Promise<boolean> {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
        global: { headers: { Authorization: `Bearer ${authToken}` } },
    });
    const { data, error } = await supabase.from('facebook_pages').select('user_id').eq('page_id', pageId).single();
    return !error && data?.user_id === userId;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!isValidRequest(req.body)) return res.status(400).json({ error: 'Missing or invalid pageId/psid and text or media' });
    const allowedOrigin = process.env.VITE_APP_URL || req.headers.origin || '';
    if (allowedOrigin) res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    const caller = await authorize(req);
    if ('error' in caller) return res.status(caller.status).json({ error: caller.error });
    const { pageId, psid, text, mediaType, mediaBase64, mimeType } = req.body as InboxReplyRequest;
    const owns = await verifyPageOwnership(caller.userId, pageId, caller.token);
    if (!owns) return res.status(403).json({ error: 'Forbidden' });
    try {
        const pageConfig = await getPageConfig(pageId);
        if (!pageConfig?.access_token) return res.status(400).json({ error: 'Page config missing access_token' });
        const token = pageConfig.access_token;
        await setTypingIndicator(psid, token, true).catch(() => {});
        await markAsSeen(psid, token).catch(() => {});
        let fbResult: { success: boolean; messageId?: string; error?: string };
        let logMessage = text || '';
        // If both text and media are provided, send text as a separate message first
        // (Facebook media send functions don't support inline captions)
        if (text && mediaType && mediaBase64) {
            const captionResult = await sendMessage(psid, text, token);
            if (!captionResult.success) {
                await setTypingIndicator(psid, token, false).catch(() => {});
                const capError = captionResult.error || 'Failed to send caption text via Facebook';
                const isPageToPage = /Cannot send messages to a page|Cannot message pages|recipient is a page/i.test(capError);
                return res.status(502).json({ error: isPageToPage ? 'Cannot send DM — this contact is a Facebook Page, and Facebook doesn\'t allow pages to message other pages via Messenger.' : capError });
            }
        }
        if (mediaType === 'image' && mediaBase64) {
            fbResult = await sendImageMessage(psid, mediaBase64, token, mimeType || 'image/png');
            logMessage = text ? `${text} [IMAGE]` : '[IMAGE]';
        } else if (mediaType === 'video' && mediaBase64) {
            fbResult = await sendVideoMessage(psid, mediaBase64, token, mimeType || 'video/mp4');
            logMessage = text ? `${text} [VIDEO]` : '[VIDEO]';
        } else if (mediaType === 'audio' && mediaBase64) {
            fbResult = await sendAudioMessage(psid, mediaBase64, token);
            logMessage = text ? `${text} [VOICE]` : '[VOICE]';
        } else if (text) {
            fbResult = await sendMessage(psid, text, token);
        } else {
            return res.status(400).json({ error: 'No text or media provided' });
        }
        await setTypingIndicator(psid, token, false).catch(() => {});
        if (!fbResult.success) {
            const fbError = fbResult.error || 'Failed to send message via Facebook';
            // Detect page-to-page messaging limitation
            const isPageToPage = /Cannot send messages to a page|Cannot message pages|recipient is a page/i.test(fbError);
            const userFriendlyError = isPageToPage
                ? 'Cannot send DM — this contact is a Facebook Page, and Facebook doesn\'t allow pages to message other pages via Messenger.'
                : fbError;
            return res.status(502).json({ error: userFriendlyError });
        }
        // Persistence failure should not fail the response since FB delivery succeeded
        try {
            await saveChatMessage({
                page_id: pageId, user_sender_id: psid, message: logMessage, role: 'assistant',
                message_id: fbResult.messageId || null,
                metadata: { source: 'inbox_manual_reply', mediaType: mediaType || null, hasMedia: !!mediaBase64 },
            });
        } catch (persistErr) {
            console.error('[InboxReply] Persistence error (non-fatal):', persistErr instanceof Error ? persistErr.message : 'Unknown');
        }
        return res.status(200).json({ success: true, messageId: fbResult.messageId });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        console.error('[InboxReply] Error:', msg);
        return res.status(500).json({ error: msg });
    }
}
