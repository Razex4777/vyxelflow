/**
 * MessageBubble — Single message renderer
 *
 * Renders user or assistant messages with interleaved content blocks:
 * text -> tool cards -> text -> tool cards (step-by-step reasoning pattern).
 * Falls back to flat content + toolCalls for legacy messages.
 *
 * Features:
 * - Full markdown rendering (tables, code blocks, blockquotes, lists)
 * - Syntax-highlighted code blocks via CodeBlock component
 * - User avatar from Supabase profile (with initials fallback)
 * - Vyxel logo for assistant messages
 * - Rich media attachments: images (with lightbox), videos, documents
 * - Proper text overflow handling for narrow sidebar
 */

import { memo, useMemo, useState, useRef, useLayoutEffect, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import type { AgentMessage, ContentBlock } from '../../types';
import { ToolCallCard } from '../ToolCallCard';
import { cn } from '../../../../../utils/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import { isRTLText } from '../../../../../utils/rtl';
import { BUBBLE_VARIANTS } from './constants';
import { markdownComponents } from './markdown-components';
import { UserAvatar, AssistantAvatar } from './avatars';
import { MediaAttachments } from './media';
import { messageToMarkdown, messageSnippet, parseReplyQuote, parseKbReference, parseInboxReference } from './messageToMarkdown';
import { MentionRefsCard, parseMentionRefs } from '../../mentions';
import { Copy, Check, Reply, CornerDownRight, RotateCw, AlertTriangle, Sparkles, Inbox, AlertOctagon, Ban, ShieldCheck, Calendar, Zap, Download, ChevronDown, ChevronUp } from 'lucide-react';

// ─── Tool-call ID leak guard ────────────────────────────────────
// Defensive symptom-fix: a small subset of streamed messages have
// shown up with their *content* equal to a bare hex tool-call id
// (e.g. "5c3d5d9744069c") instead of natural prose. Root cause is
// still under investigation upstream. Until that's resolved we
// hide these from the user — rendering an id as a message bubble
// is strictly worse than rendering nothing.
//
// Triggers on: a string that is ENTIRELY made of 12+ hex characters,
// optionally with whitespace around it. Real assistant content can
// contain hex (URLs, code, etc.) but never as the *whole message*.
const HEX_ONLY_LEAK = /^\s*(?:call_)?[0-9a-f]{12,}\s*$/i;

let _hexLeakWarned = false;
function isToolIdLeak(text: string | undefined | null): boolean {
  if (!text) return false;
  if (!HEX_ONLY_LEAK.test(text)) return false;
  if (!_hexLeakWarned) {
    _hexLeakWarned = true;
    // One-time warning so the source is visible in the next dev session
    // without spamming the console for every message.
    console.warn(
      '[MessageBubble] 🚨 Filtered tool-call-id leak from rendered content. ' +
      'Sample: ' + JSON.stringify(text.slice(0, 64)) + ' — please report this.',
    );
  }
  return true;
}
import { SkillBadges } from '../SkillBadges';
import { ContentBlocksRenderer } from './ContentBlocksRenderer';

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

/** Convert milliseconds to a human-readable duration string */
function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const totalSeconds = ms / 1000;
  const secondsInt = Math.floor(totalSeconds);
  if (secondsInt < 60) {
    const formatted = totalSeconds.toFixed(1);
    // Guard against toFixed rounding up to "60.0s" at the boundary
    return formatted === '60.0' ? '1m' : `${formatted}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface MessageBubbleProps {
  message: AgentMessage;
  /** User's profile avatar URL (from Supabase auth metadata) */
  userAvatarUrl?: string | null;
  /** User's display name (for initials fallback) */
  userName?: string | null;
  /** Stop the in-progress stream */
  stop?: () => void;
  /** Submit answer to a pending question */
  submitHumanAnswer?: (toolCallId: string, answer: string) => Promise<void>;
  /** Approve a pending tool call */
  onApproveTool?: (toolCallId: string, args: Record<string, unknown>) => void;
  /** Reject a pending tool call */
  onRejectTool?: (toolCallId: string) => void;
  /** When set, this assistant message was interrupted by a refresh; the value is
      the original user prompt to re-send when the user clicks "Resume". */
  resumeText?: string;
  /** True when this is the last message AND the agent is still working. Used to
      suppress the footer (Copy MD / Reply / timestamp) during inter-iteration
      gaps where `message.isStreaming` briefly reads false mid-turn. */
  agentBusy?: boolean;
}

// ═══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════

const MessageBubbleInner = ({ message, userAvatarUrl, userName, stop, submitHumanAnswer, onApproveTool, onRejectTool, resumeText, agentBusy }: MessageBubbleProps) => {
  const isUser = message.role === 'user';
  const isStreaming = message.isStreaming;
  const wasInterrupted = message.metadata?.__interrupted === true;
  const isDirectorContext = isUser && message.metadata?.__directorContext === true;
  const directorTriggerType = (message.metadata as { triggerType?: string } | undefined)?.triggerType;

  // Re-send the original prompt through the normal composer pipeline. We fire
  // a window event AgentInput already-style-listens for, rather than threading
  // a sendMessage callback all the way down here.
  const handleResume = useCallback(() => {
    if (!resumeText) return;
    window.dispatchEvent(
      new CustomEvent('agent:resume-interrupted', {
        detail: { text: resumeText, messageId: message.id },
      }),
    );
  }, [resumeText, message.id]);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showDirectorPrompt, setShowDirectorPrompt] = useState(false);
  const measureRef = useRef<HTMLDivElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = useCallback(() => {
    if (!message.content) return;
    navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
    }).catch((err) => {
      console.warn('[MessageBubble] Copy failed:', err);
    });
  }, [message.content]);

  // ── Copy the FULL message as Markdown ──
  // Unlike handleCopy (raw content text), this rebuilds the structured document
  // from contentBlocks (text + tool/subagent annotations) so the clipboard holds
  // a faithful, pasteable transcript of what the user sees.
  const handleCopyMarkdown = useCallback(() => {
    const md = messageToMarkdown(message);
    if (!md) return;
    navigator.clipboard.writeText(md).then(() => {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
    }).catch((err) => {
      console.warn('[MessageBubble] Copy-markdown failed:', err);
    });
  }, [message]);

  // ── Reply / quote this message ──
  // Fire a window event the composer (AgentInput) listens for. It shows a quote
  // chip and prepends a "Replying to your message: «…»" block on the next send —
  // matching the codebase's existing event bus (agent:view-subagent, etc.).
  const handleReply = useCallback(() => {
    window.dispatchEvent(
      new CustomEvent('agent:reply-to-message', {
        detail: {
          id: message.id,
          role: message.role,
          snippet: messageSnippet(message),
        },
      }),
    );
  }, [message]);

  // ── Export message as PDF ──
  // Generates a branded PDF from the message content and triggers a download.
  // Lazy-loads the export utility to keep initial bundle size small.
  const [exporting, setExporting] = useState(false);
  const handleExportPdf = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { generateDirectorPdf, downloadPdf, reportFilename } = await import('../../director/exportReport');
      const pageName = (message.metadata as { pageName?: string } | undefined)?.pageName || 'VyxelFlow';
      const blob = generateDirectorPdf({
        pageName,
        reviewDate: new Date(message.createdAt).toISOString(),
        content: message.content || '',
        triggerType: (message.metadata as { triggerType?: string } | undefined)?.triggerType as 'scheduled' | 'manual' | undefined,
      });
      downloadPdf(blob, reportFilename(pageName, new Date(message.createdAt).toISOString()));
    } catch (err) {
      console.warn('[MessageBubble] PDF export failed:', err);
    } finally {
      setExporting(false);
    }
  }, [exporting, message]);

  // Two-pass overflow detection:
  // Pass 1: isOverflowing=false → no line-clamp → full scrollHeight measured
  // Pass 2: if over threshold → isOverflowing=true → line-clamp-5 applied
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el || !isUser) return;
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 22;
    const threshold = lineHeight * 5 + 20; // 5 lines + padding
    setIsOverflowing(el.scrollHeight > threshold);
  }, [message.content, isUser]);

  // Reconstruct contentBlocks from flat toolCalls if blocks were lost
  // (safety net for realtime reload / DB round-trip race conditions)
  const blocks = useMemo(() => {
    // ── Filter out tool-call-id leaks from text blocks ──
    // If a text block's content is *only* a hex id (e.g. "5c3d5d9744069c"),
    // drop it. Defensive symptom-fix; root cause still under investigation.
    const filterIdLeaks = (b: ContentBlock): ContentBlock | null => {
      if (b.type === 'text' && isToolIdLeak(b.text)) return null;
      return b;
    };

    if (message.contentBlocks && message.contentBlocks.length > 0) {
      const cleaned = message.contentBlocks
        .map(filterIdLeaks)
        .filter((b): b is ContentBlock => b !== null);
      // If everything was leak-only, return empty rather than the original
      // (returning the original would re-introduce the leaks we just stripped).
      return cleaned.length > 0 ? cleaned : [];
    }
    // If no blocks but we have flat toolCalls, rebuild the interleaved structure.
    // Tools-first order: chronologically the tools ran before the final answer,
    // and the work-folding partition treats the trailing text as the report.
    if (!isUser && message.toolCalls && message.toolCalls.length > 0 && typeof message.content === 'string') {
      const rebuilt: ContentBlock[] = [
        { type: 'tool_group', toolCalls: message.toolCalls },
        { type: 'text', text: message.content },
      ];
      return rebuilt;
    }
    return message.contentBlocks;
  }, [message.contentBlocks, message.toolCalls, message.content, isUser]);

  const hasBlocks = blocks && blocks.length > 0;

  // ── Stable per-block keys (anti-flicker) ──
  // Keying the AnimatePresence children by array index made the WHOLE tail of
  // the list unmount/remount whenever a block was inserted, removed
  // (filterIdLeaks), or transiently skipped (empty streaming text) mid-stream —
  // every later index shifted, so AnimatePresence saw old keys exit + new keys
  // enter. That is the subagent "cards blink out and come back" flicker.
  //
  // Fix: derive a key from each block's OWN stable identity, not its position.
  // tool_group / subagent / question carry stable ids from creation; text /
  // reasoning / wait are append-only, so a per-type ordinal is stable across
  // re-renders. A seen-counter disambiguates same-type blocks without ever
  // depending on the index of OTHER blocks — so reordering one block no longer
  // reindexes its siblings.
  const blockKeys = useMemo(() => {
    if (!blocks) return [] as string[];
    const seen: Record<string, number> = {};
    return blocks.map((block) => {
      const ordinal = (seen[block.type] = (seen[block.type] ?? -1) + 1);
      switch (block.type) {
        case 'subagent':
          return `${message.id}-subagent-${block.subagent.id}`;
        case 'tool_group':
          return `${message.id}-tools-${block.toolCalls[0]?.id ?? ordinal}`;
        case 'question':
          return `${message.id}-question-${block.question.toolCallId ?? ordinal}`;
        default:
          // text / reasoning / wait — append-only, so type+ordinal is stable.
          return `${message.id}-${block.type}-${ordinal}`;
      }
    });
  }, [blocks, message.id]);

  // ── Reply-quote split (user bubbles) ──
  // The composer prepends `> Replying to your earlier message: "…"` so the model
  // has context, but rendering that raw markdown in the blue bubble looks ugly.
  // Split it out so we can show a clean quote card and render only the real body.
  // A user bubble may carry a knowledge-base reference (from KB "Explain") OR a
  // reply quote — both are prepended as `> …` blocks. Peel whichever is present
  // so we render a clean card and only the real body text below it.
  const { mentionRefs, kbRef, inboxRef, replyQuote, userBody } = useMemo(() => {
    if (!isUser) return { mentionRefs: null, kbRef: null, inboxRef: null, replyQuote: null, userBody: message.content };
    // Mentions peel first — the remaining body may still carry a KB/inbox/reply block.
    const mr = parseMentionRefs(message.content);
    const base = mr.body;
    const kb = parseKbReference(base);
    if (kb.kbRef) return { mentionRefs: mr.mentions, kbRef: kb.kbRef, inboxRef: null, replyQuote: null, userBody: kb.body };
    const ir = parseInboxReference(base);
    if (ir.inboxRef) return { mentionRefs: mr.mentions, kbRef: null, inboxRef: ir.inboxRef, replyQuote: null, userBody: ir.body };
    const rq = parseReplyQuote(base);
    return { mentionRefs: mr.mentions, kbRef: null, inboxRef: null, replyQuote: rq.quote, userBody: rq.body };
  }, [isUser, message.content]);

  // ── Whole-bubble id-leak guard ──
  // If this assistant message has *nothing* but a hex tool-call id and
  // no blocks, no tool calls, no media — drop it entirely. The user
  // sees nothing instead of a confusing alphanumeric blob.
  const isEmptyAfterFilter =
    !isUser &&
    !hasBlocks &&
    !message.toolCalls?.length &&
    !message.mediaAttachments?.length &&
    !message.mediaUrls?.length &&
    isToolIdLeak(message.content);
  if (isEmptyAfterFilter) {
    return null;
  }

  const mdComponents = useMemo(() => markdownComponents, []);

  // Per-message RTL detection for flat content path (user bubbles + legacy assistant).
  // Use the reply-stripped body so a quoted Arabic snippet doesn't skew the layout.
  const contentRTL = useMemo(() => isRTLText(userBody || message.content), [userBody, message.content]);

  return (
    <motion.div
      data-message-id={message.id}
      variants={BUBBLE_VARIANTS}
      initial="initial"
      animate="animate"
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className={cn('flex gap-2.5 px-4', isUser ? 'flex-row-reverse' : 'flex-row')}
    >
      {/* Avatar */}
      {isUser ? (
        <UserAvatar avatarUrl={userAvatarUrl} name={userName} />
      ) : (
        <AssistantAvatar />
      )}

      {/* Content */}
      <div className={cn('flex-1 min-w-0 max-w-[85%]', isUser && 'flex flex-col items-end')}>
        {/* Media attachments (images, videos, documents) */}
        <MediaAttachments message={message} />



        {/* === INTERLEAVED CONTENT BLOCKS (Codex-style work folding) ===
            Reasoning, tools, workers, and intermediate narration fold into a
            WorkSession strip ("Worked for 5m 58s"); pending questions and the
            final report stay visible. See ContentBlocksRenderer. */}
        {!isUser && hasBlocks ? (
          <ContentBlocksRenderer
            message={message}
            blocks={blocks}
            blockKeys={blockKeys}
            isStreaming={!!isStreaming}
            agentBusy={!!agentBusy}
            submitHumanAnswer={submitHumanAnswer}
            onApproveTool={onApproveTool}
            onRejectTool={onRejectTool}
          />
        ) : isDirectorContext ? (
          /* === DIRECTOR CONTEXT CARD — extremely minimal, premium strip === */
          <div className="w-full max-w-[90%] sm:max-w-[420px]">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className="relative overflow-hidden rounded-xl border border-[#c5f04a]/25 bg-gradient-to-r from-[#c5f04a]/[0.08] via-[#121214]/65 to-transparent p-3 shadow-lg backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#c5f04a]/10 border border-[#c5f04a]/20 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-[#c5f04a] animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#c5f04a] leading-none block">
                      Director Shift Audit
                    </span>
                    <span className="text-[10px] text-zinc-400 mt-1 block">
                      Scanning logs & resolving gaps
                    </span>
                  </div>
                </div>
                
                <div className="shrink-0">
                  {directorTriggerType === 'manual' ? (
                    <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/15">
                      <Zap className="w-2.5 h-2.5" /> Manual
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/15">
                      <Calendar className="w-2.5 h-2.5" /> Scheduled
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        ) : (
          /* === FALLBACK: flat content (user messages + legacy assistant) === */
          <>
            {message.content && (
              <div className="relative group/userbubble">
                {/* Copy button — appears on hover */}
                <button
                  type="button"
                  onClick={handleCopy}
                  className={cn(
                    'group group/copybtn absolute -left-8 top-1 z-10 p-1 rounded-md transition-all duration-150',
                    'opacity-0 group-hover/userbubble:opacity-100 scale-90 group-hover/userbubble:scale-100',
                    copied
                      ? 'text-green-400'
                      : 'text-zinc-500 hover:text-white hover:bg-white/[0.06]'
                  )}
                  aria-label={copied ? 'Copied!' : 'Copy message'}
                >
                  {copied ? (
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                    </svg>
                  )}
                  <span className="kb-tooltip kb-tooltip-bottom">
                    {copied ? 'Copied!' : 'Copy message'}
                  </span>
                </button>
              <div
                className={cn(
                  'rounded-xl text-sm leading-relaxed min-w-0 overflow-hidden',
                  isUser
                    ? 'bg-blue-600 text-white rounded-tr-sm'
                    : 'bg-white/[0.04] border border-white/[0.06] text-zinc-200 rounded-tl-sm'
                )}
                dir={contentRTL ? 'rtl' : undefined}
              >
                {isUser ? (
                  <div className="relative">
                    {/* ── @-Mention chips — attached references, inside the bubble ── */}
                    {mentionRefs && <MentionRefsCard mentions={mentionRefs} />}
                    {/* ── Knowledge-Base reference card — branded, inside the bubble ── */}
                    {kbRef && (
                      <div className="px-2.5 pt-2.5">
                        <div
                          className="rounded-lg bg-[#c5f04a]/[0.12] border border-[#c5f04a]/30 border-l-2 border-l-[#c5f04a] px-2.5 py-2"
                          dir={isRTLText(kbRef.question) ? 'rtl' : 'ltr'}
                        >
                          <div className="flex items-center gap-1.5 mb-1">
                            <Sparkles className="w-3 h-3 text-[#c5f04a] shrink-0" />
                            <span className="text-[9px] font-semibold uppercase tracking-wider text-[#c5f04a] leading-none">
                              Knowledge Base · {kbRef.category}
                            </span>
                          </div>
                          <div className="text-[12px] font-medium text-white/90 break-words leading-snug">
                            {kbRef.question}
                          </div>
                          {kbRef.hint && (
                            <div className="text-[10px] text-white/50 italic mt-1 break-words">
                              {kbRef.hint}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {/* ── Inbox reference card — branded, inside the bubble ── */}
                    {inboxRef && (
                      <div className="px-2.5 pt-2.5">
                        <div className="rounded-lg bg-[#c5f04a]/[0.12] border border-[#c5f04a]/30 border-l-2 border-l-[#c5f04a] px-2.5 py-2">
                          <div className="flex items-center gap-1.5 mb-1.5">
                            <Inbox className="w-3 h-3 text-[#c5f04a] shrink-0" />
                            <span className="text-[9px] font-semibold uppercase tracking-wider text-[#c5f04a] leading-none">
                              Inbox Conversation
                            </span>
                          </div>
                          <div className="space-y-0.5 text-[11px] text-white/80">
                            <div className="flex items-center gap-1.5">
                              <span className="text-white/40 text-[10px] font-medium w-14 shrink-0">Customer</span>
                              <span className="font-medium text-white/90">{inboxRef.customer || 'Unknown'}</span>
                            </div>
                            {inboxRef.psid && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-white/40 text-[10px] font-medium w-14 shrink-0">PSID</span>
                                <span className="font-mono text-[10px] text-white/60">{inboxRef.psid}</span>
                              </div>
                            )}
                            {inboxRef.page && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-white/40 text-[10px] font-medium w-14 shrink-0">Page</span>
                                <span className="font-medium text-white/90">{inboxRef.page}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-3 pt-0.5">
                              {inboxRef.messages && (
                                <div className="flex items-center gap-1">
                                  <span className="text-white/40 text-[10px] font-medium">Msgs</span>
                                  <span className="font-bold text-[#c5f04a] tabular-nums">{inboxRef.messages}</span>
                                </div>
                              )}
                              {inboxRef.sentiment && (
                                <div className="flex items-center gap-1">
                                  <span className="text-white/40 text-[10px] font-medium">Sentiment</span>
                                  <span className={cn('font-medium capitalize', inboxRef.sentiment === 'positive' ? 'text-emerald-400' : inboxRef.sentiment === 'negative' ? 'text-rose-400' : 'text-white/70')}>{inboxRef.sentiment}</span>
                                </div>
                              )}
                              {inboxRef.locale && (
                                <div className="flex items-center gap-1">
                                  <span className="text-white/40 text-[10px] font-medium">Locale</span>
                                  <span className="font-mono text-[10px] text-white/60">{inboxRef.locale}</span>
                                </div>
                              )}
                            </div>
                            {(inboxRef.isInUrgence || inboxRef.isBlacklisted) && (
                              <div className="flex items-center gap-2 pt-1">
                                {inboxRef.isInUrgence && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-bold text-amber-400">
                                    <AlertOctagon className="w-2.5 h-2.5" /> Human Takeover
                                  </span>
                                )}
                                {inboxRef.isBlacklisted && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.5 text-[9px] font-bold text-rose-400">
                                    <Ban className="w-2.5 h-2.5" /> Blacklisted
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                    {/* ── Reply quote card — premium, inside the bubble ── */}
                    {replyQuote && (
                      <div className="px-2.5 pt-2.5">
                        <div
                          className="flex items-start gap-2 rounded-lg bg-black/20 border-l-2 border-white/40 pl-2 pr-2.5 py-1.5"
                          dir={isRTLText(replyQuote) ? 'rtl' : 'ltr'}
                        >
                          <CornerDownRight className="w-3.5 h-3.5 text-white/60 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-[9px] font-semibold uppercase tracking-wider text-white/50 leading-none mb-0.5">
                              Reply
                            </div>
                            <div className="text-[12px] text-white/70 line-clamp-2 break-words">
                              {replyQuote}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                    {/* User message content with animated expand/collapse */}
                    <div
                      ref={measureRef}
                      className={cn(
                        'px-3.5 py-2.5 whitespace-pre-wrap break-words transition-[max-height] duration-300 ease-in-out overflow-hidden',
                        contentRTL && 'user-bubble-rtl'
                      )}
                      style={{
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        maxHeight: isOverflowing && !isExpanded ? '7.5em' : '9999px',
                      }}
                    >
                      {userBody}
                    </div>

                    {/* Gradient fade + expand/collapse toggle */}
                    {isOverflowing && (
                      <>
                        {/* Animated gradient fade */}
                        <div
                          className="absolute left-0 right-0 bottom-7 h-10 bg-gradient-to-t from-blue-600 to-transparent pointer-events-none rounded-b-xl transition-opacity duration-200"
                          style={{ opacity: isExpanded ? 0 : 1 }}
                        />
                        <button
                          type="button"
                          onClick={() => setIsExpanded(!isExpanded)}
                          className={cn(
                            'w-full flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium',
                            'text-white/70 hover:text-white transition-colors duration-200',
                            'border-t border-white/10'
                          )}
                        >
                          {isExpanded ? (
                            <>
                              <svg className="w-3 h-3 transition-transform duration-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>
                              Show less
                            </>
                          ) : (
                            <>
                              <svg className="w-3 h-3 transition-transform duration-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                              Show more
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className={cn(
                    'agent-markdown prose prose-invert prose-sm max-w-none px-3.5 py-2.5',
                    contentRTL && 'agent-rtl'
                  )}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
                      {message.content || ' '}
                    </ReactMarkdown>
                    {isStreaming && (
                      <span className="streaming-cursor" aria-hidden="true" />
                    )}
                  </div>
                )}
              </div>
            </div>
            )}


            {/* Legacy flat tool calls */}
            {message.toolCalls && message.toolCalls.length > 0 && (
              <div className="mt-1.5 space-y-1.5 w-full">
                {message.toolCalls.map((tc) => (
                  <ToolCallCard
                    key={tc.id}
                    toolCall={tc}
                    onApprove={onApproveTool}
                    onReject={onRejectTool}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* Interrupted banner — the loop died (page refresh) before this
            finished. Tool/subagent cards above have already been settled to an
            error state by the recovery reconciler; here we explain why and
            offer a one-click re-run of the original prompt. */}
        {!isUser && wasInterrupted && (
          <div className="mt-2 w-full flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-2.5 py-1.5 text-[11px] text-amber-200/90">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-amber-400/80" />
            <span className="flex-1 min-w-0">
              Stopped early — this turn was interrupted. Resume to continue from where it left off.
            </span>
            {resumeText && (
              <Tooltip text="Continue from where the agent left off">
                <button
                  type="button"
                  onClick={handleResume}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-amber-500/15 text-amber-100 hover:bg-amber-500/25 transition-colors flex-shrink-0"
                  aria-label="Resume — continue from where it left off"
                >
                  <RotateCw className="w-3 h-3" />
                  Resume
                </button>
              </Tooltip>
            )}
          </div>
        )}

        {/* Footer row: Skill badges + Timestamp.
            Hidden while the message is streaming OR the agent is still working
            this turn (agentBusy) — the latter covers inter-iteration gaps where
            isStreaming briefly reads false but the turn isn't actually done. */}
        {!isStreaming && !agentBusy && (
          <div className={cn(
            'flex items-end justify-between w-full mt-1.5 gap-3',
            isUser && 'justify-end'
          )}>
            {/* Message actions (assistant only) — Copy as Markdown + Reply.
                LEFT-aligned. Subtle by default, brighten on hover so they
                don't compete with the content. */}
            {!isUser && (
              <div className="flex items-center gap-0.5 flex-shrink-0">
                <Tooltip text={copied ? 'Copied as Markdown!' : 'Copy as Markdown'}>
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className={cn(
                      'inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium transition-all duration-150',
                      copied
                        ? 'text-emerald-400'
                        : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'
                    )}
                    aria-label="Copy message as Markdown"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy MD'}</span>
                  </button>
                </Tooltip>
                <Tooltip text="Reply to this message">
                  <button
                    type="button"
                    onClick={handleReply}
                    className={cn(
                      'inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium transition-all duration-150',
                      'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'
                    )}
                    aria-label="Reply to this message"
                  >
                    <Reply className="w-3 h-3" />
                    <span className="hidden sm:inline">Reply</span>
                  </button>
                </Tooltip>
                <Tooltip text={exporting ? 'Generating PDF…' : 'Export as PDF'}>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    disabled={exporting}
                    className={cn(
                      'inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium transition-all duration-150',
                      exporting
                        ? 'text-[#c5f04a]'
                        : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'
                    )}
                    aria-label="Export as PDF"
                  >
                    <Download className={`w-3 h-3 ${exporting ? 'animate-pulse' : ''}`} />
                    <span className="hidden sm:inline">{exporting ? 'Exporting…' : 'Export'}</span>
                  </button>
                </Tooltip>
              </div>
            )}

            {/* Skill badges — only when streaming has fully completed.
                Double-checked here AND on the parent because skillsUsed
                can leak in via streaming code paths if the upstream
                forgets to gate. The flex-1 spacer also pushes actions left
                and the timestamp right. */}
            {message.skillsUsed && message.skillsUsed.length > 0 && !message.isStreaming ? (
              <div className="flex-1 min-w-0">
                <SkillBadges skillNames={message.skillsUsed} isUser={isUser} />
              </div>
            ) : (
              <div className="flex-1" />
            )}

            {/* Timestamp + response duration — RIGHT-aligned */}
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-600 flex-shrink-0 whitespace-nowrap pb-[3px]">
              <span>
                {new Date(message.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {/* Response duration badge — only for assistant messages */}
              {!isUser && message.responseDurationMs != null && message.responseDurationMs > 0 && (
                <span
                  className="inline-flex items-center gap-0.5 text-[9px] text-zinc-500 bg-white/[0.03] border border-white/[0.06] rounded px-1 py-px"
                >
                  <Tooltip text={`Response took ${message.responseDurationMs}ms`}>
                    <span className="inline-flex items-center gap-0.5">
                      <svg className="w-2.5 h-2.5 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z" />
                      </svg>
                      {formatDuration(message.responseDurationMs)}
                    </span>
                  </Tooltip>
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export const MessageBubble = memo(MessageBubbleInner, (prev, next) => {
  return (
    prev.message === next.message &&
    prev.userAvatarUrl === next.userAvatarUrl &&
    prev.userName === next.userName &&
    prev.agentBusy === next.agentBusy &&
    prev.resumeText === next.resumeText
  );
});
