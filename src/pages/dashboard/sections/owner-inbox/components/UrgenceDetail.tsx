/**
 * UrgenceDetail — wide detail panel for a selected UrgenceTicket.
 * Extracted from UrgenceCard but reflowed for the split-panel layout.
 *
 * Razex Xelite — solid bg-[#1a1b23], #ef4444 accent, no glassmorphism.
 */

import { useState } from 'react';
import {
    AlertTriangle, Send, Phone, Mail, Clock, CheckCheck, Ban,
    ChevronDown, ChevronUp, Copy, ArrowUpRight,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import { AutoTextarea } from '@/pages/dashboard/sections/knowledge-base/components/AutoTextarea';
import { useTakeoverSettings } from '@/hooks/useTakeoverSettings';
import type { UrgenceTicket } from '@/supabase/types';
import { initials, timeAgo, durationBetween } from '../utils/format';

const URGENCE_ACCENT = '#ef4444';
const URGENCE_BG = 'rgba(239, 68, 68, 0.08)';

interface UrgenceDetailProps {
    ticket: UrgenceTicket;
    onReply: (ticketId: string, reply: string) => Promise<boolean>;
    onResolve: (ticketId: string) => Promise<boolean>;
    onSetBlacklist?: (ticketId: string, blacklisted: boolean, durationMinutes?: number) => Promise<boolean>;
}

export function UrgenceDetail({ ticket, onReply, onResolve, onSetBlacklist }: UrgenceDetailProps) {
    const [reply, setReply] = useState('');
    const [busy, setBusy] = useState(false);
    const [busyAction, setBusyAction] = useState<'reply' | 'resolve' | 'blacklist' | null>(null);
    const [excerptExpanded, setExcerptExpanded] = useState(false);
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const isActive = ticket.status !== 'resolved';
    const { settings: takeoverSettings, isLoading: isTakeoverSettingsLoading } = useTakeoverSettings(ticket.page_id);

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
        <div className="flex flex-col h-full overflow-y-auto">
            {/* ── Header ── */}
            <div className="flex items-start gap-3 px-5 pt-5 pb-3 border-b border-white/[0.04]">
                <div className="relative shrink-0">
                    {ticket.customer_avatar_url ? (
                        <img
                            src={ticket.customer_avatar_url}
                            alt={ticket.customer_name || 'Customer'}
                            className="w-11 h-11 rounded-full object-cover"
                        />
                    ) : (
                        <div
                            className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-black"
                            style={{ backgroundColor: URGENCE_BG, color: URGENCE_ACCENT }}
                        >
                            {initials(ticket.customer_name)}
                        </div>
                    )}
                    {isActive && (
                        <span
                            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#0a0b0d] animate-pulse"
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
                        <Tooltip text="Open conversation in Live Inbox">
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
                        </Tooltip>
                    </div>
                </div>
            </div>

            {/* ── Body ── */}
            <div className="px-5 py-4 space-y-3 flex-1">
                <TakeoverStatusPanel
                    ticket={ticket}
                    settings={takeoverSettings}
                    isLoading={isTakeoverSettingsLoading}
                />

                {ticket.conversation_excerpt && (
                    <div className="p-2.5 rounded-lg bg-[#141416] border border-white/[0.05]">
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

                {/* Resolved state — owner reply + resolution time */}
                {!isActive && (
                    <div className="space-y-2">
                        {ticket.owner_reply && (
                            <div>
                                <p className="text-[10px] font-black text-neutral-500 uppercase tracking-widest mb-1">Owner Reply</p>
                                <p className="text-[12px] text-neutral-300 leading-relaxed italic">
                                    "{ticket.owner_reply.slice(0, 300)}{ticket.owner_reply.length > 300 ? '...' : ''}"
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
            </div>

            {/* ── Footer: actions (active only) ── */}
            {isActive && (
                <div className="px-5 py-4 border-t border-white/[0.04] space-y-3 bg-[#141416]">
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
            )}
        </div>
    );
}

function TakeoverStatusPanel({
    ticket,
    settings,
    isLoading,
}: {
    ticket: UrgenceTicket;
    settings: ReturnType<typeof useTakeoverSettings>['settings'];
    isLoading: boolean;
}) {
    const isManualInboxTakeover = isManualInboxTicket(ticket);
    const hasDifferentSummary = ticket.summary && ticket.summary !== ticket.title;
    const hasDifferentReason = ticket.reason && ticket.reason !== ticket.title && ticket.reason !== ticket.summary;

    if (!isManualInboxTakeover) {
        return (
            <section className="rounded-xl border border-white/[0.06] bg-[#15161b] p-4 space-y-2.5">
                <p className="text-[10px] font-black text-neutral-500 uppercase tracking-[0.16em]">Why this needs attention</p>
                <p className="text-sm font-semibold text-neutral-100">{ticket.title}</p>
                {hasDifferentSummary && <p className="text-[12px] leading-relaxed text-neutral-400">{ticket.summary}</p>}
                {hasDifferentReason && <p className="text-[11px] leading-relaxed text-neutral-500">{ticket.reason}</p>}
            </section>
        );
    }

    const inactivityRule = getInactivityRule(settings, isLoading);
    const customerMessageRule = getCustomerMessageRule(settings, isLoading);
    const proactiveRule = getProactiveRule(settings, isLoading);

    return (
        <section className="overflow-hidden rounded-xl border border-red-400/[0.16] bg-[#1a171b]">
            <div className="flex items-start gap-3 border-b border-red-400/[0.12] bg-red-500/[0.055] px-4 py-3.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-300">
                    <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-[0.16em] text-red-300/70">Conversation state</p>
                    <h5 className="mt-0.5 text-sm font-bold text-neutral-100">Manual takeover active</h5>
                    <p className="mt-1 text-[12px] leading-relaxed text-neutral-400">
                        A teammate replied in Live Inbox, so the AI is paused for this conversation.
                    </p>
                </div>
            </div>

            <div className="grid divide-y divide-white/[0.05] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                <ResumeRule label="Inactivity" value={inactivityRule} />
                <ResumeRule label="Customer follow-up" value={customerMessageRule} />
            </div>

            <div className="border-t border-white/[0.05] px-4 py-3 text-[11px] leading-relaxed text-neutral-500">
                {proactiveRule}
            </div>
        </section>
    );
}

function ResumeRule({ label, value }: { label: string; value: string }) {
    return (
        <div className="px-4 py-3">
            <p className="text-[9px] font-black uppercase tracking-[0.16em] text-neutral-600">{label}</p>
            <p className="mt-1 text-[12px] font-medium leading-relaxed text-neutral-300">{value}</p>
        </div>
    );
}

function isManualInboxTicket(ticket: UrgenceTicket): boolean {
    const eventText = `${ticket.title} ${ticket.summary} ${ticket.reason}`.toLowerCase();
    return eventText.includes('human agent replied manually from inbox');
}

function getInactivityRule(
    settings: ReturnType<typeof useTakeoverSettings>['settings'],
    isLoading: boolean,
): string {
    if (isLoading) return 'Checking the page rule…';
    if (!settings.humanTakeoverEnabled) return 'Automatic takeover is disabled for this page.';
    if (settings.resumeTimeoutMinutes <= 0) return 'No inactivity timer is set.';
    return `The AI can resume after ${settings.resumeTimeoutMinutes} minute${settings.resumeTimeoutMinutes === 1 ? '' : 's'} without a human reply.`;
}

function getCustomerMessageRule(
    settings: ReturnType<typeof useTakeoverSettings>['settings'],
    isLoading: boolean,
): string {
    if (isLoading) return 'Checking the page rule…';
    if (!settings.humanTakeoverEnabled || settings.maxUnattendedMessages <= 0) return 'Customer follow-ups will not auto-resume the AI.';
    const count = settings.maxUnattendedMessages;
    return `The AI can resume after ${count} unanswered customer message${count === 1 ? '' : 's'}.`;
}

function getProactiveRule(
    settings: ReturnType<typeof useTakeoverSettings>['settings'],
    isLoading: boolean,
): string {
    if (isLoading) return 'Loading whether the AI may proactively answer a waiting customer…';
    if (!settings.humanTakeoverEnabled) return 'Human takeover is disabled, so this conversation is not held by the auto-resume rules.';
    if (!settings.proactiveResume || settings.resumeTimeoutMinutes <= 0) return 'The AI resumes when the customer sends another message; it will not proactively send a reply.';
    return 'Proactive resume is on. A worker checks every 2 minutes and can answer a customer who is still waiting after the inactivity window.';
}
