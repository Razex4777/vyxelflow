/**
 * Owner Inbox — top-level section (split-panel redesign)
 * ─────────────────────────────────────────────────────────────────────────
 * Three queues in one inbox:
 *   1. Questions  — knowledge gaps the AI couldn't answer (Pending / Resolved / All)
 *   2. Urgence    — escalated conversations needing human takeover (Active / Resolved / All)
 *   3. Safety     — access control & blacklisted users
 *
 * Split-panel layout: compact queue list (left, 340px) + detail panel (right, flex-1).
 * URL-driven: ?tab=questions&gap={gapId} | ?tab=urgence&urgence={ticketId} | ?tab=safety
 *
 * Razex Xelite — Orbitron titles, solid bg-[#1a1b23], #c5f04a accent, no glassmorphism.
 */

import { useMemo, useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Inbox, Loader2, Sparkles, BrainCircuit, AlertTriangle,
    Siren, Shield, Search, ArrowLeft, ChevronRight, Trash2, Check,
} from 'lucide-react';
import { usePage } from '@/global/contexts/PageContext';
import { useToast } from '@/global/contexts/ToastContext';
import { cn } from '@/utils/cn';
import { useOwnerInbox } from '@/hooks/useOwnerInbox';
import { useUrgenceTickets } from '@/hooks/useUrgenceTickets';
import { ownerInboxService, type GapFilter } from '@/supabase/owner_inbox';
import { autoLearnService } from '@/supabase/auto_learn';
import { urgenceTicketService } from '@/supabase/urgence_tickets';
import type { KnowledgeGap, UrgenceTicket, UrgenceTicketFilter } from '@/supabase/types';
import { buildOwnerInboxSeed, OWNER_INBOX_SEED_KEY } from '@/pages/dashboard/dashboard_agent/context/owner-inbox-seed';
import { blacklistedUsersService } from '@/supabase';
import { QueueListItem, GapDetail, UrgenceDetail, SafetyPanel } from './components';
import type { QueueItemData } from './components';

const ACCENT = '#c5f04a';
const URGENCE_ACCENT = '#ef4444';

type SectionId = 'questions' | 'urgence' | 'safety';

const SECTION_TABS: { id: SectionId; label: string; icon: typeof BrainCircuit; color: string }[] = [
    { id: 'questions', label: 'Questions', icon: BrainCircuit, color: ACCENT },
    { id: 'urgence', label: 'Urgence', icon: Siren, color: URGENCE_ACCENT },
    { id: 'safety', label: 'Safety', icon: Shield, color: URGENCE_ACCENT },
];

const GAP_FILTERS: { id: GapFilter; label: string }[] = [
    { id: 'pending', label: 'Pending' },
    { id: 'resolved', label: 'Resolved' },
    { id: 'all', label: 'All' },
];

const URGENCE_FILTERS: { id: UrgenceTicketFilter; label: string }[] = [
    { id: 'active', label: 'Active' },
    { id: 'resolved', label: 'Resolved' },
    { id: 'all', label: 'All' },
];

// ── Helpers: normalize data to QueueItemData ──
function gapToQueueItem(gap: KnowledgeGap): QueueItemData {
    return {
        id: gap.id,
        customerName: gap.customer_name,
        customerAvatarUrl: gap.customer_avatar_url,
        title: gap.question,
        timestamp: gap.asked_at,
        isActive: gap.status === 'pending',
        followUpCount: gap.follow_up_count,
        isAutoLearn: gap.source === 'auto_learn',
    };
}

function ticketToQueueItem(ticket: UrgenceTicket): QueueItemData {
    return {
        id: ticket.id,
        customerName: ticket.customer_name,
        customerAvatarUrl: ticket.customer_avatar_url,
        title: ticket.title,
        timestamp: ticket.created_at,
        isActive: ticket.status !== 'resolved',
        isBlacklisted: ticket.is_blacklisted,
    };
}

export default function OwnerInbox() {
    const { selectedPageId } = usePage();
    const { success, error: toastError } = useToast();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();


    // ── URL-driven tab + selection ──
    const urlTab = (searchParams.get('tab') as SectionId) || 'questions';
    const highlightGapId = searchParams.get('gap');
    const highlightUrgenceId = searchParams.get('urgence');

    const [section, setSection] = useState<SectionId>(urlTab);
    const [gapFilter, setGapFilter] = useState<GapFilter>('pending');
    const [urgenceFilter, setUrgenceFilter] = useState<UrgenceTicketFilter>('active');
    const [searchQuery, setSearchQuery] = useState('');

    // Selected item in the detail panel
    const [selectedGapId, setSelectedGapId] = useState<string | null>(highlightGapId);
    const [selectedUrgenceId, setSelectedUrgenceId] = useState<string | null>(highlightUrgenceId);

    // Mobile: track whether we're showing detail or list
    const [mobileShowDetail, setMobileShowDetail] = useState(false);

    // "Clear resolved" in-flight + confirm-armed states.
    const [clearing, setClearing] = useState(false);
    const [clearArmed, setClearArmed] = useState(false);

    // Whether Auto Learn is allowed to use resolved answers as a learning source.
    // Backed by auto_learn_settings.sources.owner_answers — the same toggle the
    // evidence harvester reads, surfaced here where the owner sees the answers.
    const [learnFromResolved, setLearnFromResolved] = useState(true);
    const [learnToggleSaving, setLearnToggleSaving] = useState(false);

    // Sync section if URL changes (e.g. user clicks a notification while already on the page)
    useEffect(() => {
        if (urlTab && urlTab !== section) setSection(urlTab);
    }, [urlTab]); // eslint-disable-line react-hooks/exhaustive-deps

    // Sync selection from URL highlights — also open the detail panel on mobile
    useEffect(() => {
        if (highlightGapId) {
            setSelectedGapId(highlightGapId);
            setMobileShowDetail(true);
        }
        if (highlightUrgenceId) {
            setSelectedUrgenceId(highlightUrgenceId);
            setMobileShowDetail(true);
        }
    }, [highlightGapId, highlightUrgenceId]);

    // ── Data hooks ──
    // Always fetch both so the section badges stay live even when not active
    const { gaps, slaMinutes, isLoading: gapLoading, refetch } = useOwnerInbox(selectedPageId, gapFilter);
    const { tickets: urgenceTickets, isLoading: urgenceLoading, refetch: refetchUrgence } = useUrgenceTickets(
        selectedPageId,
        urgenceFilter,
    );

    // Also fetch active urgence count for the section badge (regardless of current filter)
    const reuseActiveFetch = section === 'urgence' && urgenceFilter === 'active';
    const { tickets: activeUrgenceTickets } = useUrgenceTickets(
        reuseActiveFetch ? null : selectedPageId,
        'active',
    );
    const urgenceActiveCount = reuseActiveFetch
        ? urgenceTickets.length
        : activeUrgenceTickets.length;

    const pendingGapCount = useMemo(
        () => gaps.filter(g => g.status === 'pending').length,
        [gaps],
    );

    const isLoading = section === 'urgence' ? urgenceLoading : gapLoading;

    // Safety blacklist count for header stat chip — fetched on mount and
    // page change, independent of which section is active, so the Blocked
    // StatChip always reflects the latest count.
    const [blacklistCount, setBlacklistCount] = useState(0);
    const refreshBlacklistCount = useCallback(() => {
        if (!selectedPageId) return;
        blacklistedUsersService.getBlacklistedUsers(selectedPageId)
            .then(data => setBlacklistCount(data.length))
            .catch(() => {});
    }, [selectedPageId]);
    useEffect(() => {
        if (!selectedPageId) return;
        refreshBlacklistCount();
    }, [selectedPageId, refreshBlacklistCount]);

    // Load the "learn from resolved" toggle (owner_answers). Absent = enabled.
    useEffect(() => {
        if (!selectedPageId) return;
        let cancelled = false;
        autoLearnService.getSettings(selectedPageId)
            .then(s => { if (!cancelled) setLearnFromResolved(s.sources?.owner_answers !== false); })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [selectedPageId]);

    // Disarm the destructive "clear" action whenever the view changes.
    useEffect(() => { setClearArmed(false); }, [section, gapFilter, selectedPageId]);

    const handleToggleLearnFromResolved = async (next: boolean) => {
        if (!selectedPageId) return;
        setLearnFromResolved(next); // optimistic
        setLearnToggleSaving(true);
        try {
            await autoLearnService.configure(selectedPageId, { sources: { owner_answers: next } });
            success(next ? 'Auto Learn will use your answers' : 'Auto Learn will ignore your answers');
        } catch {
            setLearnFromResolved(!next); // revert
            toastError('Could not save that setting');
        } finally {
            setLearnToggleSaving(false);
        }
    };

    const handleClearResolved = async () => {
        if (!selectedPageId) return;
        // Two-step: first click arms, second click commits (no modal needed).
        if (!clearArmed) { setClearArmed(true); return; }
        setClearing(true);
        try {
            const res = await ownerInboxService.clearResolved(selectedPageId);
            if (res.success) {
                success(`Cleared ${res.deleted ?? 0} resolved question${res.deleted === 1 ? '' : 's'}`);
                setSelectedGapId(null);
                refetch();
            } else {
                toastError(res.error || 'Failed to clear resolved questions');
            }
        } finally {
            setClearing(false);
            setClearArmed(false);
        }
    };

    // ── Queue items for current section ──
    const queueItems = useMemo<QueueItemData[]>(() => {
        if (section === 'urgence') return urgenceTickets.map(ticketToQueueItem);
        if (section === 'questions') return gaps.map(gapToQueueItem);
        return [];
    }, [section, gaps, urgenceTickets]);

    // Filter by search
    const filteredQueueItems = useMemo(() => {
        if (!searchQuery.trim()) return queueItems;
        const q = searchQuery.toLowerCase();
        return queueItems.filter(item =>
            (item.customerName?.toLowerCase().includes(q) || false) ||
            item.title.toLowerCase().includes(q),
        );
    }, [queueItems, searchQuery]);

    // Selected full objects for detail panel
    const selectedGap = useMemo(
        () => gaps.find(g => g.id === selectedGapId) || null,
        [gaps, selectedGapId],
    );
    const selectedUrgence = useMemo(
        () => urgenceTickets.find(t => t.id === selectedUrgenceId) || null,
        [urgenceTickets, selectedUrgenceId],
    );

    // ── Handlers ──
    const switchSection = (id: SectionId) => {
        setSection(id);
        setSearchQuery('');
        setMobileShowDetail(false);
        const params: Record<string, string> = { tab: id };
        if (id === 'questions' && highlightGapId) params.gap = highlightGapId;
        if (id === 'urgence' && highlightUrgenceId) params.urgence = highlightUrgenceId;
        setSearchParams(params, { replace: true });
    };

    const handleSelectGap = (gapId: string) => {
        setSelectedGapId(gapId);
        setMobileShowDetail(true);
        setSearchParams({ tab: 'questions', gap: gapId }, { replace: true });
    };

    const handleSelectUrgence = (ticketId: string) => {
        setSelectedUrgenceId(ticketId);
        setMobileShowDetail(true);
        setSearchParams({ tab: 'urgence', urgence: ticketId }, { replace: true });
    };

    const handleBackToList = () => setMobileShowDetail(false);

    const handleAnswer = async (gapId: string, answer: string, saveToBrain: boolean, category?: string | null, tags?: string[] | null): Promise<boolean> => {
        const res = await ownerInboxService.answerGap(gapId, answer, saveToBrain, category, tags);
        if (res.success) {
            success(res.learned ? 'Answer sent & learned 🧠' : 'Answer delivered to the customer');
            refetch();
            return true;
        }
        toastError(res.error || 'Failed to send the answer');
        return false;
    };

    const handleAskAgent = (gap: KnowledgeGap) => {
        sessionStorage.setItem(OWNER_INBOX_SEED_KEY, JSON.stringify(buildOwnerInboxSeed(gap)));
        navigate('/dashboard/agent');
    };

    // Delete from the GapDetail panel — guarded (a pending customer question
    // must be answered, not deleted).
    const handleDeleteGap = async (gapId: string): Promise<boolean> => {
        const res = await ownerInboxService.deleteGap(gapId, true);
        if (res.success) {
            success('Question deleted');
            setSelectedGapId(prev => (prev === gapId ? null : prev));
            refetch();
            return true;
        }
        toastError(res.error || 'Failed to delete the question');
        return false;
    };

    // Delete from a queue row. The row only offers delete when it's allowed
    // (resolved, or a pending Auto Learn question), so no extra guard here —
    // the animated exit is driven by refetch removing it from the list.
    const handleDeleteOne = async (gapId: string): Promise<void> => {
        const res = await ownerInboxService.deleteGap(gapId, true);
        if (res.success) {
            setSelectedGapId(prev => (prev === gapId ? null : prev));
            refetch();
        } else {
            toastError(res.error || 'Failed to delete the question');
        }
    };

    const handleUrgenceReply = async (ticketId: string, reply: string): Promise<boolean> => {
        const res = await urgenceTicketService.reply(ticketId, reply);
        if (res.success) {
            success('Reply sent to the customer');
            refetchUrgence();
            return true;
        }
        toastError(res.error || 'Failed to send the reply');
        return false;
    };

    const handleUrgenceResolve = async (ticketId: string): Promise<boolean> => {
        const res = await urgenceTicketService.resolve(ticketId);
        if (res.success) {
            success('Ticket resolved — AI is back online');
            refetchUrgence();
            return true;
        }
        toastError(res.error || 'Failed to resolve ticket');
        return false;
    };

    const handleUrgenceBlacklist = async (ticketId: string, blacklisted: boolean, durationMinutes?: number): Promise<boolean> => {
        const res = await urgenceTicketService.setBlacklist(ticketId, blacklisted, durationMinutes);
        if (res.success) {
            success(blacklisted ? 'Customer muted' : 'Customer un-muted');
            refetchUrgence();
            return true;
        }
        toastError(res.error || 'Failed to update blacklist');
        return false;
    };

    const currentAccent = section === 'urgence' ? URGENCE_ACCENT : ACCENT;
    const currentFilter = section === 'questions' ? gapFilter : urgenceFilter;
    const currentFilters = section === 'questions' ? GAP_FILTERS : URGENCE_FILTERS;

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="space-y-4 pb-4 sm:pb-10"
        >
            {/* ── Header ── */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-[#1a1b23] border border-white/[0.06] text-[#c5f04a] shrink-0">
                        <Inbox className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-neutral-100 font-orbitron tracking-wide">Owner Inbox</h1>
                        <p className="text-[12px] text-neutral-500 mt-0.5">
                            Questions, escalations &amp; privacy — all in one place.
                        </p>
                    </div>
                </div>
                {/* Stat chips */}
                <div className="hidden sm:flex items-center gap-2">
                    <StatChip
                        label="Questions"
                        value={pendingGapCount}
                        color={ACCENT}
                        active={section === 'questions'}
                        onClick={() => switchSection('questions')}
                    />
                    <StatChip
                        label="Urgence"
                        value={urgenceActiveCount}
                        color={URGENCE_ACCENT}
                        active={section === 'urgence'}
                        onClick={() => switchSection('urgence')}
                    />
                    <StatChip
                        label="Blocked"
                        value={blacklistCount}
                        color={URGENCE_ACCENT}
                        active={section === 'safety'}
                        onClick={() => switchSection('safety')}
                    />
                </div>
            </div>

            {/* ── Tab bar — 3 sleek pill tabs (full-width on mobile) ── */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#1a1b23] border border-white/[0.06] w-full sm:w-fit">
                {SECTION_TABS.map(tab => {
                    const isActive = section === tab.id;
                    const Icon = tab.icon;
                    const badge = tab.id === 'questions'
                        ? pendingGapCount
                        : tab.id === 'urgence'
                            ? urgenceActiveCount
                            : null;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => switchSection(tab.id)}
                            className={cn(
                                'relative inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-[12px] sm:text-[13px] font-bold transition-colors flex-1 sm:flex-none',
                                isActive ? 'text-[#0a0b0d]' : 'text-neutral-400 hover:text-white',
                            )}
                        >
                            {isActive && (
                                <motion.span
                                    layoutId="inbox-tab-pill"
                                    className="absolute inset-0 rounded-lg"
                                    style={{ backgroundColor: tab.color }}
                                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                                />
                            )}
                            <Icon className="relative w-4 h-4" />
                            <span className="relative">{tab.label}</span>
                            {badge !== null && badge > 0 && (
                                <span
                                    className={cn(
                                        'relative inline-flex items-center justify-center text-[9px] font-black px-1.5 py-0.5 rounded-full min-w-[16px] h-[16px]',
                                        isActive && 'bg-black/20 text-[#0a0b0d]',
                                    )}
                                    style={!isActive ? { backgroundColor: `${tab.color}20`, color: tab.color } : undefined}
                                >
                                    {badge > 99 ? '99+' : badge}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* ── Content ── */}
            {!selectedPageId ? (
                <EmptyState
                    icon={<Inbox className="w-7 h-7" />}
                    title="No page selected"
                    subtitle="Pick a connected page to see its inbox."
                />
            ) : section === 'safety' ? (
                /* Safety tab: full-width detail panel */
                <div
                    className="rounded-2xl border border-white/[0.06] bg-[#1a1b23] overflow-hidden"
                    style={{ minHeight: '600px' }}
                >
                    <SafetyPanel onCountChange={refreshBlacklistCount} />
                </div>
            ) : isLoading ? (
                <div className="flex items-center justify-center py-20 text-neutral-500">
                    <Loader2 className="w-6 h-6 animate-spin" />
                </div>
            ) : (
                /* ── Split-panel layout ──
                   Always rendered (even when the queue is empty) so the detail
                   block stays on screen. An empty filter shows its message
                   INSIDE the left list; the right panel keeps its placeholder,
                   and the filter pills stay reachable so you can switch filters. */
                <motion.div
                    key={section}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                    className="flex gap-3 sm:gap-4"
                    style={{ height: 'calc(100vh - 240px)', minHeight: '420px' }}
                >
                    {/* ── LEFT PANEL: Queue list ── */}
                    <div
                        className={cn(
                            'flex flex-col rounded-2xl border border-white/[0.06] bg-[#1a1b23] overflow-hidden',
                            'w-full lg:w-[340px] lg:shrink-0',
                            mobileShowDetail && 'hidden lg:flex',
                        )}
                    >
                        {/* Search + filters */}
                        <div className="p-3 border-b border-white/[0.04] space-y-2 shrink-0">
                            <div className="relative">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-600" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="Search customer or question..."
                                    className="w-full rounded-lg bg-[#141416] border border-white/[0.05] pl-8 pr-3 py-1.5 text-[12px] text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-white/15 transition-colors"
                                />
                            </div>
                            {/* Filter pills */}
                            <FilterBar
                                filters={currentFilters}
                                current={currentFilter}
                                accent={currentAccent}
                                onSelect={(id) => {
                                    if (section === 'questions') setGapFilter(id as GapFilter);
                                    else setUrgenceFilter(id as UrgenceTicketFilter);
                                }}
                            />

                            {/* Resolved-queue tools: learn toggle + bulk clear */}
                            <AnimatePresence initial={false}>
                                {section === 'questions' && gapFilter !== 'pending' && (
                                    <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }}
                                        transition={{ duration: 0.2, ease: 'easeOut' }}
                                        className="overflow-hidden"
                                    >
                                        <ResolvedTools
                                            learnFromResolved={learnFromResolved}
                                            learnSaving={learnToggleSaving}
                                            onToggleLearn={handleToggleLearnFromResolved}
                                            clearArmed={clearArmed}
                                            clearing={clearing}
                                            onClear={handleClearResolved}
                                            onCancelClear={() => setClearArmed(false)}
                                        />
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Queue items */}
                        <div className="flex-1 overflow-y-auto">
                            {filteredQueueItems.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10 text-neutral-600 text-center px-4">
                                    {searchQuery.trim() ? (
                                        <>
                                            <Search className="w-5 h-5 mb-2 opacity-50" />
                                            <p className="text-[12px]">No matches found</p>
                                        </>
                                    ) : section === 'urgence' ? (
                                        <>
                                            <AlertTriangle className="w-5 h-5 mb-2 opacity-50" />
                                            <p className="text-[12px]">
                                                {urgenceFilter === 'active' ? 'No active tickets' : 'Nothing here yet'}
                                            </p>
                                        </>
                                    ) : gapFilter === 'pending' ? (
                                        <>
                                            <Sparkles className="w-5 h-5 mb-2 opacity-50" style={{ color: ACCENT }} />
                                            <p className="text-[12px] font-semibold text-neutral-400">All caught up</p>
                                            <p className="text-[11px] mt-1 leading-relaxed max-w-[220px]">
                                                Switch to Resolved to see questions you've already answered.
                                            </p>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="w-5 h-5 mb-2 opacity-50" />
                                            <p className="text-[12px]">Nothing here yet</p>
                                        </>
                                    )}
                                </div>
                            ) : (
                                <AnimatePresence initial={false} mode="popLayout">
                                    {filteredQueueItems.map(item => {
                                        const isSelected = section === 'questions'
                                            ? item.id === selectedGapId
                                            : item.id === selectedUrgenceId;
                                        // Questions can be removed per-row: resolved ones freely,
                                        // pending ones only when Auto-Learn-sourced (a real customer
                                        // is waiting on a pending customer question).
                                        const canDelete = section === 'questions'
                                            && (gapFilter !== 'pending' || item.isAutoLearn);
                                        return (
                                            <motion.div
                                                key={item.id}
                                                layout
                                                initial={{ opacity: 0, height: 0 }}
                                                animate={{ opacity: 1, height: 'auto' }}
                                                exit={{ opacity: 0, height: 0, transition: { duration: 0.18 } }}
                                                transition={{ duration: 0.2, ease: 'easeOut' }}
                                            >
                                                <QueueListItem
                                                    item={item}
                                                    isSelected={isSelected}
                                                    accentColor={currentAccent}
                                                    onClick={() => {
                                                        if (section === 'questions') handleSelectGap(item.id);
                                                        else handleSelectUrgence(item.id);
                                                    }}
                                                    onDelete={canDelete ? () => handleDeleteOne(item.id) : undefined}
                                                />
                                            </motion.div>
                                        );
                                    })}
                                </AnimatePresence>
                            )}
                        </div>
                    </div>

                    {/* ── RIGHT PANEL: Detail ── */}
                    <div
                        className={cn(
                            'flex-1 rounded-2xl border border-white/[0.06] bg-[#1a1b23] overflow-hidden',
                            !mobileShowDetail && 'hidden lg:block',
                        )}
                    >
                        {/* Mobile back button */}
                        <button
                            onClick={handleBackToList}
                            className="lg:hidden flex items-center gap-1.5 px-4 py-2.5 text-[12px] font-bold text-neutral-400 hover:text-white border-b border-white/[0.04] w-full"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back to list
                        </button>

                        {section === 'questions' ? (
                            selectedGap ? (
                                <GapDetail
                                    gap={selectedGap}
                                    slaMinutes={slaMinutes}
                                    onAnswer={handleAnswer}
                                    onAskAgent={handleAskAgent}
                                    onDelete={handleDeleteGap}
                                />
                            ) : (
                                <DetailEmptyState
                                    accent={ACCENT}
                                    icon={<BrainCircuit className="w-5 h-5" />}
                                    label="Select a question from the list to view details and answer it."
                                />
                            )
                        ) : section === 'urgence' ? (
                            selectedUrgence ? (
                                <UrgenceDetail
                                    ticket={selectedUrgence}
                                    onReply={handleUrgenceReply}
                                    onResolve={handleUrgenceResolve}
                                    onSetBlacklist={handleUrgenceBlacklist}
                                />
                            ) : (
                                <DetailEmptyState
                                    accent={URGENCE_ACCENT}
                                    icon={<Siren className="w-5 h-5" />}
                                    label="Select an urgent ticket from the list to view details and take action."
                                />
                            )
                        ) : null}
                    </div>
                </motion.div>
            )}
        </motion.div>
    );
}

// ── Filter pills (Pending / Resolved / All) ──
// Shared so the empty state can show them too — otherwise a zero-pending page
// hides the only control that reaches the resolved queue.
function FilterBar({ filters, current, accent, onSelect }: {
    filters: { id: string; label: string }[];
    current: string;
    accent: string;
    onSelect: (id: string) => void;
}) {
    return (
        <div className="flex items-center gap-1">
            {filters.map(f => {
                const isActive = current === f.id;
                return (
                    <button
                        key={f.id}
                        onClick={() => onSelect(f.id)}
                        className={cn(
                            'px-2.5 py-1 rounded-md text-[10px] font-bold transition-all',
                            isActive ? 'text-[#0a0b0d]' : 'text-neutral-500 hover:text-neutral-300 bg-white/[0.03]',
                        )}
                        style={isActive ? { backgroundColor: accent } : undefined}
                    >
                        {f.label}
                    </button>
                );
            })}
        </div>
    );
}

// ── Resolved-queue tools: "learn from these" toggle + bulk clear ──
function ResolvedTools({
    learnFromResolved, learnSaving, onToggleLearn,
    clearArmed, clearing, onClear, onCancelClear,
}: {
    learnFromResolved: boolean;
    learnSaving: boolean;
    onToggleLearn: (next: boolean) => void;
    clearArmed: boolean;
    clearing: boolean;
    onClear: () => void;
    onCancelClear: () => void;
}) {
    return (
        <div className="space-y-2 pt-1">
            {/* Let Auto Learn use resolved answers as a learning source */}
            <button
                type="button"
                disabled={learnSaving}
                onClick={() => onToggleLearn(!learnFromResolved)}
                className="group flex items-start gap-2 w-full text-left disabled:opacity-60"
            >
                <span
                    className={cn(
                        'mt-0.5 w-4 h-4 rounded-[5px] border grid place-items-center shrink-0 transition-colors',
                        learnFromResolved
                            ? 'bg-[#c5f04a] border-[#c5f04a]'
                            : 'border-white/20 group-hover:border-white/40',
                    )}
                >
                    {learnFromResolved && <Check className="w-3 h-3 text-[#0a0b0d]" strokeWidth={3} />}
                </span>
                <span className="text-[10.5px] leading-snug text-neutral-400">
                    Let <span className="text-neutral-200 font-semibold">Auto Learn</span> use these answers as a learning source
                </span>
            </button>

            {/* Bulk clear — two-step arm/commit, no modal */}
            {clearArmed ? (
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        disabled={clearing}
                        onClick={onClear}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-60"
                    >
                        {clearing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                        Delete all
                    </button>
                    <button
                        type="button"
                        disabled={clearing}
                        onClick={onCancelClear}
                        className="px-2.5 py-1 rounded-md text-[10px] font-bold text-neutral-400 hover:text-neutral-200 bg-white/[0.03] transition-colors"
                    >
                        Cancel
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={onClear}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold text-red-400/80 hover:text-red-400 bg-red-500/[0.06] hover:bg-red-500/10 transition-colors"
                >
                    <Trash2 className="w-3 h-3" />
                    Clear resolved
                </button>
            )}
        </div>
    );
}

// ── Stat chip ──
function StatChip({ label, value, color, active, onClick }: {
    label: string;
    value: number | string;
    color: string;
    active: boolean;
    onClick: () => void;
}) {
    return (
        <button
            onClick={onClick}
            className={cn(
                'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-all',
                active ? 'border-white/[0.12]' : 'border-white/[0.06] bg-[#1a1b23] hover:border-white/[0.12]',
            )}
            style={active ? { backgroundColor: `${color}15`, color } : { color: 'rgb(115, 115, 115)' }}
        >
            <span className="font-black">{value}</span>
            <span className="opacity-70">{label}</span>
        </button>
    );
}

// ── Detail empty state (right panel when nothing selected) ──
function DetailEmptyState({ accent, icon, label }: { accent: string; icon: React.ReactNode; label: string }) {
    return (
        <div className="flex flex-col items-center justify-center h-full text-center px-6 py-20">
            <div
                className="w-14 h-14 rounded-2xl grid place-items-center mb-4"
                style={{ backgroundColor: `${accent}10` }}
            >
                <div style={{ color: accent }}>{icon}</div>
            </div>
            <p className="text-[12px] text-neutral-600 max-w-[240px] leading-relaxed">{label}</p>
            <ChevronRight className="w-4 h-4 text-neutral-700 mt-3" />
        </div>
    );
}

// ── Empty state (no data at all) ──
function EmptyState({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
    return (
        <div className="flex flex-col items-center justify-center text-center py-20 px-4">
            <div className="p-4 rounded-2xl bg-[#1a1b23] border border-white/[0.06] text-neutral-500 mb-4">
                {icon}
            </div>
            <h3 className="text-sm font-semibold text-neutral-200">{title}</h3>
            <p className="text-[12px] text-neutral-500 mt-1 max-w-sm">{subtitle}</p>
        </div>
    );
}
