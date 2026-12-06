/**
 * Knowledge Base — top-level dashboard section
 * ─────────────────────────────────────────────────────────────────────────
 * The owner's full control panel for the AI brain. Every Q&A the AI knows is
 * listed here. The owner can add, edit, delete, pause, and categorize entries.
 *
 * Only entries with is_active=true get injected into the live AI's system
 * prompt (the "LEARNED ANSWERS" block). Pausing an entry removes it from the
 * brain without deleting it.
 *
 * Razex Xelite — responsive (2-col desktop → stacked mobile), on-brand #c5f04a.
 */

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Brain, Plus, Loader2, Search, X, Sparkles, Tag, Filter,
    FolderPlus, ScanLine, RotateCcw, Zap, HelpCircle,
} from 'lucide-react';
import { usePage } from '@/global/contexts/PageContext';
import { useToast } from '@/global/contexts/ToastContext';
import { cn } from '@/utils/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import { knowledgeBaseService, knowledgeCategoryService, scanSuggestionService, type KbFilter } from '@/supabase/knowledge_base';
import type { ScanQuestion } from '@/supabase/knowledge_base';
import { autoLearnService } from '@/supabase/auto_learn';
import { usePlanLimits } from '@/services/billing/hooks/usePlanLimits';
import { supabase } from '@/supabase/core/client';
import type { KnowledgeBaseEntry, KnowledgeCategory } from '@/supabase/types';
import {
    KnowledgeCard, EmptyState,
    AddEntryModal, CategoryManagerModal, ScanSuggestionsModal, AutoLearnDrawer,
    PendingQuestionsDrawer, ReceiptDrawer,
    ACCENT, normalizeCategoryName, requestScanQuestions, requestScanGenerate,
    type KbSuggestion, type ScanStats,
} from './components';
import { useOwnerInboxBadge } from '@/hooks/useOwnerInboxBadge';
import { explainWithAgent } from '@/pages/dashboard/dashboard_agent/context/kb-explain-bridge';

/** List filter — KbFilter plus the Auto Learn review lane. */
type ViewFilter = KbFilter | 'review';

const TABS: { id: KbFilter; label: string }[] = [
    { id: 'active', label: 'Active' },
    { id: 'inactive', label: 'Paused' },
    { id: 'all', label: 'All' },
];

/**
 * Canonical form of a question, used as the dedup key so the same fact never
 * gets stored twice. Mirrors the worker's normalizeQuestion (Latin + Arabic
 * punctuation) so both submit paths agree on what "the same card" means.
 */
const normalizeQuestion = (q: string): string =>
    (q || '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/^[\s?!.,:;؟،؛…"'«»]+|[\s?!.,:;؟،؛…"'«»]+$/g, '')
        .trim();

export default function KnowledgeBase() {
    const { selectedPageId } = usePage();
    const { success, error: toastError } = useToast();
    const { planName } = usePlanLimits();

    const [entries, setEntries] = useState<KnowledgeBaseEntry[]>([]);
    const [filter, setFilter] = useState<ViewFilter>('active');
    const [showAutoLearn, setShowAutoLearn] = useState(false);
    const [showQuestions, setShowQuestions] = useState(false);
    /**
     * Card whose Learning Receipt is open ("Why did Auto Learn believe this?").
     * Stored as an ID, not a snapshot: `entries` is refreshed by realtime and by
     * approve/toggle/update, and a captured object would keep rendering the state
     * the card had when it was clicked — the drawer would still say "waiting for
     * review" after the card went live. Deriving it keeps the drawer truthful and
     * makes it close by itself when the entry is deleted.
     */
    const [receiptEntryId, setReceiptEntryId] = useState<string | null>(null);
    // Live pending Owner-Inbox question count (realtime-driven) for the badge.
    const pendingQuestionCount = useOwnerInboxBadge(selectedPageId);
    const [search, setSearch] = useState('');
    const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
    const [categories, setCategories] = useState<string[]>([]);
    const [persistentCategories, setPersistentCategories] = useState<KnowledgeCategory[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showAdd, setShowAdd] = useState(false);
    const [showCatManager, setShowCatManager] = useState(false);
    const [showScan, setShowScan] = useState(false);
    const [scanning, setScanning] = useState(false);
    const [scanStep, setScanStep] = useState<'questions' | 'suggestions'>('questions');
    const [scanQuestions, setScanQuestions] = useState<ScanQuestion[]>([]);
    const [suggestions, setSuggestions] = useState<KbSuggestion[]>([]);
    const [scanStats, setScanStats] = useState<ScanStats | null>(null);
    const [cooldown, setCooldown] = useState(0);
    const [hasDismissed, setHasDismissed] = useState(false);
    const [generating, setGenerating] = useState(false);
    const fetchIdRef = useRef(0);
    // Mirrors `showScan` for reads inside the fetch callback without re-creating it.
    const showScanRef = useRef(false);
    // Debounce timer for realtime-driven refreshes.
    const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => { showScanRef.current = showScan; }, [showScan]);

    const handleScan = async () => {
        if (!selectedPageId || scanning || cooldown > 0) return;
        setScanning(true);
        setShowScan(true);
        setScanStep('questions');
        setScanQuestions([]);
        setSuggestions([]);
        setScanStats(null);
        try {
            // Dismiss any existing scan before starting a new one (inside try so a
            // failure surfaces to the user instead of leaving `scanning` stuck).
            await scanSuggestionService.markStatus(selectedPageId, 'dismissed');
            setHasDismissed(false);
            const result = await requestScanQuestions(selectedPageId);
            if (!result.ok || !result.data) {
                if (result.rateLimited) { setCooldown(result.rateLimited); setShowScan(false); }
                toastError(result.error || 'Scan failed');
                return;
            }
            setScanQuestions(result.data.questions);
            setScanStats(result.data.stats);
            setCooldown(300);
            if (!result.data.questions.length) toastError('No questions generated — try adding more page content');
        } catch (err) {
            toastError('Scan failed — network error');
        } finally {
            setScanning(false);
        }
    };

    const handleGenerate = async (answers: Record<string, string>) => {
        if (!selectedPageId || generating) return;
        setGenerating(true);
        try {
            const result = await requestScanGenerate(selectedPageId, answers);
            if (!result.ok || !result.data) { toastError(result.error || 'Generation failed'); return; }
            setSuggestions(result.data.suggestions);
            setScanStep('suggestions');
            if (!result.data.suggestions.length) toastError('No suggestions generated from your answers');
        } finally {
            setGenerating(false);
        }
    };

    const handleRestoreDismissed = async () => {
        if (!selectedPageId) return;
        const dismissed = await scanSuggestionService.getDismissed(selectedPageId);
        if (!dismissed) return;
        // Restore it: set status back to pending or answered depending on what it has
        if (dismissed.suggestions && dismissed.suggestions.length > 0) {
            setSuggestions(dismissed.suggestions);
            setScanStep('suggestions');
        } else if (dismissed.questions && dismissed.questions.length > 0) {
            setScanQuestions(dismissed.questions);
            setScanStep('questions');
        }
        setScanStats(dismissed.stats);
        setShowScan(true);
        setHasDismissed(false);
        // Mark it back as pending so it persists
        await (supabase as any)
            .from('knowledge_scan_suggestions')
            .update({ status: 'pending', updated_at: new Date().toISOString() })
            .eq('id', dismissed.id);
    };

    const handleSaveSuggestions = async (toSave: KbSuggestion[]): Promise<number> => {
        if (!selectedPageId) return 0;
        // Dedup guard: never store a suggestion whose question already exists in
        // the brain, or a repeat within this same batch — the deterministic
        // "refuse same data" check the owner asked for (AI-level check comes later).
        const seen = new Set(entries.map(e => normalizeQuestion(e.question)));
        let saved = 0;
        let skipped = 0;
        for (const s of toSave) {
            const key = normalizeQuestion(s.question);
            if (!key || seen.has(key)) { skipped++; continue; }
            try {
                const created = await knowledgeBaseService.create(selectedPageId, {
                    question: s.question,
                    answer: s.answer,
                    category: s.category || null,
                    tags: s.tags.length > 0 ? s.tags : null,
                    is_active: true,
                });
                if (created) {
                    saved++;
                    seen.add(key);
                    setEntries(prev => [created, ...prev]);
                }
            } catch (err) { /* skip individual failures */ }
        }
        if (skipped > 0) toastError(`${skipped} skipped — already in your brain`);
        if (saved > 0) {
            // Refresh categories + persistent categories (auto-create may have happened)
            const [cats, persistentCats] = await Promise.all([
                knowledgeBaseService.getCategories(selectedPageId),
                knowledgeCategoryService.list(selectedPageId),
            ]);
            setCategories(cats);
            setPersistentCategories(persistentCats);
            // Mark scan suggestions as saved in DB
            await scanSuggestionService.markStatus(selectedPageId, 'saved');
        }
        return saved;
    };

    const fetchEntries = useCallback(async (opts?: { restoreScan?: boolean; silent?: boolean }) => {
        if (!selectedPageId) { setEntries([]); setIsLoading(false); return; }
        const restoreScan = opts?.restoreScan ?? true;
        const silent = opts?.silent ?? false;
        const myId = ++fetchIdRef.current;
        if (!silent) setIsLoading(true);
        try {
            const [data, cats, persistentCats, latestScan] = await Promise.all([
                knowledgeBaseService.list(selectedPageId, 'all'),
                knowledgeBaseService.getCategories(selectedPageId),
                knowledgeCategoryService.list(selectedPageId),
                scanSuggestionService.getLatest(selectedPageId),
            ]);
            if (myId !== fetchIdRef.current) return;
            setEntries(data);
            setCategories(cats);
            setPersistentCategories(persistentCats);

            // Resume state derived from the SINGLE latest scan row, so a scan the
            // AI finished via the built-in tool (newer "saved" row) never leaves a
            // stale "Resume" behind. Offer Resume only when the latest is dismissed.
            const status = latestScan?.status;
            const isOpen = status === 'pending' || status === 'answered';
            setHasDismissed(status === 'dismissed');

            // Restore an in-progress scan into the modal only on explicit load,
            // and never clobber the modal while the owner is mid-interview.
            if (restoreScan && !showScanRef.current && isOpen && latestScan) {
                if (latestScan.suggestions && latestScan.suggestions.length > 0) {
                    setSuggestions(latestScan.suggestions);
                    setScanStep('suggestions');
                    setShowScan(true);
                } else if (latestScan.questions && latestScan.questions.length > 0) {
                    setScanQuestions(latestScan.questions);
                    setScanStep('questions');
                    setShowScan(true);
                }
                setScanStats(latestScan.stats);
            }

            const cd = await scanSuggestionService.getCooldownRemaining(selectedPageId);
            if (myId !== fetchIdRef.current) return;
            setCooldown(cd);
        } catch (err) {
            console.error('[KB] fetch error:', err);
        } finally {
            if (myId === fetchIdRef.current && !silent) setIsLoading(false);
        }
    }, [selectedPageId]);

    useEffect(() => { fetchEntries(); }, [fetchEntries]);

    // ── Live updates ────────────────────────────────────────────────────
    // Subscribe to the brain + scan lifecycle so the UI reflects the AI's work
    // in real time: new Q&A cards appear as they're saved, answers/suggestions
    // land live, and the Resume state stays truthful — without a manual refresh.
    useEffect(() => {
        if (!selectedPageId) return;
        const scheduleRefresh = () => {
            if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
            refreshTimerRef.current = setTimeout(() => fetchEntries({ restoreScan: false, silent: true }), 350);
        };
        const channel = supabase
            .channel(`kb-live-${selectedPageId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'knowledge_base', filter: `page_id=eq.${selectedPageId}` }, scheduleRefresh)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'knowledge_scan_suggestions', filter: `page_id=eq.${selectedPageId}` }, scheduleRefresh)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'knowledge_categories', filter: `page_id=eq.${selectedPageId}` }, scheduleRefresh)
            .subscribe();
        return () => {
            if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
            supabase.removeChannel(channel);
        };
    }, [selectedPageId, fetchEntries]);

    // Cooldown countdown timer
    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setInterval(() => setCooldown(prev => prev > 0 ? prev - 1 : 0), 1000);
        return () => clearInterval(timer);
    }, [cooldown]);

    // The review lane disappears once its last card is approved/deleted —
    // fall back to Active instead of stranding the owner on "No matches".
    useEffect(() => {
        if (filter === 'review' && entries.length > 0 && !entries.some(e => e.needs_review)) {
            setFilter('active');
        }
    }, [filter, entries]);

    // Union of persistent categories and entry-derived categories for autocomplete
    const allCategoryNames = useMemo(() => {
        const persistent = persistentCategories.map(c => c.name);
        const entry = categories;
        return [...new Set([...persistent, ...entry])].sort();
    }, [persistentCategories, categories]);

    // Filtered + searched view
    const visible = useMemo(() => {
        let result = entries;
        if (filter === 'active') result = result.filter(e => e.is_active);
        else if (filter === 'inactive') result = result.filter(e => !e.is_active);
        else if (filter === 'review') result = result.filter(e => e.needs_review);

        if (categoryFilter) result = result.filter(e => e.category === categoryFilter);

        if (search.trim()) {
            const q = search.toLowerCase();
            result = result.filter(e =>
                e.question.toLowerCase().includes(q) ||
                e.answer.toLowerCase().includes(q) ||
                (e.tags || []).some(t => t.toLowerCase().includes(q)),
            );
        }
        return result;
    }, [entries, filter, search, categoryFilter]);

    const stats = useMemo(() => ({
        total: entries.length,
        active: entries.filter(e => e.is_active).length,
        paused: entries.filter(e => !e.is_active).length,
        review: entries.filter(e => e.needs_review).length,
    }), [entries]);

    /** The open receipt's card, read from the live list so it never goes stale. */
    const receiptEntry = useMemo(
        () => (receiptEntryId ? entries.find(e => e.id === receiptEntryId) ?? null : null),
        [entries, receiptEntryId],
    );

    /**
     * Approve an Auto Learn review-lane card — it goes live immediately.
     * Returns whether it stuck, so callers (the receipt drawer) can keep
     * themselves open for a retry rather than closing over a failed approve.
     */
    const handleApprove = async (id: string): Promise<boolean> => {
        try {
            await autoLearnService.approveEntry(id);
            setEntries(prev => prev.map(e => e.id === id ? { ...e, needs_review: false, is_active: true } : e));
            success('Approved — the AI will use this answer now');
            return true;
        } catch {
            toastError('Failed to approve entry');
            return false;
        }
    };

    // ── Actions ──────────────────────────────────────────────────────────

    const handleToggle = async (id: string, isActive: boolean) => {
        try {
            await knowledgeBaseService.toggleActive(id, isActive);
            setEntries(prev => prev.map(e => e.id === id ? { ...e, is_active: isActive } : e));
            success(isActive ? 'Entry activated — AI will use it now' : 'Entry paused — AI will stop using it');
        } catch (err) {
            toastError('Failed to toggle entry');
        }
    };

    const handleDelete = async (id: string) => {
        try {
            await knowledgeBaseService.delete(id);
            setEntries(prev => prev.filter(e => e.id !== id));
            success('Entry deleted from the brain');
        } catch (err) {
            toastError('Failed to delete entry');
        }
    };

    const handleUpdate = async (id: string, updates: { question: string; answer: string; category: string | null; tags: string[] | null }): Promise<boolean> => {
        try {
            await knowledgeBaseService.update(id, updates);
            setEntries(prev => prev.map(e => e.id === id ? { ...e, ...updates } : e));
            // Auto-create persistent category if a new free-text category was entered
            // (compare case-insensitively so "Hours" and "hours" aren't duplicated)
            if (selectedPageId && updates.category) {
                const target = normalizeCategoryName(updates.category);
                const exists = persistentCategories.some(c => normalizeCategoryName(c.name) === target);
                if (!exists) {
                    await knowledgeCategoryService.create(selectedPageId, updates.category).catch(() => {});
                    const refreshed = await knowledgeCategoryService.list(selectedPageId);
                    setPersistentCategories(refreshed);
                }
            }
            // Refresh entry-derived categories (union with persistent)
            if (selectedPageId) {
                const cats = await knowledgeBaseService.getCategories(selectedPageId);
                setCategories(cats);
            }
            success('Entry updated');
            return true;
        } catch (err) {
            toastError('Failed to update entry');
            return false;
        }
    };

    const handleCreate = async (entry: { question: string; answer: string; category: string; tags: string }) => {
        if (!selectedPageId) return false;
        // Dedup guard: refuse a card whose question already exists in the brain.
        if (entries.some(e => normalizeQuestion(e.question) === normalizeQuestion(entry.question))) {
            toastError('That question is already in your brain — edit the existing card instead');
            return false;
        }
        try {
            const tags = entry.tags.split(',').map(t => t.trim()).filter(Boolean);
            const created = await knowledgeBaseService.create(selectedPageId, {
                question: entry.question,
                answer: entry.answer,
                category: entry.category || null,
                tags: tags.length > 0 ? tags : null,
                is_active: true,
            });
            if (created) {
                setEntries(prev => [created, ...prev]);
                // Auto-create persistent category if a new free-text category was entered
                // (compare case-insensitively so "Hours" and "hours" aren't duplicated)
                if (entry.category) {
                    const target = normalizeCategoryName(entry.category);
                    const exists = persistentCategories.some(c => normalizeCategoryName(c.name) === target);
                    if (!exists) {
                        await knowledgeCategoryService.create(selectedPageId, entry.category).catch(() => {});
                        const refreshed = await knowledgeCategoryService.list(selectedPageId);
                        setPersistentCategories(refreshed);
                    }
                }
                // Refresh entry-derived categories
                const cats = await knowledgeBaseService.getCategories(selectedPageId);
                setCategories(cats);
                success('Added to the AI brain');
                return true;
            }
            return false;
        } catch (err) {
            toastError('Failed to create entry');
            return false;
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="space-y-5 pb-4 sm:pb-10"
        >
            {/* Header */}
            <div className="flex flex-col gap-3 mb-4 sm:mb-6">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-[#c5f04a]/10 text-[#c5f04a] shrink-0">
                        <Brain className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-lg sm:text-xl font-bold text-neutral-100">Knowledge Base</h1>
                            {stats.active > 0 && (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-black px-2.5 py-1 rounded-full bg-[#c5f04a]/10 text-[#c5f04a]">
                                    {stats.active} active
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] sm:text-[12px] text-neutral-500 mt-0.5 line-clamp-2 sm:line-clamp-none">
                            The AI's brain. Everything it knows lives here. Add, edit, or pause answers — active entries are injected into every conversation.
                        </p>
                    </div>
                </div>

                {/* Action buttons — wrap naturally */}
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <button
                        onClick={() => setShowAutoLearn(true)}
                        title="Auto Learn — the brain that grows itself (Pro)"
                        className="relative inline-flex items-center gap-1.5 text-[11px] sm:text-[12px] font-bold px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl transition-all text-[#c5f04a] bg-[#c5f04a]/10 border border-[#c5f04a]/25 hover:bg-[#c5f04a]/15 hover:border-[#c5f04a]/40"
                    >
                        <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        Auto Learn
                        <span className="text-[7px] sm:text-[8px] font-black uppercase tracking-widest px-1 py-0.5 rounded bg-gradient-to-r from-[#c5f04a] to-[#8de84a] text-[#0a0b0d]">
                            Pro
                        </span>
                        {stats.review > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-amber-400 text-[#0a0b0d] text-[9px] font-black">
                                {stats.review}
                            </span>
                        )}
                    </button>
                    <button
                        onClick={() => setShowQuestions(true)}
                        title="Pending Owner-Inbox questions — answer them right here"
                        className="relative inline-flex items-center gap-1.5 text-[11px] sm:text-[12px] font-semibold px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl transition-all text-neutral-300 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.08] hover:text-white"
                    >
                        <HelpCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        Questions
                        {pendingQuestionCount > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-[#c5f04a] text-[#0a0b0d] text-[9px] font-black">
                                {pendingQuestionCount > 99 ? '99+' : pendingQuestionCount}
                            </span>
                        )}
                    </button>
                    <Tooltip text={cooldown > 0 ? `Cooldown: ${Math.floor(cooldown / 60)}m ${cooldown % 60}s remaining` : 'Scan page content for knowledge suggestions'}>
                    <button
                        onClick={handleScan}
                        disabled={scanning || cooldown > 0}
                        className="inline-flex items-center gap-1.5 text-[11px] sm:text-[12px] font-semibold px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl transition-all text-neutral-300 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.08] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4" />}
                        {cooldown > 0 ? `Scan (${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, '0')})` : 'Scan & Suggest'}
                    </button>
                    </Tooltip>
                    {hasDismissed && !showScan && (
                        <button
                            onClick={handleRestoreDismissed}
                            className="inline-flex items-center gap-1.5 text-[11px] sm:text-[12px] font-semibold px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl transition-all text-[#c5f04a] bg-[#c5f04a]/10 border border-[#c5f04a]/20 hover:bg-[#c5f04a]/15"
                        >
                            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            Resume
                        </button>
                    )}
                    <button
                        onClick={() => setShowCatManager(true)}
                        className="inline-flex items-center gap-1.5 text-[11px] sm:text-[12px] font-semibold px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl transition-all text-neutral-300 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.08] hover:text-white"
                    >
                        <FolderPlus className="w-4 h-4" />
                        Categories
                    </button>
                    <button
                        onClick={() => setShowAdd(true)}
                        className="inline-flex items-center gap-1.5 text-[11px] sm:text-[12px] font-bold px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl transition-all text-[#0a0b0d]"
                        style={{ backgroundColor: ACCENT }}
                    >
                        <Plus className="w-4 h-4" />
                        Add Knowledge
                    </button>
                </div>
            </div>

            {/* Search + Category filter */}
            {entries.length > 0 && (
                <div className="space-y-2 mb-1">
                    <div className="relative w-full sm:max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-600" />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search questions, answers, tags..."
                            className="w-full rounded-xl bg-white/[0.03] border border-white/[0.06] pl-9 pr-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/30 transition-colors"
                        />
                        {search && (
                            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-neutral-500 hover:text-white">
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                    {categories.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap">
                            <button
                                onClick={() => setCategoryFilter(null)}
                                className={cn(
                                    'text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-colors',
                                    !categoryFilter ? 'bg-white/[0.08] text-white' : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]',
                                )}
                            >
                                All
                            </button>
                            {categories.map(cat => (
                                <button
                                    key={cat}
                                    onClick={() => setCategoryFilter(cat === categoryFilter ? null : cat)}
                                    className={cn(
                                        'inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-colors',
                                        categoryFilter === cat ? 'bg-white/[0.08] text-white' : 'text-neutral-500 hover:text-white hover:bg-white/[0.04]',
                                    )}
                                >
                                    <Tag className="w-2.5 h-2.5" />
                                    {cat}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Tabs */}
            {entries.length > 0 && (
                <div className="flex items-center gap-1 mb-5 p-1 rounded-xl bg-white/[0.03] border border-white/[0.05] w-fit">
                    {TABS.map(tab => {
                        const count = tab.id === 'active' ? stats.active : tab.id === 'inactive' ? stats.paused : stats.total;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setFilter(tab.id)}
                                className={cn(
                                    'px-3.5 py-1.5 rounded-lg text-[12px] font-semibold transition-all flex items-center gap-1.5',
                                    filter === tab.id ? 'text-[#0a0b0d]' : 'text-neutral-400 hover:text-white',
                                )}
                                style={filter === tab.id ? { backgroundColor: ACCENT } : undefined}
                            >
                                {tab.label}
                                <span className={cn(
                                    'text-[10px] font-black px-1.5 py-0.5 rounded',
                                    filter === tab.id ? 'bg-black/20' : 'bg-white/[0.06]',
                                )}>
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                    {/* Auto Learn review lane — only surfaces when cards are waiting */}
                    {stats.review > 0 && (
                        <button
                            onClick={() => setFilter('review')}
                            className={cn(
                                'px-3.5 py-1.5 rounded-lg text-[12px] font-semibold transition-all flex items-center gap-1.5',
                                filter === 'review' ? 'bg-amber-400 text-[#0a0b0d]' : 'text-amber-300 hover:text-amber-200',
                            )}
                        >
                            To review
                            <span className={cn(
                                'text-[10px] font-black px-1.5 py-0.5 rounded',
                                filter === 'review' ? 'bg-black/20' : 'bg-amber-400/15',
                            )}>
                                {stats.review}
                            </span>
                        </button>
                    )}
                </div>
            )}

            {/* Content */}
            {!selectedPageId ? (
                <EmptyState
                    icon={<Brain className="w-7 h-7" />}
                    title="No page selected"
                    subtitle="Pick a connected page to manage its knowledge base."
                />
            ) : isLoading ? (
                <div className="flex items-center justify-center py-20 text-neutral-500">
                    <Loader2 className="w-6 h-6 animate-spin" />
                </div>
            ) : entries.length === 0 ? (
                <EmptyState
                    icon={<Sparkles className="w-7 h-7" style={{ color: ACCENT }} />}
                    title="The brain is empty"
                    subtitle="Add the facts your AI should know — your services, hours, policies, pricing, FAQs, anything specific to your business. Once added, the AI will use them in every conversation automatically."
                    action={
                        <button
                            onClick={() => setShowAdd(true)}
                            className="inline-flex items-center gap-1.5 text-[12px] font-bold px-3.5 py-2 rounded-xl transition-all text-[#0a0b0d]"
                            style={{ backgroundColor: ACCENT }}
                        >
                            <Plus className="w-4 h-4" />
                            Add your first entry
                        </button>
                    }
                />
            ) : visible.length === 0 ? (
                <EmptyState
                    icon={<Filter className="w-7 h-7" />}
                    title="No matches"
                    subtitle="Try a different search or filter."
                />
            ) : (
                <motion.div layout className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 items-start">
                    <AnimatePresence mode="popLayout">
                        {visible.map(entry => (
                            <KnowledgeCard
                                key={entry.id}
                                entry={entry}
                                onToggle={handleToggle}
                                onDelete={handleDelete}
                                onUpdate={handleUpdate}
                                onApprove={handleApprove}
                                onShowReceipt={e => setReceiptEntryId(e.id)}
                            />
                        ))}
                    </AnimatePresence>
                </motion.div>
            )}

            {/* Add modal */}
            <AnimatePresence>
                {showAdd && (
                    <AddEntryModal
                        onClose={() => setShowAdd(false)}
                        onCreate={handleCreate}
                        existingCategories={allCategoryNames}
                    />
                )}
            </AnimatePresence>

            {/* Category manager modal */}
            <AnimatePresence>
                {showCatManager && selectedPageId && (
                    <CategoryManagerModal
                        pageId={selectedPageId}
                        categories={persistentCategories}
                        onClose={() => setShowCatManager(false)}
                        onChanged={() => fetchEntries()}
                    />
                )}
            </AnimatePresence>

            {/* Scan suggestions modal */}
            <AnimatePresence>
                {showScan && (
                    <ScanSuggestionsModal
                        scanning={scanning}
                        generating={generating}
                        step={scanStep}
                        questions={scanQuestions}
                        suggestions={suggestions}
                        stats={scanStats}
                        onClose={() => {
                            // Only offer "Resume" if there's actually something to restore,
                            // and only after the dismissal persists successfully.
                            const hasResumable = scanQuestions.length > 0 || suggestions.length > 0;
                            setShowScan(false);
                            setSuggestions([]);
                            setScanQuestions([]);
                            setScanStats(null);
                            if (selectedPageId && hasResumable) {
                                scanSuggestionService.markStatus(selectedPageId, 'dismissed')
                                    .then(() => setHasDismissed(true))
                                    .catch(() => {/* keep Resume hidden if dismissal failed */});
                            }
                        }}
                        onCancel={async () => {
                            // Cancel = discard for good: wipe the scan rows so there's
                            // nothing left to "Resume" (unlike the X, which dismisses).
                            // Confirm the server delete BEFORE clearing local state so a
                            // failed delete never fakes a successful discard.
                            if (selectedPageId) {
                                try {
                                    await scanSuggestionService.deleteAll(selectedPageId);
                                } catch {
                                    toastError('Could not discard the scan — please try again');
                                    return;
                                }
                            }
                            setShowScan(false);
                            setSuggestions([]);
                            setScanQuestions([]);
                            setScanStats(null);
                            setHasDismissed(false);
                        }}
                        onGenerate={handleGenerate}
                        onSave={handleSaveSuggestions}
                        onExplain={(q) => explainWithAgent({ question: q.question, category: q.category, hint: q.hint })}
                        onSaved={() => {
                            setShowScan(false);
                            setSuggestions([]);
                            setScanQuestions([]);
                            setScanStats(null);
                            setHasDismissed(false);
                        }}
                    />
                )}
            </AnimatePresence>

            {/* Pending Owner-Inbox questions drawer */}
            <AnimatePresence>
                {showQuestions && selectedPageId && (
                    <PendingQuestionsDrawer
                        pageId={selectedPageId}
                        onClose={() => setShowQuestions(false)}
                    />
                )}
            </AnimatePresence>

            {/* Learning Receipt drawer — why Auto Learn believed a card */}
            <AnimatePresence>
                {receiptEntry && (
                    <ReceiptDrawer
                        // Keyed by entry so switching straight from one card's receipt
                        // to another remounts the drawer instead of reusing it with the
                        // previous card's already-loaded receipts still on screen.
                        key={receiptEntry.id}
                        entry={receiptEntry}
                        onClose={() => setReceiptEntryId(null)}
                        onApprove={handleApprove}
                    />
                )}
            </AnimatePresence>

            {/* Auto Learn drawer (Pro) */}
            <AnimatePresence>
                {showAutoLearn && selectedPageId && (
                    <AutoLearnDrawer
                        pageId={selectedPageId}
                        planName={planName}
                        reviewCount={stats.review}
                        onClose={() => setShowAutoLearn(false)}
                        onShowReviewQueue={() => {
                            setShowAutoLearn(false);
                            setFilter('review');
                        }}
                    />
                )}
            </AnimatePresence>
        </motion.div>
    );
}
