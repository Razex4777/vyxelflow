/**
 * Playground — Chat Input Area
 * ==============================
 * Textarea with media attachment buttons (image, audio), previews, and send button.
 */

import { useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Send, Loader2, Paperclip, Mic, MicOff,
  ImageIcon, X,
} from 'lucide-react';
import { cn } from '../../../utils/cn';
import { fadeUp } from './types';
import type { AttachedImage } from './useMediaAttachments';

interface ChatInputProps {
  input: string;
  setInput: (val: string) => void;
  isReady: boolean;
  isStreaming: boolean;
  onSend: () => void;
  /** Media state */
  attachedImage: AttachedImage | null;
  setAttachedImage: (img: AttachedImage | null) => void;
  audioBlob: Blob | null;
  setAudioBlob: (blob: Blob | null) => void;
  isRecording: boolean;
  toggleRecording: () => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  handleImageSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  inputRef: React.RefObject<HTMLTextAreaElement>;
}

const ChatInput = ({
  input,
  setInput,
  isReady,
  isStreaming,
  onSend,
  attachedImage,
  setAttachedImage,
  audioBlob,
  setAudioBlob,
  isRecording,
  toggleRecording,
  fileInputRef,
  handleImageSelect,
  inputRef,
}: ChatInputProps) => {
  const hasContent = input.trim() || attachedImage || audioBlob;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <motion.div variants={fadeUp} className="shrink-0">
      {/* Hidden file input */}
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageSelect} />

      {/* Attachment Previews */}
      {(attachedImage || audioBlob) && (
        <div className="flex items-center gap-2 mb-2 px-1">
          {attachedImage && (
            <div className="relative group/att">
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-blue-500/[0.08] border border-blue-500/15">
                <ImageIcon className="w-3 h-3 text-blue-400" />
                <span className="text-[11px] text-blue-300 font-medium max-w-[120px] truncate">{attachedImage.name}</span>
                <button onClick={() => setAttachedImage(null)} className="p-0.5 rounded hover:bg-white/10 transition-all">
                  <X className="w-3 h-3 text-zinc-400 hover:text-white" />
                </button>
              </div>
            </div>
          )}
          {audioBlob && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-rose-500/[0.08] border border-rose-500/15">
              <Mic className="w-3 h-3 text-rose-400" />
              <span className="text-[11px] text-rose-300 font-medium">{(audioBlob.size / 1024).toFixed(0)} KB</span>
              <button onClick={() => setAudioBlob(null)} className="p-0.5 rounded hover:bg-white/10 transition-all">
                <X className="w-3 h-3 text-zinc-400 hover:text-white" />
              </button>
            </div>
          )}
        </div>
      )}

      <div className={cn(
        "flex items-end gap-2 rounded-2xl border p-2 transition-all",
        isReady
          ? "bg-white/[0.03] border-white/[0.08] focus-within:border-[#c5f04a]/30"
          : "bg-white/[0.01] border-white/[0.04] opacity-60"
      )}>
        {/* Attach Image */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={!isReady || isStreaming}
          className={cn(
            "shrink-0 p-2 rounded-xl transition-all",
            isReady && !isStreaming
              ? "text-zinc-400 hover:text-blue-400 hover:bg-blue-500/[0.08]"
              : "text-zinc-700 cursor-not-allowed"
          )}
          title="Attach image"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        {/* Mic Button */}
        <button
          onClick={toggleRecording}
          disabled={!isReady || isStreaming}
          className={cn(
            "shrink-0 p-2 rounded-xl transition-all",
            isRecording
              ? "bg-rose-500/20 text-rose-400 animate-pulse"
              : isReady && !isStreaming
                ? "text-zinc-400 hover:text-rose-400 hover:bg-rose-500/[0.08]"
                : "text-zinc-700 cursor-not-allowed"
          )}
          title={isRecording ? 'Stop recording' : 'Record audio'}
        >
          {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isReady ? "Send a message..." : "Select an API key first..."}
          disabled={!isReady || isStreaming}
          rows={1}
          className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-600 resize-none outline-none px-2 py-2 max-h-32 min-h-[36px] scrollbar-custom"
          style={{ height: 'auto' }}
          onInput={(e) => {
            const target = e.target as HTMLTextAreaElement;
            target.style.height = 'auto';
            target.style.height = `${Math.min(target.scrollHeight, 128)}px`;
          }}
        />

        <button
          onClick={onSend}
          disabled={!hasContent || !isReady || isStreaming}
          className={cn(
            "shrink-0 p-2.5 rounded-xl transition-all duration-200",
            hasContent && isReady && !isStreaming
              ? "bg-[#c5f04a] text-[#0a0b0d] hover:bg-[#d4ff5a] shadow-[0_0_20px_rgba(197,240,74,0.15)]"
              : "bg-white/[0.04] text-zinc-600 cursor-not-allowed"
          )}
        >
          {isStreaming
            ? <Loader2 className="w-4 h-4 animate-spin" />
            : <Send className="w-4 h-4" />
          }
        </button>
      </div>

      <p className="text-[10px] text-zinc-600 text-center mt-3 font-medium">
        Playground requests are sent securely to <span className="text-zinc-400">gateway.vyxelflow.com</span> using your active session. Shift+Enter for new line.
      </p>
    </motion.div>
  );
};

export default ChatInput;
