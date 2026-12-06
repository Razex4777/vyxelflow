import { useRef, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, Target, Zap, CheckCircle, Clock, MessageSquare, User, Blocks, ArrowDown, ImageIcon, Video, Headphones, FileText, Bot, MessageCircle, UserCog } from 'lucide-react';
import type { InboxMessage, ToolApprovalRequest } from '@/supabase/live_inbox';
import { ActionDropdown } from './ActionDropdown';

interface ChatStreamProps {
    userAvatar: string | null;
    pageAvatar: string | null;
    pageName: string;
    userName: string | null;
    messages: InboxMessage[];
    approvals: ToolApprovalRequest[];
    isLoading: boolean;
    isTyping?: boolean;
}

interface AttachmentMeta {
    type: 'image' | 'video' | 'audio' | 'file';
    url: string;
}

/**
 * Parse attachments from message metadata.
 * New messages have metadata.attachments = [{ type, url }]
 * Old messages just have text placeholders like [📷 image] in the message body.
 */
function getAttachments(msg: InboxMessage): AttachmentMeta[] {
    const metadata = msg.metadata as { attachments?: AttachmentMeta[] } | null;
    if (metadata?.attachments && Array.isArray(metadata.attachments) && metadata.attachments.length > 0) {
        return metadata.attachments;
    }
    return [];
}

/**
 * Strip attachment placeholder tags from message text for display.
 * Removes [📷 image], [🎬 video], [🎤 audio], [🎤 transcription...], etc.
 * so the text bubble doesn't show the raw placeholder when media is rendered separately.
 */
function stripMediaPlaceholders(text: string): string {
    return text
        .replace(/\s*\[📷 image\]/g, '')
        .replace(/\s*\[🎬 video\]/g, '')
        .replace(/\s*\[🎤[^\]]*\]/g, '')
        .replace(/\s*\[📎 file\]/g, '')
        .replace(/\s*\[📄 PDF\]/g, '')
        .replace(/\s*\[📝 DOC\]/g, '')
        .replace(/\s*\[📊 Excel\]/g, '')
        .replace(/\s*\[📃 TXT\]/g, '')
        .replace(/\s*\[IMAGE\]/g, '')
        .replace(/\s*\[VIDEO\]/g, '')
        .replace(/\s*\[VOICE\]/g, '')
        .replace(/\s*\[🔊 VOICE\]/g, '')
        .trim();
}

/**
 * Check if a message is ONLY a media placeholder (no actual text).
 */
function isMediaOnly(text: string, attachments: AttachmentMeta[]): boolean {
    if (attachments.length === 0) return false;
    const stripped = stripMediaPlaceholders(text);
    return stripped.length === 0;
}

/**
 * Render media attachments inline.
 */
function MediaRenderer({ attachments }: { attachments: AttachmentMeta[] }) {
    return (
        <div className="space-y-2 mb-1">
            {attachments.map((att, i) => {
                if (att.type === 'image') {
                    return (
                        <a key={i} href={att.url} target="_blank" rel="noreferrer" className="block">
                            <img
                                src={att.url}
                                alt="Attachment"
                                className="max-w-full max-h-64 rounded-lg object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                loading="lazy"
                                onError={(e) => {
                                    (e.target as HTMLImageElement).style.display = 'none';
                                }}
                            />
                        </a>
                    );
                }
                if (att.type === 'video') {
                    return (
                        <video
                            key={i}
                            src={att.url}
                            controls
                            className="max-w-full max-h-64 rounded-lg"
                            preload="metadata"
                        />
                    );
                }
                if (att.type === 'audio') {
                    return (
                        <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-black/30 border border-white/[0.05]">
                            <Headphones className="w-4 h-4 text-neutral-400 shrink-0" />
                            <audio src={att.url} controls className="flex-1 h-8" preload="metadata" />
                        </div>
                    );
                }
                // file
                return (
                    <a
                        key={i}
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 p-2 rounded-lg bg-black/30 border border-white/[0.05] hover:border-white/15 transition-colors max-w-xs"
                    >
                        <FileText className="w-4 h-4 text-neutral-400 shrink-0" />
                        <span className="text-[11px] text-neutral-300 truncate flex-1">Download file</span>
                    </a>
                );
            })}
        </div>
    );
}

/**
 * Fallback media icon for old messages that only have text placeholders (no URL in metadata).
 */
function MediaPlaceholderIcon({ text }: { text: string }) {
    if (/📷|image|IMAGE/i.test(text)) return <ImageIcon className="w-5 h-5 text-neutral-500" />;
    if (/🎬|video|VIDEO/i.test(text)) return <Video className="w-5 h-5 text-neutral-500" />;
    if (/🎤|audio|voice|VOICE/i.test(text)) return <Headphones className="w-5 h-5 text-neutral-500" />;
    if (/📄|📎|file|pdf|doc/i.test(text)) return <FileText className="w-5 h-5 text-neutral-500" />;
    return null;
}

function formatTime(timestamp: string): string {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getSentimentColor(sentiment: string | null): string {
    switch (sentiment?.toLowerCase()) {
        case 'negative': return 'text-rose-400';
        case 'positive': return 'text-emerald-400';
        default: return 'text-neutral-400';
    }
}

function getDateLabel(timestamp: string): string {
    const date = new Date(timestamp);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

    if (msgDate.getTime() === today.getTime()) return 'Today';
    if (msgDate.getTime() === yesterday.getTime()) return 'Yesterday';
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function getDateKey(timestamp: string): string {
    const d = new Date(timestamp);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * Returns a small badge descriptor for the message source.
 * Shows whether a message came from the AI, a human reply, comment bridge, etc.
 */
function getSourceBadge(metadata: { source?: string; optimistic?: boolean } | null, role: string, isFailed: boolean): { label: string; icon: typeof Bot; color: string } | null {
    if (role === 'user') return null;
    if (isFailed) return null; // failed messages show their own error

    const source = metadata?.source;

    // Optimistic = manual reply from the inbox UI (not yet confirmed)
    if (metadata?.optimistic) {
        return { label: 'Sending', icon: Clock, color: 'text-neutral-500' };
    }

    switch (source) {
        case 'human_inbox':
            return { label: 'Human', icon: UserCog, color: 'text-blue-400' };
        case 'human_comment':
            return { label: 'Human', icon: UserCog, color: 'text-blue-400' };
        case 'inbox_manual_reply':
            return { label: 'Manual', icon: UserCog, color: 'text-blue-400' };
        case 'comment_bridge':
            return { label: 'AI', icon: Bot, color: 'text-emerald-400' };
        default:
            return { label: 'AI', icon: Bot, color: 'text-emerald-400' };
    }
}

export default function ChatStream({ userAvatar, pageAvatar, pageName, userName, messages, approvals, isLoading, isTyping }: ChatStreamProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const bottomRef = useRef<HTMLDivElement>(null);
    const [showJumpButton, setShowJumpButton] = useState(false);
    const [isNearBottom, setIsNearBottom] = useState(true);
    const prevMsgCountRef = useRef(0);

    const handleScroll = useCallback(() => {
        const el = scrollRef.current;
        if (!el) return;
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        const near = distanceFromBottom < 150;
        setIsNearBottom(near);
        setShowJumpButton(!near && messages.length > 0);
    }, [messages.length]);

    // Auto-scroll only when new messages arrive (not on every isNearBottom change)
    useLayoutEffect(() => {
        const msgCount = messages.length;
        const grew = msgCount > prevMsgCountRef.current;
        prevMsgCountRef.current = msgCount;
        if (grew && isNearBottom && bottomRef.current) {
            bottomRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages.length, isNearBottom]);

    useEffect(() => {
        if (bottomRef.current && !isLoading) {
            bottomRef.current.scrollIntoView({ behavior: 'auto' });
        }
    }, [isLoading]);

    const scrollToBottom = useCallback(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, []);

    if (isLoading) {
        return (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {[...Array(4)].map((_, i) => (
                    <div key={i} className="flex gap-4 max-w-4xl mx-auto w-full">
                        <div className="w-10 h-10 rounded-full animate-pulse bg-neutral-800 flex-shrink-0" />
                        <div className="flex-1">
                            <div className="h-4 w-32 bg-neutral-800 animate-pulse rounded mb-2" />
                            <div className="w-full max-w-md h-16 animate-pulse rounded-xl bg-neutral-800" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (messages.length === 0) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="text-center">
                    <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-neutral-900 border border-neutral-800 shadow-sm flex items-center justify-center">
                        <MessageSquare className="w-5 h-5 text-neutral-500" />
                    </div>
                    <h4 className="text-base font-semibold text-neutral-200 mb-1">No messages yet</h4>
                    <p className="text-sm text-neutral-500">This conversation is empty</p>
                </div>
            </div>
        );
    }

    let lastDateKey = '';

    return (
        <div className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-custom relative" onScroll={handleScroll} ref={scrollRef}>
            <div className="p-4 sm:p-6 space-y-4">
                {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const metadata = msg.metadata as { intent?: string; skills_used?: string | string[]; optimistic?: boolean; failed?: boolean; errorMsg?: string; source?: string } | null;
                    const isPending = metadata?.optimistic === true;
                    const isFailed = metadata?.failed === true;
                    const toolsList = msg.tools_used ? msg.tools_used.split(',').map(t => t.trim()).filter(Boolean) : [];
                    const rawSkills = metadata?.skills_used;
                    const skillsList = Array.isArray(rawSkills) ? rawSkills : (typeof rawSkills === 'string' ? rawSkills.split(',').map(s => s.trim()).filter(Boolean) : []);

                    const dateKey = getDateKey(msg.timestamp);
                    const showDateSeparator = dateKey !== lastDateKey;
                    lastDateKey = dateKey;

                    return (
                        <div key={msg.id}>
                            {showDateSeparator && (
                                <div className="flex items-center justify-center my-6">
                                    <span className="px-3 py-1 rounded-full text-[11px] font-medium text-neutral-500 bg-neutral-900/60 border border-neutral-800">
                                        {getDateLabel(msg.timestamp)}
                                    </span>
                                </div>
                            )}

                            <motion.div
                                initial={{ opacity: 0, x: isUser ? -20 : 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                                className={`flex gap-3 max-w-4xl mx-auto w-full group ${isUser ? 'justify-start' : 'justify-end'}`}
                            >
                                {isUser && (
                                    <div className="w-8 h-8 rounded-full flex-shrink-0 overflow-hidden bg-neutral-900 border border-neutral-800 shadow-sm flex items-center justify-center mt-6">
                                        {userAvatar ? (
                                            <img src={userAvatar} alt="User" className="w-full h-full object-cover" />
                                        ) : (
                                            <User className="w-4 h-4 text-neutral-500" />
                                        )}
                                    </div>
                                )}

                                <div className={`flex flex-col min-w-0 max-w-[80%] sm:max-w-[70%] ${isUser ? 'items-start' : 'items-end'}`}>
                                    <div className="flex items-center gap-2 mb-1.5 px-1">
                                        <span className="text-sm font-semibold text-neutral-200">
                                            {isUser ? (userName || 'Customer') : pageName}
                                        </span>
                                        {!isUser && (() => {
                                            const badge = getSourceBadge(metadata, msg.role, isFailed);
                                            if (!badge) return null;
                                            const Icon = badge.icon;
                                            return (
                                                <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-neutral-900 border border-neutral-800 ${badge.color}`}>
                                                    <Icon className="w-2.5 h-2.5" />
                                                    {badge.label}
                                                </span>
                                            );
                                        })()}
                                        <span className="text-[11px] font-medium text-neutral-500">
                                            {formatTime(msg.timestamp)}
                                        </span>
                                    </div>

                                    <div className={`rounded-2xl p-3 inline-block max-w-full shadow-sm ${
                                        isUser
                                            ? 'bg-neutral-900 border border-neutral-800 rounded-tl-md'
                                            : isFailed
                                                ? 'bg-rose-500/10 border border-rose-500/20 rounded-tr-md'
                                                : 'bg-emerald-500/10 border border-emerald-500/20 rounded-tr-md'
                                    } ${isPending ? 'opacity-70' : ''}`}>
                                        {/* Media attachments (if any) */}
                                        {(() => {
                                            const attachments = getAttachments(msg);
                                            if (attachments.length > 0) {
                                                return <MediaRenderer attachments={attachments} />;
                                            }
                                            // Old message — no URL in metadata, show a styled placeholder
                                            const placeholderMatch = msg.message.match(/\[📷 image\]|\[🎬 video\]|\[🎤[^\]]*\]|\[📎 file\]|\[📄 PDF\]|\[IMAGE\]|\[VIDEO\]|\[VOICE\]|\[🔊 VOICE\]/);
                                            if (placeholderMatch) {
                                                return (
                                                    <div className="flex items-center gap-2 p-2 rounded-lg bg-black/30 border border-white/[0.05] mb-1">
                                                        <MediaPlaceholderIcon text={placeholderMatch[0]} />
                                                        <span className="text-[11px] text-neutral-500 italic">{placeholderMatch[0]}</span>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        })()}
                                        {/* Text content — strip media placeholders if attachments are rendered separately */}
                                        {(() => {
                                            const attachments = getAttachments(msg);
                                            const hasPlaceholder = /\[📷 image\]|\[🎬 video\]|\[🎤[^\]]*\]|\[📎 file\]|\[📄 PDF\]|\[IMAGE\]|\[VIDEO\]|\[VOICE\]|\[🔊 VOICE\]/.test(msg.message);
                                            const displayText = (attachments.length > 0 || hasPlaceholder) ? stripMediaPlaceholders(msg.message) : msg.message;
                                            if (!displayText) return null;
                                            return (
                                                <p className="text-sm text-neutral-200 whitespace-pre-wrap break-words leading-relaxed">
                                                    {displayText}
                                                </p>
                                            );
                                        })()}
                                    </div>

                                    {isFailed && (
                                        <div className="mt-1 flex items-center gap-1 text-[11px] text-rose-400 px-1">
                                            <Clock className="w-3 h-3" />
                                            <span>{(metadata as { errorMsg?: string } | null)?.errorMsg || 'Not delivered — check the connection and resend'}</span>
                                        </div>
                                    )}

                                    <div className={`mt-2 flex flex-wrap gap-2 items-center ${isUser ? 'justify-start' : 'justify-end'}`}>
                                        {isUser && msg.sentiment && (
                                            <div className={`flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-md bg-neutral-900 border border-neutral-800 ${getSentimentColor(msg.sentiment)}`}>
                                                <Brain className="w-3 h-3" />
                                                <span>Sentiment: <strong>{msg.sentiment}</strong></span>
                                            </div>
                                        )}

                                        {isUser && metadata?.intent && (
                                            <div className="flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-md bg-neutral-900 border border-neutral-800 text-neutral-400">
                                                <Target className="w-3 h-3" />
                                                <span>Intent: <strong>{metadata.intent}</strong></span>
                                            </div>
                                        )}

                                        {!isUser && toolsList.length > 0 && (
                                            <ActionDropdown title="tool" items={toolsList} icon={Zap} colorTheme="emerald" align="right" />
                                        )}

                                        {!isUser && skillsList.length > 0 && (
                                            <ActionDropdown title="skill" items={skillsList} icon={Blocks} colorTheme="purple" align="right" />
                                        )}
                                    </div>
                                </div>

                                {!isUser && (
                                    <div className="w-8 h-8 rounded-full flex-shrink-0 overflow-hidden bg-emerald-500/10 border border-emerald-500/20 shadow-sm flex items-center justify-center mt-6">
                                        {pageAvatar ? (
                                            <img src={pageAvatar} alt={pageName} className="w-full h-full object-cover" />
                                        ) : (
                                            <Brain className="w-4 h-4 text-emerald-500" />
                                        )}
                                    </div>
                                )}
                            </motion.div>
                        </div>
                    );
                })}

                {approvals.length > 0 && (
                    <div className="mt-8 pt-6 border-t border-neutral-800/50 max-w-4xl mx-auto w-full">
                        <h4 className="text-sm font-medium text-neutral-400 mb-4 flex items-center gap-2">
                            <Clock className="w-4 h-4" />
                            Pending Approvals
                        </h4>
                        <div className="space-y-3">
                            {approvals.map((approval) => (
                                <div key={approval.id} className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
                                    <div className="flex items-center gap-2 text-sm text-neutral-200 font-medium mb-1">
                                        <CheckCircle className="w-4 h-4 text-emerald-500" />
                                        <span>AI requested to use <strong className="text-emerald-400">{approval.tool_name}</strong></span>
                                    </div>
                                    <p className="text-sm text-neutral-500 mb-2">{approval.ai_reason}</p>
                                    <div className="text-[11px] font-medium text-neutral-600">{formatTime(approval.created_at)}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Typing indicator bubble — above bottomRef so it's included in auto-scroll area */}
                <AnimatePresence>
                    {isTyping && (
                    <motion.div
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                        className="flex gap-3 max-w-4xl mx-auto w-full justify-end px-4 sm:px-6 pb-2"
                    >
                        <div className="flex flex-col items-end">
                            <div className="rounded-2xl rounded-tr-md bg-emerald-500/10 border border-emerald-500/20 p-3 shadow-sm">
                                <div className="flex items-center gap-1">
                                    {[0, 1, 2].map((i) => (
                                        <motion.span
                                            key={i}
                                            className="w-2 h-2 rounded-full bg-emerald-400"
                                            animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }}
                                            transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="w-8 h-8 rounded-full flex-shrink-0 overflow-hidden bg-emerald-500/10 border border-emerald-500/20 shadow-sm flex items-center justify-center mt-6">
                            {pageAvatar ? (
                                <img src={pageAvatar} alt={pageName} className="w-full h-full object-cover" />
                            ) : (
                                <Brain className="w-4 h-4 text-emerald-500" />
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

                <div ref={bottomRef} className="h-1" />
            </div>

            <AnimatePresence>
                {showJumpButton && (
                    <motion.button
                        initial={{ opacity: 0, y: 10, scale: 0.8 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.8 }}
                        transition={{ duration: 0.2 }}
                        onClick={scrollToBottom}
                        className="sticky bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-lg backdrop-blur-sm hover:bg-emerald-500/30 transition-colors text-xs font-semibold"
                    >
                        <ArrowDown className="w-3.5 h-3.5" />
                        Jump to latest
                    </motion.button>
                )}
            </AnimatePresence>
        </div>
    );
}
