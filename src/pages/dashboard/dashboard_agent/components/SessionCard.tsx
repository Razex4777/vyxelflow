/**
 * SessionCard — A single conversation session entry in the history browser
 *
 * Shows a compact preview of the session: first user message, time,
 * message count, tool badges, and duration. Expandable to show
 * all messages in the session thread.
 * "Open in Chat" button scrolls the fullscreen agent to that message.
 */

import { useState, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  MessageSquare,
  Wrench,
  Clock,
  User,
  Bot,
  ExternalLink,
} from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { ConversationSession } from '../hooks/useConversationSessions';
import { formatDuration, formatTime } from '../hooks/useConversationSessions';

interface SessionCardProps {
  session: ConversationSession;
  /** Called when user clicks "Open in Chat" — scrolls fullscreen agent to this session's first message */
  onOpenInChat?: (messageId: string) => void;
}

/** Truncate text to maxLen characters */
function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen).trimEnd() + '...';
}

/** Format date for session header */
function formatSessionDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) return formatTime(dateStr);

  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SessionCard = memo(({ session, onOpenInChat }: SessionCardProps) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const handleOpenInChat = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onOpenInChat) return;
    // Use the first message ID of the session as the scroll target
    const firstMsgId = session.messages[0]?.id;
    if (firstMsgId) onOpenInChat(firstMsgId);
  };

  return (
    <div
      className={cn(
        'rounded-xl border transition-all duration-200',
        isExpanded
          ? 'bg-white/[0.05] border-white/[0.10] shadow-sm'
          : 'bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.05] hover:border-white/[0.08]'
      )}
    >
      {/* ── Collapsed header (always visible) ── */}
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full text-left px-3 py-2.5 flex items-start gap-2.5 group"
      >
        {/* Session icon */}
        <div className="h-7 w-7 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
          <MessageSquare className="w-3 h-3 text-blue-400" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Preview text */}
          <p className="text-[13px] text-zinc-200 leading-snug line-clamp-2">
            {truncate(session.preview, 100)}
          </p>

          {/* Meta row */}
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {/* Time */}
            <span className="text-[10px] text-zinc-500 font-medium">
              {formatSessionDate(session.startedAt)}
            </span>

            {/* Separator */}
            <span className="w-px h-2.5 bg-white/[0.08]" />

            {/* Message count */}
            <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
              <MessageSquare className="w-2.5 h-2.5" />
              {session.messageCount}
            </span>

            {/* Duration */}
            {session.durationMs > 0 && (
              <>
                <span className="w-px h-2.5 bg-white/[0.08]" />
                <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                  <Clock className="w-2.5 h-2.5" />
                  {formatDuration(session.durationMs)}
                </span>
              </>
            )}

            {/* Tools badge */}
            {session.toolCallCount > 0 && (
              <>
                <span className="w-px h-2.5 bg-white/[0.08]" />
                <span className="inline-flex items-center gap-1 text-[10px] text-purple-400/80">
                  <Wrench className="w-2.5 h-2.5" />
                  {session.toolCallCount}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Expand chevron */}
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 text-zinc-600 flex-shrink-0 mt-1 transition-transform duration-200',
            isExpanded && 'rotate-180 text-zinc-400'
          )}
        />
      </button>

      {/* ── Expanded message thread ── */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="border-t border-white/[0.06] px-3 py-2 space-y-1.5 max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10">
              {session.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    'flex items-start gap-2 py-1.5 px-2 rounded-lg text-[12px] leading-relaxed',
                    msg.role === 'user'
                      ? 'bg-blue-500/[0.06]'
                      : 'bg-white/[0.02]'
                  )}
                >
                  {/* Role icon */}
                  <div
                    className={cn(
                      'h-5 w-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5',
                      msg.role === 'user'
                        ? 'bg-blue-500/15 text-blue-400'
                        : 'bg-purple-500/15 text-purple-400'
                    )}
                  >
                    {msg.role === 'user' ? (
                      <User className="w-2.5 h-2.5" />
                    ) : (
                      <Bot className="w-2.5 h-2.5" />
                    )}
                  </div>

                  {/* Message content */}
                  <div className="flex-1 min-w-0">
                    <p className="text-zinc-300 whitespace-pre-wrap break-words line-clamp-4">
                      {msg.content || '(empty)'}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[9px] text-zinc-600">
                        {formatTime(msg.createdAt)}
                      </span>
                      {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                        <span className="text-[9px] text-purple-500/70 flex items-center gap-0.5">
                          <Wrench className="w-2 h-2" />
                          {msg.toolsUsed.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* ── Action row: Tool badges + Open in Chat (stacked) ── */}
            <div className="px-3 pb-2.5 space-y-2">
              {/* Tool badges — wrapped, truncated */}
              {session.toolsUsed.length > 0 && (
                <div className="flex flex-wrap gap-1 overflow-hidden">
                  {session.toolsUsed.map((tool) => (
                    <span
                      key={tool}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/15 text-[9px] text-purple-300/80 font-mono max-w-full truncate"
                      title={tool}
                    >
                      <Wrench className="w-2 h-2 flex-shrink-0" />
                      <span className="truncate">{tool}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Open in Chat button — own row, never overlapped */}
              {onOpenInChat && (
                <button
                  type="button"
                  onClick={handleOpenInChat}
                  className={cn(
                    'w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg',
                    'bg-blue-500/10 border border-blue-500/20 text-blue-400',
                    'hover:bg-blue-500/20 hover:border-blue-500/30 hover:text-blue-300',
                    'text-[10px] font-medium transition-colors duration-150'
                  )}
                  aria-label="Open this conversation in chat"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open in Chat</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
