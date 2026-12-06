/**
 * Media Processing Service
 * Handles downloading and converting media attachments to base64 for Gemini
 */

import { CHAT_CONFIG } from '../gemini/config.js';

export interface MediaAttachment {
  type: 'image' | 'audio' | 'video' | 'file' | 'document';
  url: string;
  mimeType: string;
  base64Data?: string;
  /** Meta's original attachment type when it differs from the downloaded media
   *  type — 'story_mention' | 'share' | 'reel' | 'ig_reel'. Lets the prompt say
   *  "this is the STORY they replied to", not just "here is an image". */
  sourceKind?: string;
}

// Map Facebook attachment types to MIME types
const MIME_TYPE_MAP: Record<string, string> = {
  // Images (GIF excluded - not supported by Gemini)
  'image/jpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/webp': 'image/webp',
  'image/heic': 'image/heic',
  'image/heif': 'image/heif',
  // Audio (audio/mp3 maps to standard audio/mpeg)
  'audio/mpeg': 'audio/mpeg',
  'audio/mp3': 'audio/mpeg',
  'audio/wav': 'audio/wav',
  'audio/ogg': 'audio/ogg',
  'audio/aac': 'audio/aac',
  'audio/mp4': 'audio/aac',  // MP4 audio is usually AAC
  'audio/x-m4a': 'audio/aac', // M4A is AAC in MP4 container
  'audio/flac': 'audio/flac',
  'audio/aiff': 'audio/aiff',
  // Video
  'video/mp4': 'video/mp4',
  'video/mpeg': 'video/mpeg',
  'video/webm': 'video/webm',
  'video/quicktime': 'video/quicktime',
  'video/avi': 'video/avi',
  'video/x-flv': 'video/x-flv',
  'video/wmv': 'video/wmv',
  'video/3gpp': 'video/3gpp',
  // Documents - PDF is the primary supported format with native vision
  'application/pdf': 'application/pdf',
  // Text documents (extracted as plain text, no visual understanding)
  'text/plain': 'text/plain',
  'text/html': 'text/html',
  'text/css': 'text/css',
  'text/javascript': 'text/javascript',
  'application/javascript': 'application/javascript',
  'text/x-python': 'text/x-python',
  'text/x-java': 'text/x-java',
  'text/markdown': 'text/markdown',
  'text/csv': 'text/csv',
  'text/xml': 'text/xml',
  'application/xml': 'application/xml',
  'application/json': 'application/json',
  'application/rtf': 'application/rtf',
};

// Detect MIME type from URL or content-type header
function detectMimeType(url: string, contentType?: string): string {
  if (contentType && MIME_TYPE_MAP[contentType]) {
    return contentType;
  }

  const ext = url.split('?')[0].split('.').pop()?.toLowerCase();
  const extMap: Record<string, string> = {
    // Images
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
    webp: 'image/webp', heic: 'image/heic', heif: 'image/heif',
    // Audio
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
    aac: 'audio/aac', flac: 'audio/flac', aiff: 'audio/aiff',
    m4a: 'audio/aac',
    // Video
    mp4: 'video/mp4', mpeg: 'video/mpeg', webm: 'video/webm',
    mov: 'video/quicktime', avi: 'video/avi', flv: 'video/x-flv',
    wmv: 'video/wmv', '3gp': 'video/3gpp',
    // Documents
    pdf: 'application/pdf',
    txt: 'text/plain',
    html: 'text/html', htm: 'text/html',
    css: 'text/css',
    js: 'text/javascript',
    py: 'text/x-python',
    java: 'text/x-java',
    md: 'text/markdown',
    csv: 'text/csv',
    xml: 'text/xml',
    json: 'application/json',
    rtf: 'application/rtf',
  };

  return extMap[ext || ''] || 'application/octet-stream';
}

/**
 * Attachment types we will download and hand to Gemini's vision.
 *
 * Beyond the plain media types, Meta ships story/post context as attachments
 * whose payload.url is an ordinary CDN image or video:
 *   • story_mention — the customer mentioned the page in THEIR story
 *   • share         — a shared post / link / reel preview
 *   • reel/ig_reel  — a shared reel
 * Treating them as media is what lets the AI actually SEE what the customer is
 * pointing at instead of replying to a context-free "still available?".
 */
export const VISION_ELIGIBLE_ATTACHMENT_TYPES = [
  'image', 'audio', 'video', 'file',
  'story_mention', 'share', 'reel', 'ig_reel',
  // Synthesized by the webhook processor from `message.reply_to.story` — the
  // story the customer replied to. Not a Meta attachment type.
  'story_reply',
];

interface DownloadOptions {
  timeoutMs?: number;
  maxBytes?: number;
}

// Download media and convert to base64 with timeout and size limits
export async function downloadMediaAsBase64(
  url: string,
  options: DownloadOptions = {}
): Promise<{ base64: string; mimeType: string } | null> {
  const {
    timeoutMs = CHAT_CONFIG.mediaDownloadTimeoutMs,
    maxBytes = CHAT_CONFIG.mediaMaxBytes
  } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // 0. Use Supabase Proxy for Facebook CDN URLs to bypass 403 blocks on Vercel
    if (url.includes('fbcdn.net')) {
      const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
      const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

      if (supabaseUrl && supabaseAnonKey) {
        console.log(`[Media] 🔄 Using Supabase Proxy for Facebook URL: ${url.substring(0, 50)}...`);
        try {
          const proxyRes = await fetch(`${supabaseUrl}/functions/v1/media-proxy`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${supabaseAnonKey}`
            },
            body: JSON.stringify({ url }),
            signal: controller.signal
          });

          if (proxyRes.ok) {
            const data = await proxyRes.json();
            if (data.base64) {
              console.log(`[Media] ✅ Proxy success (${data.mimeType}, ${Math.round(data.size / 1024)}KB)`);
              return { base64: data.base64, mimeType: data.mimeType };
            }
          } else {
            const errText = await proxyRes.text();
            console.warn(`[Media] ⚠️ Proxy returned error: ${proxyRes.status} ${errText}`);
          }
        } catch (proxyErr) {
          console.error(`[Media] ❌ Proxy request failed:`, proxyErr);
        }
      }
    }

    // 1. Direct Download Fallback / Non-Facebook URLs
    // Add headers to bypass CDN restrictions (Facebook CDN requires User-Agent)
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'image/*,video/*,audio/*,*/*'
      }
    });

    if (!response.ok) {
      console.error('[Media] Direct download failed:', response.status);
      return null;
    }

    const contentType = response.headers.get('content-type') || '';
    const mimeType = detectMimeType(url, contentType.split(';')[0]);

    // Pre-check Content-Length if available
    const contentLength = response.headers.get('content-length');
    if (contentLength) {
      const declaredSize = parseInt(contentLength, 10);
      if (declaredSize > maxBytes) {
        console.error(`[Media] Content-Length ${declaredSize} exceeds max ${maxBytes} bytes`);
        controller.abort();
        return null;
      }
    }

    // Stream response body with byte cap enforcement
    const reader = response.body?.getReader();
    if (!reader) {
      console.error('[Media] No response body reader available');
      return null;
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          console.error(`[Media] Stream exceeded max ${maxBytes} bytes at ${totalBytes}`);
          reader.cancel();
          controller.abort();
          return null;
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    // Combine chunks into single buffer
    const combined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const base64 = Buffer.from(combined).toString('base64');
    console.log(`[Media] Downloaded ${mimeType} (${Math.round(totalBytes / 1024)}KB)`);
    return { base64, mimeType };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.error('[Media] Download timeout or aborted');
    } else {
      console.error('[Media] Download error:', error);
    }
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Determine attachment type from MIME type
function getAttachmentType(mimeType: string): MediaAttachment['type'] {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType === 'application/pdf') return 'document';
  if (mimeType.startsWith('text/') ||
    mimeType === 'application/json' ||
    mimeType === 'application/xml' ||
    mimeType === 'application/rtf') return 'document';
  return 'file';
}

// Process Facebook attachments into Gemini-compatible format
export async function processAttachments(
  attachments: Array<{ type: string; payload?: { url?: string } }>
): Promise<MediaAttachment[]> {
  const processed: MediaAttachment[] = [];

  for (const att of attachments) {
    // Skip unsupported types (stickers, templates, etc.).
    //
    // `story_mention` / `share` / `reel` / `ig_reel` ARE processed: Meta delivers
    // them as a plain CDN media URL in payload.url, so once downloaded they are
    // just an image or a video and Gemini can actually SEE them. Without this the
    // AI got a context-free "still available?" after a customer replied to a story.
    // NB: story CDN URLs expire (~24h) and Meta forbids storing the media — we
    // only pass the bytes through to the model in-request, never persist them.
    if (!VISION_ELIGIBLE_ATTACHMENT_TYPES.includes(att.type)) {
      console.log(`[Media] Skipping unsupported type: ${att.type}`);
      continue;
    }

    // Defensive check for payload and url
    if (!att.payload || !att.payload.url) {
      console.warn(`[Media] Skipping attachment with missing payload or URL: ${att.type}`);
      continue;
    }

    const mediaData = await downloadMediaAsBase64(att.payload.url);
    if (mediaData) {
      let finalMimeType = mediaData.mimeType;
      let finalType = getAttachmentType(mediaData.mimeType);

      // Facebook sends voice messages as 'audio' type but with video/* mime
      // Convert to audio/mp4 for Gemini compatibility
      if (att.type === 'audio' && mediaData.mimeType.startsWith('video/')) {
        console.log(`[Media] 🎤 Voice message: ${mediaData.mimeType} → audio/mp4`);
        finalMimeType = 'audio/mp4';
        finalType = 'audio';
      }

      // Log document processing
      if (finalType === 'document') {
        console.log(`[Media] 📄 Document: ${finalMimeType} (PDF uses native vision, others as text)`);
      } else {
        console.log(`[Media] ✅ Processed ${finalType} (${finalMimeType})`);
      }

      processed.push({
        type: finalType,
        url: att.payload.url,
        mimeType: finalMimeType,
        base64Data: mediaData.base64,
        // Keep WHAT this media meant on Meta's side. After download a story is
        // just an image/video, so without this the AI can see the pixels but
        // not that they came from a story the customer replied to.
        ...(att.type !== finalType ? { sourceKind: att.type } : {}),
      });
    }
  }

  return processed;
}

// Check if MIME type is supported by Gemini (updated per Gemini docs)
export function isGeminiSupported(mimeType: string): boolean {
  const supported = [
    // Images (removed gif, added heic/heif per Gemini docs)
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
    // Audio - Gemini supports these formats for audio understanding
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/aiff', 'audio/aac',
    'audio/ogg', 'audio/flac', 'audio/mp4', 'audio/m4a',
    // Video (video/quicktime is the IANA-registered MIME type for MOV files)
    'video/mp4', 'video/mpeg', 'video/avi', 'video/x-flv',
    'video/mpg', 'video/webm', 'video/wmv', 'video/3gpp', 'video/quicktime',
    // Documents - PDF has native vision support (up to 50MB, 1000 pages)
    'application/pdf',
    // Text documents (extracted as plain text, no visual understanding)
    'text/plain', 'text/html', 'text/css', 'text/javascript',
    'text/x-python', 'text/x-java', 'text/markdown', 'text/csv', 'text/xml',
    'application/json', 'application/xml', 'application/rtf',
    'application/javascript',
  ];
  return supported.includes(mimeType);
}

// Check if document type has native vision support (charts, diagrams, formatting)
export function hasNativeVisionSupport(mimeType: string): boolean {
  // Only PDF has native vision support - other docs are extracted as text only
  return mimeType === 'application/pdf';
}
