/**
 * UrgenceCard — a single urgence ticket in the Owner Inbox.
 * Active: shows customer info, title, summary, reply box (Send + Resolve).
 * Resolved: shows the owner's reply and resolution time.
 *
 * Follows the same design language as GapCard but with a red/amber urgency accent.
 */

import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
    AlertTriangle, Send, Phone, Mail, Clock, CheckCheck, Ban, User,
    ChevronDown, ChevronUp, Copy, ArrowUpRight,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import { AutoTextarea } from '@/pages/dashboard/sections/knowledge-base/components/AutoTextarea';
import type { UrgenceTicket } from '@/supabase/types';
import { initials, timeAgo, durationBetween } from '../utils/format';

const URGENCE_ACCENT = '#ef4444'; // red-500
const URGENCE_BG = 'rgba(239, 68, 68, 0.08)';

interface UrgenceCardProps {
    ticket: UrgenceTicket;
    onReply: (ticketId: string, reply: string) => Promise<boolean>;
    onResolve: (ticketId: string) => Promise<boolean>;
    onSetBlacklist?: (ticketId: string, blacklisted: boolean, durationMinutes?: number) => Promise<boolean>;
    isHighlighted?: boolean;
    onHighlightClear?: () => void;
}

export function UrgenceCard({ ticket, onReply, onResolve, onSetBlacklist, isHighlighted, onHighlightClear }: UrgenceCardProps) {
    const [reply, setReply] = useState('');
    const [busy, setBusy] = useState(false);
    const [busyAction, setBusyAction] = useState<'reply' | 'resolve' | 'blacklist' | null>(null);
    const [excerptExpanded, setExcerptExpanded] = useState(false);
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const isActive = ticket.status !== 'resolved';
    const cardRef = useRef<HTMLDivElement>(null);

    // Scroll into view + pulse when highlighted (deep-linked from notification/email)
    useEffect(() => {
        if (isHighlighted && cardRef.current) {
            cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
            // Auto-clear highlight after 4s so the glow doesn't persist forever
            const timer = setTimeout(() => onHighlightClear?.(), 4000);
            return () => clearTimeout(timer);
        }
    }, [isHighlighted, onHighlightClear]);

    const copyToClipboard = (text: string, field: string) => {
        navigator.clipboard.writeText(text).then(() => {
            setCopiedField(field);
            setTimeout(() => setCopiedField(null), 1500);
        }).catch(() => {});
    };

    const handleReply = async () => {
        if (!reply.trim() || busy) return;
        setBusy(true); setBusyAction('reply');
        const ok = await onReply(ticket.id, reply.trim());
        if (ok) setReply('');
        setBusy(false); setBusyAction(null);
    };

    const handleResolve = async () => {
        if (busy) return;
        setBusy(true); setBusyAction('resolve');
        await onResolve(ticket.id);
        setBusy(false); setBusyAction(null);
    };

    const handleBlacklistToggle = async () => {
        if (!onSetBlacklist || busy) return;
        setBusy(true); setBusyAction('blacklist');
        await onSetBlacklist(ticket.id, !ticket.is_blacklisted, ticket.mute_duration_minutes ?? undefined);
        setBusy(false); setBusyAction(null);
    };

    return (
        <motion.div
            ref={cardRef}
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className={cn(
                'rounded-2xl border overflow-hidden transition-all duration-500',
                isActive
                    ? 'border-red-500/20 bg-gradient-to-br from-[#1a0a0a] to-[#0d0707]'
                    : 'border-white/[0.06] bg-gradient-to-br from-[#111] to-[#0a0a0a]',
                isHighlighted && 'ring-2 ring-red-500/60 shadow-[0_0_40px_rgba(239,68,68,0.3)] border-red-500/40',
            )}
        >
            {/* ── Header: customer info + urgency badge ── */}
            <div className="flex items-start gap-3 p-4 border-b border-white/[0.04]">
                <div className="relative shrink-0">
                    {ticket.customer_avatar_url ? (
                        <img
                            src={ticket.customer_avatar_url}
                            alt={ticket.customer_name || 'Customer'}
                            className="w-10 h-10 rounded-full object-cover"
                        />
                    ) : (
                        <div
                            className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-black"
                            style={{ backgroundColor: URGENCE_BG, color: URGENCE_ACCENT }}
                        >
                            {initials(ticket.customer_name)}
                        </div>
                    )}
                    {isActive && (
                        <span
                            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#0d0707] animate-pulse"
                            style={{ backgroundColor: URGENCE_ACCENT }}
                        />
                    )}
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-neutral-100 truncate">
                            {ticket.customer_name || ticket.customer_psid}
                        </h4>
                        {isActive && (
                            <span
                                className="shrink-0 inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider"
                                style={{ backgroundColor: URGENCE_BG, color: URGENCE_ACCENT }}
                            >
                                <AlertTriangle className="w-2.5 h-2.5" />
                                {ticket.priority || 'high'}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-[10px] text-neutral-500 flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" />
                            {timeAgo(ticket.created_at)}
                        </span>
                        {ticket.requested_when === 'scheduled' && (
                            <span className="text-[10px] text-amber-400 font-semibold">
                                Scheduled
                            </span>
                        )}
                        <a
                            href={`/dashboard/insights/facebook/inbox/${ticket.customer_psid}`}
                            onClick={(e) => {
                                e.preventDefault();
                                window.history.pushState({}, '', `/dashboard/insights/facebook/inbox/${ticket.customer_psid}`);
                                window.dispatchEvent(new PopStateEvent('popstate'));
                            }}
                            className="inline-flex items-center gap-0.5 text-[9px] font-bold text-red-400/70 hover:text-red-400 transition-colors"
                        >
                            <ArrowUpRight className="w-2.5 h-2.5" />
                            Open chat
                        </a>
                        <Tooltip text="Open conversation in Live Inbox"><span className="sr-only">Open</span></Tooltip>
                    </div>
                </div>
            </div>

            {/* ── Body: title + summary + reason ── */}
            <div className="p-4 space-y-3">
                <div>
                    <p className="text-[10px] font-black text-neutral-500 uppercase tracking-widest mb-1">Title</p>
                    <p className="text-sm font-semibold text-neutral-100">{ticket.title}</p>
                </div>

                <div>
                    <p className="text-[10px] font-black text-neutral-500 uppercase tracking-widest mb-1">Summary</p>
                    <p className="text-[12px] text-neutral-300 leading-relaxed">{ticket.summary}</p>
                </div>

                {ticket.conversation_excerpt && (
                    <div className="p-2.5 rounded-lg bg-black/30 border border-white/[0.03]">
                        <div className="flex items-center justify-between mb-1">
                            <p className="text-[10px] font-black text-neutral-600 uppercase tracking-widest">Excerpt</p>
                            <button
                                onClick={() => setExcerptExpanded(v => !v)}
                                className="text-[9px] font-bold text-neutral-500 hover:text-neutral-300 transition-colors inline-flex items-center gap-0.5"
                            >
                                {excerptExpanded ? 'Less' : 'More'}
                                {excerptExpanded
                                    ? <ChevronUp className="w-2.5 h-2.5" />
                                    : <ChevronDown className="w-2.5 h-2.5" />}
                            </button>
                        </div>
                        <p className={cn(
                            'text-[11px] text-neutral-400 leading-relaxed italic',
                            !excerptExpanded && 'line-clamp-3',
                        )}>
                            "{ticket.conversation_excerpt}"
                        </p>
                    </div>
                )}

                {/* Contact info — tap to copy */}
                {(ticket.customer_phone || ticket.customer_email) && (
                    <div className="flex flex-wrap gap-2">
                        {ticket.customer_phone && (
                            <button
                                onClick={() => copyToClipboard(ticket.customer_phone!, 'phone')}
                                className="group group/phone relative inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors cursor-pointer"
                            >
                                <Phone className="w-2.5 h-2.5" />
                                {copiedField === 'phone' ? 'Copied!' : ticket.customer_phone}
                                <Copy className="w-2 h-2 opacity-50" />
                                <span className="kb-tooltip kb-tooltip-bottom">
                                    {copiedField === 'phone' ? 'Copied!' : 'Click to copy'}
                                </span>
                            </button>
                        )}
                        {ticket.customer_email && (
                            <button
                                onClick={() => copyToClipboard(ticket.customer_email!, 'email')}
                                className="group group/email relative inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors cursor-pointer"
                            >
                                <Mail className="w-2.5 h-2.5" />
                                {copiedField === 'email' ? 'Copied!' : ticket.customer_email}
                                <Copy className="w-2 h-2 opacity-50" />
                                <span className="kb-tooltip kb-tooltip-bottom">
                                    {copiedField === 'email' ? 'Copied!' : 'Click to copy'}
                                </span>
                            </button>
                        )}
                    </div>
                )}

                {/* Blacklist badge */}
                {ticket.is_blacklisted && (
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-red-400">
                        <Ban className="w-3 h-3" />
                        Customer muted
                        {ticket.mute_duration_minutes && ` for ${ticket.mute_duration_minutes}m`}
                    </div>
                )}
            </div>

            {/* ── Footer: actions ── */}
            {isActive ? (
                <div className="p-4 border-t border-white/[0.04] space-y-3">
                    <AutoTextarea
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                        placeholder="Type your reply to the customer... (AI will rephrase it in their language)"
                        minRows={3}
                        maxRows={12}
                        disabled={busy}
                        className="w-full px-3 py-2.5 bg-black/40 border border-white/5 rounded-xl text-[12px] text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-red-500/30 resize-none transition-all"
                    />
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleReply}
                            disabled={!reply.trim() || busy}
                            className={cn(
                                'flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-bold transition-all',
                                reply.trim() && !busy
                                    ? 'text-white hover:opacity-90'
                                    : 'text-neutral-600 bg-white/[0.03] cursor-not-allowed',
                            )}
                            style={reply.trim() && !busy ? { backgroundColor: URGENCE_ACCENT } : undefined}
                        >
                            <Send className="w-3 h-3" />
                            {busyAction === 'reply' ? 'Sending...' : 'Send Reply'}
                        </button>
                        <button
                            onClick={handleResolve}
                            disabled={busy}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-bold text-neutral-400 bg-white/[0.03] hover:bg-white/[0.06] hover:text-neutral-200 transition-all"
                        >
                            <CheckCheck className="w-3 h-3" />
                            {busyAction === 'resolve' ? '...' : 'Resolve'}
                        </button>
                        {onSetBlacklist && (
                            <button
                                onClick={handleBlacklistToggle}
                                disabled={busy}
                                className={cn(
                                    'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-bold transition-all',
                                    ticket.is_blacklisted
                                        ? 'text-red-400 bg-red-500/10 hover:bg-red-500/20'
                                        : 'text-neutral-400 bg-white/[0.03] hover:bg-white/[0.06] hover:text-neutral-200',
                                )}
                            >
                                <Ban className="w-3 h-3" />
                                {busyAction === 'blacklist' ? '...' : ticket.is_blacklisted ? 'Unmute' : 'Mute'}
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                /* Resolved state */
                <div className="p-4 border-t border-white/[0.04] space-y-2">
                    {ticket.owner_reply && (
                        <div>
                            <p className="text-[10px] font-black text-neutral-500 uppercase tracking-widest mb-1">Owner Reply</p>
                            <p className="text-[12px] text-neutral-300 leading-relaxed italic">
                                "{ticket.owner_reply.slice(0, 200)}{ticket.owner_reply.length > 200 ? '...' : ''}"
                            </p>
                        </div>
                    )}
                    {ticket.resolved_at && (
                        <div className="flex items-center gap-1.5 text-[10px] text-neutral-500">
                            <CheckCheck className="w-3 h-3 text-green-500" />
                            Resolved {timeAgo(ticket.resolved_at)}
                            {` in ${durationBetween(ticket.created_at, ticket.resolved_at)}`}
                        </div>
                    )}
                </div>
            )}
        </motion.div>
    );
}
