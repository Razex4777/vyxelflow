/**
 * Log Message Builder
 * Builds descriptive messages for chat logs (includes attachment info + transcription)
 * Also returns attachment URLs for media rendering in the inbox.
 */

interface Attachment {
  type: string;
  payload: { url: string };
}

export interface AttachmentMeta {
  type: 'image' | 'video' | 'audio' | 'file';
  url: string;
}

/**
 * Extract attachment metadata (type + URL) for storage in chat_logs.metadata
 */
export function extractAttachmentMeta(attachments: Attachment[]): AttachmentMeta[] {
  return attachments.map(a => {
    const type = ['image', 'video', 'audio', 'file'].includes(a.type) ? a.type as AttachmentMeta['type'] : 'file';
    return { type, url: a.payload?.url || '' };
  }).filter(a => a.url);
}

/**
 * Build a descriptive message for chat logs
 * Includes attachment type indicators and transcription for audio
 */
export function buildLogMessage(
  text: string,
  attachments: Attachment[],
  transcription?: string | null
): string {
  if (attachments.length === 0) return text;

  let firstAudioSeen = false;
  const attachmentDesc = attachments.map(a => {
    switch (a.type) {
      case 'audio':
        if (!firstAudioSeen && transcription) {
          firstAudioSeen = true;
          return `[🎤 ${transcription}]`;
        }
        return '[🎤 audio]';
      case 'video':
        return '[🎬 video]';
      case 'image':
        return '[📷 image]';
      case 'file':
        const url = a.payload?.url?.toLowerCase() || '';
        if (url.includes('.pdf')) return '[📄 PDF]';
        if (url.includes('.doc')) return '[📝 DOC]';
        if (url.includes('.xls')) return '[📊 Excel]';
        if (url.includes('.txt')) return '[📃 TXT]';
        return '[📎 file]';
      // Story / post surfaces — these used to fall through to `[story_mention]`
      // style raw type names in the inbox and the AI's history.
      case 'story_mention':
        return '[📖 story mention]';
      // Synthesized by the webhook processor from `message.reply_to.story`.
      // Needed here so a story reply with no text still logs a non-empty
      // message — empty rows are filtered out of getChatHistory, which would
      // discard the row's story_context metadata along with it.
      case 'story_reply':
        return '[📖 story reply]';
      case 'share':
        return '[🔗 shared post]';
      case 'reel':
      case 'ig_reel':
        return '[🎞️ reel]';
      default:
        return `[${a.type}]`;
    }
  }).join(' ');

  let final = text || '';
  if (attachmentDesc) final = final ? `${final} ${attachmentDesc}` : attachmentDesc;

  return final;
}
