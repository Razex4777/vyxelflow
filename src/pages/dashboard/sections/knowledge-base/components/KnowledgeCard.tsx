/**
 * KnowledgeCard — a single knowledge_base entry in the dashboard.
 *
 * Shows the Q&A pair, category badge, source, hit count, and last-used date.
 * Supports inline edit, toggle active/inactive, and delete.
 *
 * Razex Xelite — self-contained card; parent owns the list + actions.
 */

import { useState, forwardRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Brain, Edit3, Trash2, Power, Save, X, Tag, Clock, Sparkles, Check, Receipt,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Tooltip } from '@/components/ui/Tooltip';
import type { KnowledgeBaseEntry } from '@/supabase/types';
import { AutoTextarea } from './AutoTextarea';

const ACCENT = '#c5f04a';

interface KnowledgeCardProps {
    entry: KnowledgeBaseEntry;
    onToggle: (id: string, isActive: boolean) => Promise<void>;
    onDelete: (id: string) => Promise<void>;
    onUpdate: (id: string, updates: { question: string; answer: string; category: string | null; tags: string[] | null }) => Promise<boolean>;
    /** Auto Learn review lane: approve this card so it goes live in the brain. */
    onApprove?: (id: string) => Promise<boolean>;
    /** Open the Learning Receipt: "Why did Auto Learn believe this?" */
    onShowReceipt?: (entry: KnowledgeBaseEntry) => void;
}

function timeAgo(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
}

export const KnowledgeCard = forwardRef<HTMLDivElement, KnowledgeCardProps>(function KnowledgeCard({
    entry, onToggle, onDelete, onUpdate, onApprove, onShowReceipt,
}, ref) {
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [draft, setDraft] = useState({
        question: entry.question,
        answer: entry.answer,
        category: entry.category || '',
        tags: (entry.tags || []).join(', '),
    });

    const isActive = entry.is_active;
    const isOwnerInbox = entry.source === 'owner_inbox';
    const isAutoLearn = entry.source === 'auto_learn';
    const needsReview = !!entry.needs_review;

    const handleApprove = async () => {
        if (!onApprove || busy) return;
        setBusy(true);
        await onApprove(entry.id);
        setBusy(false);
    };

    const handleSave = async () => {
        if (!draft.question.trim() || !draft.answer.trim() || busy) return;
        setBusy(true);
        const tags = draft.tags
            .split(',')
            .map(t => t.trim())
            .filter(Boolean);
        const ok = await onUpdate(entry.id, {
            question: draft.question.trim(),
            answer: draft.answer.trim(),
            category: draft.category.trim() || null,
            tags: tags.length > 0 ? tags : null,
        });
        setBusy(false);
        if (ok) setEditing(false);
    };

    const handleToggle = async () => {
        setBusy(true);
        await onToggle(entry.id, !isActive);
        setBusy(false);
    };

    const handleDelete = async () => {
        setBusy(true);
        await onDelete(entry.id);
        setBusy(false);
    };

    const cancelEdit = () => {
        setDraft({
            question: entry.question,
            answer: entry.answer,
            category: entry.category || '',
            tags: (entry.tags || []).join(', '),
        });
        setEditing(false);
    };

    return (
        <motion.div
            ref={ref}
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className={cn(
                'relative rounded-2xl border overflow-hidden transition-colors',
                needsReview
                    ? 'bg-[#1a1b23] border-amber-400/25 ring-1 ring-amber-400/10'
                    : isActive
                        ? 'bg-[#1a1b23] border-white/[0.06]'
                        : 'bg-[#1a1b23]/50 border-white/[0.04] opacity-60',
            )}
        >
            {/* Header strip */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.04]">
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Source badge */}
                    <span className={cn(
                        'inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded',
                        isAutoLearn
                            ? 'bg-[#c5f04a]/10 text-[#c5f04a]'
                            : isOwnerInbox
                                ? 'bg-violet-400/10 text-violet-300'
                                : 'bg-sky-400/10 text-sky-300',
                    )}>
                        <Sparkles className="w-2.5 h-2.5" />
                        {isAutoLearn ? 'Auto Learn' : isOwnerInbox ? 'Learned' : 'Manual'}
                    </span>
                    {/* Review-lane badge */}
                    {needsReview && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-400/10 text-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                            Needs review
                        </span>
                    )}
                    {/* Category badge */}
                    {entry.category && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.06] text-neutral-300">
                            <Tag className="w-2.5 h-2.5" />
                            {entry.category}
                        </span>
                    )}
                    {/* Active/inactive badge */}
                    <span className={cn(
                        'inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded',
                        isActive
                            ? 'bg-[#c5f04a]/10 text-[#c5f04a]'
                            : 'bg-neutral-500/10 text-neutral-500',
                    )}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: isActive ? ACCENT : '#737373' }} />
                        {isActive ? 'Active' : 'Paused'}
                    </span>
                </div>

                {/* Action buttons */}
                {!editing && (
                    <div className="flex items-center gap-1">
                        {isAutoLearn && onShowReceipt && (
                            <Tooltip text="Why did Auto Learn believe this?">
                            <button
                                onClick={() => onShowReceipt(entry)}
                                aria-label="Why did Auto Learn believe this?"
                                className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-[#c5f04a] transition-colors"
                            >
                                <Receipt className="w-3.5 h-3.5" />
                            </button>
                            </Tooltip>
                        )}
                        <Tooltip text="Edit">
                        <button
                            onClick={() => setEditing(true)}
                            className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors"
                        >
                            <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        </Tooltip>
                        <Tooltip text={isActive ? 'Pause (stop injecting into AI)' : 'Activate (inject into AI)'}>
                        <button
                            onClick={handleToggle}
                            disabled={busy}
                            className={cn(
                                'p-1.5 rounded-lg hover:bg-white/[0.06] transition-colors',
                                isActive ? 'text-neutral-400 hover:text-[#f5b94a]' : 'text-neutral-500 hover:text-[#c5f04a]',
                            )}
                        >
                            <Power className="w-3.5 h-3.5" />
                        </button>
                        </Tooltip>
                        <button
                            onClick={() => setConfirmDelete(true)}
                            disabled={busy}
                            className="group p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-[#f0564a] transition-colors relative"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="kb-tooltip kb-tooltip-bottom">Delete</span>
                        </button>
                    </div>
                )}
            </div>

            {/* Content */}
            <div className="p-4">
                {editing ? (
                    <div className="space-y-3">
                        <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1 block">Question / Trigger</label>
                            <AutoTextarea
                                value={draft.question}
                                onChange={e => setDraft({ ...draft, question: e.target.value })}
                                minRows={2}
                                maxRows={12}
                                className="w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2 text-[13px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1 block">Answer</label>
                            <AutoTextarea
                                value={draft.answer}
                                onChange={e => setDraft({ ...draft, answer: e.target.value })}
                                minRows={3}
                                maxRows={20}
                                className="w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2 text-[13px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1 block">Category</label>
                                <input
                                    type="text"
                                    value={draft.category}
                                    onChange={e => setDraft({ ...draft, category: e.target.value })}
                                    placeholder="e.g. Pricing"
                                    className="w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1 block">Tags (comma-separated)</label>
                                <input
                                    type="text"
                                    value={draft.tags}
                                    onChange={e => setDraft({ ...draft, tags: e.target.value })}
                                    placeholder="e.g. services, hours, booking"
                                    className="w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                                />
                            </div>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                onClick={cancelEdit}
                                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-neutral-400 hover:text-white px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                            >
                                <X className="w-3.5 h-3.5" /> Cancel
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={!draft.question.trim() || !draft.answer.trim() || busy}
                                className="inline-flex items-center gap-1.5 text-[12px] font-bold px-3.5 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]"
                                style={{ backgroundColor: ACCENT }}
                            >
                                <Save className="w-3.5 h-3.5" /> {busy ? 'Saving...' : 'Save'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {/* Question */}
                        <div className="flex items-start gap-2">
                            <Brain className="w-3.5 h-3.5 mt-0.5 shrink-0 text-neutral-500" />
                            <p className="text-[12px] font-semibold text-neutral-200 leading-relaxed">{entry.question}</p>
                        </div>
                        {/* Answer */}
                        <div className="rounded-xl bg-[#c5f04a]/[0.04] border border-[#c5f04a]/10 px-3 py-2.5">
                            <p className="text-[12px] text-neutral-300 leading-relaxed whitespace-pre-wrap">{entry.answer}</p>
                        </div>
                        {/* Auto Learn evidence / flag reason */}
                        {needsReview && entry.learn_note && (
                            <p className="text-[10.5px] text-amber-200/80 leading-relaxed rounded-lg bg-amber-400/[0.05] border border-amber-400/10 px-2.5 py-1.5">
                                {entry.learn_note}
                            </p>
                        )}
                        {/* Approve — the review lane's one-tap "go live" */}
                        {needsReview && onApprove && (
                            <button
                                onClick={handleApprove}
                                disabled={busy}
                                className="w-full inline-flex items-center justify-center gap-1.5 text-[11.5px] font-bold px-3 py-2 rounded-xl text-[#0a0b0d] transition-transform hover:scale-[1.01] disabled:opacity-50"
                                style={{ backgroundColor: ACCENT }}
                            >
                                <Check className="w-3.5 h-3.5" /> {busy ? 'Approving…' : 'Approve — go live'}
                            </button>
                        )}
                        {/* Tags */}
                        {entry.tags && entry.tags.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                {entry.tags.map((tag, i) => (
                                    <span key={i} className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-white/[0.04] text-neutral-500">
                                        #{tag}
                                    </span>
                                ))}
                            </div>
                        )}
                        {/* Meta footer */}
                        <div className="flex items-center gap-3 text-[10px] text-neutral-600 pt-1">
                            <span className="flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                {timeAgo(entry.created_at)}
                            </span>
                            {entry.hit_count > 0 && (
                                <span className="flex items-center gap-1">
                                    <Check className="w-2.5 h-2.5" style={{ color: ACCENT }} />
                                    used {entry.hit_count}x
                                </span>
                            )}
                            {entry.last_used_at && (
                                <span>last used {timeAgo(entry.last_used_at)}</span>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Delete confirmation overlay */}
            <AnimatePresence>
                {confirmDelete && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 z-10 bg-[#1a1b23]/95 backdrop-blur-sm flex items-center justify-center p-6"
                    >
                        <div className="text-center space-y-3">
                            <div className="p-3 rounded-2xl bg-[#f0564a]/10 text-[#f0564a] inline-block">
                                <Trash2 className="w-6 h-6" />
                            </div>
                            <h4 className="text-sm font-bold text-neutral-100">Delete this entry?</h4>
                            <p className="text-[11px] text-neutral-500 max-w-xs">
                                The AI will forget this answer. If asked the same question again, it may need to escalate to you.
                            </p>
                            <div className="flex items-center gap-2 justify-center pt-1">
                                <button
                                    onClick={() => setConfirmDelete(false)}
                                    className="text-[12px] font-semibold text-neutral-400 hover:text-white px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleDelete}
                                    disabled={busy}
                                    className="inline-flex items-center gap-1.5 text-[12px] font-bold px-3.5 py-2 rounded-xl bg-[#f0564a] text-white hover:bg-[#f0564a]/90 transition-colors disabled:opacity-40"
                                >
                                    <Trash2 className="w-3.5 h-3.5" /> Delete
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
});
