/**
 * Media attachment components — images (with lightbox), videos, documents.
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, Film, ImageIcon, Download, X } from 'lucide-react';
import type { AgentMessage, MediaAttachment } from '../../types';
import { getCloudflareProxiedUrl } from '@/supabase';
import { CustomAudioPlayer } from './CustomAudioPlayer';

/** Lightbox for full-size image preview */
const MediaLightbox = ({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    onClick={onClose}
  >
    <button
      type="button"
      onClick={onClose}
      className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors"
      aria-label="Close preview"
    >
      <X className="w-4 h-4 text-white" />
    </button>
    <img
      src={getCloudflareProxiedUrl(src) || src}
      alt={alt}
      className="max-w-full max-h-[85vh] object-contain rounded-lg"
      onClick={(e) => e.stopPropagation()}
    />
  </motion.div>
);

/** Single media attachment renderer */
const MediaItem = ({ attachment, transcription }: { attachment: MediaAttachment; transcription?: string }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const isImage = attachment.fileType === 'image' || attachment.mimeType.startsWith('image/');
  const isVideo = attachment.fileType === 'video' || attachment.mimeType.startsWith('video/');
  const isAudio = (attachment.fileType as string) === 'audio' || attachment.mimeType.startsWith('audio/');

  // Image
  if (isImage && !imgError) {
    return (
      <>
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          className="relative w-20 h-20 rounded-lg overflow-hidden border border-white/[0.08] bg-white/[0.03] flex-shrink-0 cursor-pointer hover:border-blue-500/30 transition-colors group"
        >
          <img
            src={getCloudflareProxiedUrl(attachment.url) || attachment.url}
            alt={attachment.fileName}
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
            <ImageIcon className="w-4 h-4 text-white opacity-0 group-hover:opacity-70 transition-opacity" />
          </div>
        </button>
        <AnimatePresence>
          {lightboxOpen && (
            <MediaLightbox
              src={getCloudflareProxiedUrl(attachment.url) || attachment.url}
              alt={attachment.fileName}
              onClose={() => setLightboxOpen(false)}
            />
          )}
        </AnimatePresence>
      </>
    );
  }

  // Video
  if (isVideo) {
    return (
      <div className="rounded-lg overflow-hidden border border-white/[0.08] bg-white/[0.03] flex-shrink-0 max-w-[200px]">
        <video
          src={getCloudflareProxiedUrl(attachment.url) || attachment.url}
          controls
          preload="metadata"
          className="w-full max-h-32 rounded-t-lg"
        >
          <track kind="captions" />
        </video>
        <div className="px-2 py-1 flex items-center gap-1.5">
          <Film className="w-3 h-3 text-zinc-500 flex-shrink-0" />
          <span className="text-[10px] text-zinc-400 truncate">{attachment.fileName}</span>
        </div>
      </div>
    );
  }

  // Audio (voice messages) - FB Messenger style
  if (isAudio) {
    const audioSrc = getCloudflareProxiedUrl(attachment.url) || attachment.url;
    return (
      <CustomAudioPlayer src={audioSrc} transcription={transcription} />
    );
  }

  // Document (PDF, DOC, etc.) or broken image fallback
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-white/[0.08] bg-white/[0.03] max-w-[200px]">
      <FileText className="w-4 h-4 text-zinc-400 flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-zinc-300 truncate">{attachment.fileName}</p>
        <p className="text-[9px] text-zinc-600 uppercase">{attachment.mimeType.split('/').pop()}</p>
      </div>
      {attachment.url.startsWith('data:') && (
        <a
          href={attachment.url}
          download={attachment.fileName}
          className="flex-shrink-0 text-zinc-500 hover:text-zinc-300 transition-colors"
          title="Download"
        >
          <Download className="w-3 h-3" />
        </a>
      )}
    </div>
  );
};

/** Renders all media for a message — new format with legacy fallback */
export const MediaAttachments = ({ message }: { message: AgentMessage }) => {
  // New rich format
  if (message.mediaAttachments && message.mediaAttachments.length > 0) {
    return (
      <div className="flex gap-2 mb-2 flex-wrap">
        {message.mediaAttachments.map((att, i) => (
          <MediaItem 
            key={`${message.id}-att-${i}`} 
            attachment={att} 
            transcription={message.content && message.content.trim() !== '' && message.content !== '🎤 Voice message' ? message.content : undefined}
          />
        ))}
      </div>
    );
  }

  // Legacy format: plain string[] URLs (old messages from DB)
  if (message.mediaUrls && message.mediaUrls.length > 0) {
    return (
      <div className="flex gap-2 mb-2 flex-wrap">
        {message.mediaUrls.map((url, i) => (
          <LegacyMediaThumb key={`${message.id}-media-${i}`} url={url} />
        ))}
      </div>
    );
  }

  return null;
};

/** Legacy thumbnail — renders old string URLs with broken-image fallback */
const LegacyMediaThumb = ({ url }: { url: string }) => {
  const [broken, setBroken] = useState(false);

  if (broken) {
    return (
      <div className="w-20 h-20 rounded-lg border border-white/[0.08] bg-white/[0.03] flex items-center justify-center flex-shrink-0">
        <ImageIcon className="w-5 h-5 text-zinc-600" />
      </div>
    );
  }

  return (
    <div className="w-20 h-20 rounded-lg overflow-hidden border border-white/[0.08] bg-white/[0.03] flex-shrink-0">
      <img
        src={getCloudflareProxiedUrl(url) || url}
        alt="Uploaded"
        className="w-full h-full object-cover"
        onError={() => setBroken(true)}
      />
    </div>
  );
};
