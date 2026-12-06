/**
 * Playground — Chat Message Bubble
 * ==================================
 * Renders a single chat message: user, assistant (with optional thinking block
 * and generated images), or error.
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot, User, Loader2, Copy, CheckCircle2,
  AlertTriangle, Lightbulb, ChevronRight,
} from 'lucide-react';
import { cn } from '../../../utils/cn';
import { msgVariant, type ChatMessage } from './types';

interface MessageBubbleProps {
  msg: ChatMessage;
}

const MessageBubble = ({ msg }: MessageBubbleProps) => {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      key={msg.id}
      variants={msgVariant}
      initial="initial"
      animate="animate"
      className={cn(
        "flex gap-3",
        msg.role === 'user' ? "justify-end" : "justify-start"
      )}
    >
      {/* Avatar (assistant/error only) */}
      {msg.role !== 'user' && (
        <div className={cn(
          "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-1",
          msg.role === 'error'
            ? "bg-red-500/10 border border-red-500/20"
            : "bg-gradient-to-br from-[#c5f04a]/10 to-purple-500/10 border border-white/[0.06]"
        )}>
          {msg.role === 'error'
            ? <AlertTriangle className="w-4 h-4 text-red-400" />
            : <Bot className="w-4 h-4 text-[#c5f04a]" />
          }
        </div>
      )}

      {/* Message Bubble */}
      <div className={cn(
        "relative group max-w-[80%] rounded-2xl px-4 py-3",
        msg.role === 'user'
          ? "bg-[#c5f04a]/10 border border-[#c5f04a]/20 text-white"
          : msg.role === 'error'
            ? "bg-red-500/[0.06] border border-red-500/15 text-red-300"
            : "bg-white/[0.03] border border-white/[0.06] text-zinc-200"
      )}>
        {/* ── Thinking Block (reasoning_content) ── */}
        {msg.role === 'assistant' && msg.reasoningContent && (
          <div className="mb-3">
            <button
              onClick={() => setExpanded(prev => !prev)}
              className="flex items-center gap-2 w-full text-left group/think"
            >
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/[0.08] border border-amber-500/15 transition-all hover:bg-amber-500/[0.12]">
                <Lightbulb className="w-3 h-3 text-amber-400" />
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
                  Thinking
                </span>
                {!msg.content && (
                  <Loader2 className="w-3 h-3 text-amber-400 animate-spin" />
                )}
                <span className="text-[10px] text-amber-500/60 ml-1">
                  {msg.reasoningContent.length.toLocaleString()} chars
                </span>
                <ChevronRight className={cn(
                  "w-3 h-3 text-amber-500/40 transition-transform duration-200",
                  expanded && "rotate-90"
                )} />
              </div>
            </button>

            <AnimatePresence>
              {expanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mt-2 p-3 rounded-xl bg-amber-500/[0.04] border border-amber-500/[0.08] max-h-64 overflow-y-auto scrollbar-custom">
                    <p className="text-xs text-amber-200/70 whitespace-pre-wrap leading-relaxed font-mono">
                      {msg.reasoningContent}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ── Main Text Content ── */}
        <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content || (
          msg.reasoningContent ? (
            <span className="flex items-center gap-2 text-amber-400/60">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Reasoning...
            </span>
          ) : (
            <span className="flex items-center gap-2 text-zinc-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Thinking...
            </span>
          )
        )}</p>

        {/* ── Generated Images ── */}
        {msg.role === 'assistant' && msg.images && msg.images.length > 0 && (
          <div className="mt-3 grid gap-3 grid-cols-1 sm:grid-cols-2">
            {msg.images.map((img, idx) => (
              <a
                key={idx}
                href={img.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl overflow-hidden border border-white/[0.08] hover:border-[#c5f04a]/30 transition-all group/img"
              >
                <img
                  src={img.url}
                  alt={img.alt || `Generated image ${idx + 1}`}
                  className="w-full h-auto object-cover rounded-xl transition-transform duration-300 group-hover/img:scale-[1.02]"
                  loading="lazy"
                />
              </a>
            ))}
          </div>
        )}

        {/* ── Metadata footer ── */}
        {msg.role === 'assistant' && msg.content && (
          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-white/[0.04]">
            {msg.model && (
              <span className="text-[10px] text-zinc-600 font-mono">{msg.model}</span>
            )}
            {msg.latency && (
              <span className="text-[10px] text-zinc-600">{(msg.latency / 1000).toFixed(1)}s</span>
            )}
            {msg.reasoningContent && (
              <span className="text-[10px] text-amber-500/50 font-medium">
                🧠 {(msg.reasoningContent.length / 4).toFixed(0)} thinking tokens
              </span>
            )}
            {msg.images && msg.images.length > 0 && (
              <span className="text-[10px] text-purple-400/60 font-medium">
                🖼️ {msg.images.length} image{msg.images.length > 1 ? 's' : ''}
              </span>
            )}
            <button
              onClick={() => handleCopy(msg.content)}
              className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded text-zinc-500 hover:text-white"
            >
              {copied
                ? <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                : <Copy className="w-3 h-3" />
              }
            </button>
          </div>
        )}
      </div>

      {/* Avatar (user only) */}
      {msg.role === 'user' && (
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#20212b] to-[#1a1b23] border border-white/[0.08] flex items-center justify-center shrink-0 mt-1">
          <User className="w-4 h-4 text-zinc-400" />
        </div>
      )}
    </motion.div>
  );
};

export default MessageBubble;
