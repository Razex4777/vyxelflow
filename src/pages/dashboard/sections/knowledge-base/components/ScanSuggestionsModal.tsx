/**
 * ScanSuggestionsModal — the two-step Scan flow.
 *   Step 1 "Quick Interview": owner answers AI-generated questions (with
 *           quick-fill suggested answers + an "Explain" hand-off to the agent).
 *   Step 2 "Suggestions": owner reviews / edits / selects generated Q&A pairs
 *           and saves them to the brain.
 */
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, X, HelpCircle, Wand2, Check, Power } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useToast } from '@/global/contexts/ToastContext';
import type { ScanQuestion } from '@/supabase/knowledge_base';
import { AutoTextarea } from './AutoTextarea';
import { ModalPortal } from './ModalPortal';
import { ACCENT, type KbSuggestion, type ScanStats } from './shared';

export function ScanSuggestionsModal({
    scanning,
    generating,
    step,
    questions,
    suggestions,
    stats,
    onClose,
    onCancel,
    onGenerate,
    onSave,
    onExplain,
    onSaved,
}: {
    scanning: boolean;
    generating: boolean;
    step: 'questions' | 'suggestions';
    questions: ScanQuestion[];
    suggestions: KbSuggestion[];
    stats: ScanStats | null;
    onClose: () => void;
    /** Cancel — discards the interview for good (deletes it, no "Resume"). */
    onCancel?: () => void;
    onGenerate: (answers: Record<string, string>) => Promise<void>;
    onSave: (toSave: KbSuggestion[]) => Promise<number>;
    onExplain?: (question: ScanQuestion) => void;
    onSaved: () => void;
}) {
    const cancel = onCancel || onClose;
    const { success } = useToast();
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [edited, setEdited] = useState<Record<number, KbSuggestion>>({});
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [saving, setSaving] = useState(false);
    const [savedCount, setSavedCount] = useState(0);

    const answeredCount = Object.values(answers).filter(v => v.trim()).length;

    // Initialize: select all suggestions by default
    useEffect(() => {
        if (step === 'suggestions' && suggestions.length > 0 && selected.size === 0) {
            setSelected(new Set(suggestions.map((_, i) => i)));
        }
    }, [suggestions, step]); // eslint-disable-line

    const getSuggestion = (i: number): KbSuggestion => edited[i] || suggestions[i];
    const updateSuggestion = (i: number, patch: Partial<KbSuggestion>) => {
        const current = getSuggestion(i);
        setEdited(prev => ({ ...prev, [i]: { ...current, ...patch } }));
    };
    const toggleSelect = (i: number) => {
        setSelected(prev => {
            const next = new Set(prev);
            if (next.has(i)) next.delete(i); else next.add(i);
            return next;
        });
    };

    const handleSubmitAnswers = () => {
        if (answeredCount === 0 || generating) return;
        onGenerate(answers);
    };

    const handleSave = async () => {
        const toSave = [...selected].map(i => getSuggestion(i));
        if (toSave.length === 0 || saving) return;
        setSaving(true);
        const count = await onSave(toSave);
        setSaving(false);
        setSavedCount(count);
        if (count > 0) {
            success(`${count} ${count === 1 ? 'entry' : 'entries'} added to the brain`);
            onSaved();
        }
    };

    const isQuestionsStep = step === 'questions';

    return (
        <ModalPortal>
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.2 }}
                className="w-full max-w-2xl rounded-2xl bg-[#1a1b23] border border-white/[0.08] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-white/[0.06] shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-[#c5f04a]/10 text-[#c5f04a]">
                            {scanning || generating ? <Loader2 className="w-4 h-4 animate-spin" />
                             : isQuestionsStep ? <HelpCircle className="w-4 h-4" />
                             : <Wand2 className="w-4 h-4" />}
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-neutral-100">
                                {scanning ? 'Scanning your page...' :
                                 generating ? 'Generating knowledge...' :
                                 savedCount > 0 ? 'Suggestions saved' :
                                 isQuestionsStep ? 'Quick Interview' :
                                 'AI Knowledge Suggestions'}
                            </h3>
                            <p className="text-[10px] text-neutral-500">
                                {scanning ? 'Reading posts, comments, and conversations in batches' :
                                 generating ? 'Building Q&A from your answers' :
                                 savedCount > 0 ? `${savedCount} entries added to the brain` :
                                 isQuestionsStep ? `${questions.length} questions — answer what you can, skip what you don\'t know` :
                                 stats ? `${suggestions.length} suggestions from ${stats.posts} posts, ${stats.conversations} conversations (${stats.facts} facts extracted)` :
                                 `${suggestions.length} suggestions — review, edit, and save what you want`}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                {scanning ? (
                    <div className="flex flex-col items-center justify-center py-20 px-4 gap-3">
                        <Loader2 className="w-8 h-8 animate-spin text-[#c5f04a]" />
                        <p className="text-[12px] text-neutral-400">Scanning your page content...</p>
                        <p className="text-[10px] text-neutral-600">Reading posts, comments, and conversations in batches of 10</p>
                        <p className="text-[10px] text-neutral-600">This can take 30-60 seconds for large pages</p>
                    </div>
                ) : generating ? (
                    <div className="flex flex-col items-center justify-center py-20 px-4 gap-3">
                        <Loader2 className="w-8 h-8 animate-spin text-[#c5f04a]" />
                        <p className="text-[12px] text-neutral-400">Generating knowledge from your answers...</p>
                        <p className="text-[10px] text-neutral-600">The AI is building Q&A pairs from everything it gathered</p>
                    </div>
                ) : savedCount > 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 px-4 gap-3">
                        <div className="p-3 rounded-2xl bg-[#c5f04a]/10 text-[#c5f04a]">
                            <Check className="w-8 h-8" />
                        </div>
                        <p className="text-sm font-semibold text-neutral-200">{savedCount} entries added to the brain</p>
                        <p className="text-[11px] text-neutral-500">The AI will use them in every conversation starting now.</p>
                        <button
                            onClick={onClose}
                            className="mt-2 text-[12px] font-bold px-4 py-2 rounded-xl text-[#0a0b0d]"
                            style={{ backgroundColor: ACCENT }}
                        >
                            Done
                        </button>
                    </div>
                ) : isQuestionsStep && questions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 px-4 gap-3">
                        <p className="text-[12px] text-neutral-400">No questions generated.</p>
                        <p className="text-[10px] text-neutral-600">Make sure your page has posts, conversations, or a complete about section.</p>
                    </div>
                ) : isQuestionsStep ? (
                    <>
                        {/* Questions list */}
                        <div className="flex-1 overflow-y-auto p-3 space-y-2">
                            {questions.map((q, i) => (
                                <div key={q.id} className="rounded-xl border border-white/[0.05] bg-white/[0.01] p-3">
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className="text-[10px] font-bold text-neutral-600">Q{i + 1}</span>
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#c5f04a]/10 text-[#c5f04a]">
                                            {q.category}
                                        </span>
                                        <div className="ml-auto flex items-center gap-1.5">
                                            {answers[q.id]?.trim() && (
                                                <Check className="w-3 h-3 text-[#c5f04a]" />
                                            )}
                                            {onExplain && (
                                                <button
                                                    onClick={() => onExplain(q)}
                                                    className="group inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-md text-neutral-500 hover:text-[#c5f04a] hover:bg-[#c5f04a]/10 transition-colors relative"
                                                >
                                                    <HelpCircle className="w-3 h-3" />
                                                    Explain
                                                    <span className="kb-tooltip kb-tooltip-bottom">Explain this question</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-[12px] font-semibold text-neutral-100 mb-1">{q.question}</p>
                                    {q.hint && (
                                        <p className="text-[10px] text-neutral-600 mb-2 italic">{q.hint}</p>
                                    )}
                                    {q.suggestedAnswers && q.suggestedAnswers.length > 0 && (
                                        <div className="flex items-center gap-1 flex-wrap mb-2">
                                            <span className="text-[9px] text-neutral-600">Quick fill:</span>
                                            {q.suggestedAnswers.map((sa, si) => (
                                                <button
                                                    key={si}
                                                    onClick={() => setAnswers(prev => ({ ...prev, [q.id]: sa }))}
                                                    className="text-[9px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.06] text-neutral-400 hover:bg-[#c5f04a]/10 hover:text-[#c5f04a] transition-colors"
                                                >
                                                    {sa.length > 50 ? sa.slice(0, 50) + '…' : sa}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    <AutoTextarea
                                        value={answers[q.id] || ''}
                                        onChange={e => setAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                                        placeholder="Type your answer here..."
                                        minRows={2}
                                        maxRows={16}
                                        className="w-full rounded-lg bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                                    />
                                </div>
                            ))}
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-between gap-3 p-4 border-t border-white/[0.06] shrink-0">
                            <span className="text-[10px] text-neutral-500">
                                {answeredCount} of {questions.length} answered
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={cancel}
                                    className="text-[12px] font-semibold text-neutral-400 hover:text-white px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSubmitAnswers}
                                    disabled={answeredCount === 0 || generating}
                                    className="inline-flex items-center gap-1.5 text-[12px] font-bold px-4 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]"
                                    style={{ backgroundColor: ACCENT }}
                                >
                                    {generating ? (
                                        <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Generating...</>
                                    ) : (
                                        <>Generate Q&A</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </>
                ) : suggestions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 px-4 gap-3">
                        <p className="text-[12px] text-neutral-400">No suggestions generated.</p>
                        <p className="text-[10px] text-neutral-600">Try answering more questions next time.</p>
                    </div>
                ) : (
                    <>
                        {/* Select all bar */}
                        <div className="flex items-center justify-between px-4 py-2 border-b border-white/[0.04] shrink-0">
                            <button
                                onClick={() => {
                                    if (selected.size === suggestions.length) setSelected(new Set());
                                    else setSelected(new Set(suggestions.map((_, i) => i)));
                                }}
                                className="text-[11px] font-semibold text-neutral-400 hover:text-white transition-colors"
                            >
                                {selected.size === suggestions.length ? 'Deselect all' : 'Select all'}
                            </button>
                            <span className="text-[10px] text-neutral-500">{selected.size} of {suggestions.length} selected</span>
                        </div>

                        {/* Suggestion list */}
                        <div className="flex-1 overflow-y-auto p-3 space-y-2">
                            {suggestions.map((s, i) => {
                                const edited_s = getSuggestion(i);
                                const isSelected = selected.has(i);
                                return (
                                    <div
                                        key={i}
                                        className={cn(
                                            'rounded-xl border p-3 transition-all',
                                            isSelected
                                                ? 'border-[#c5f04a]/20 bg-[#c5f04a]/[0.03]'
                                                : 'border-white/[0.05] bg-white/[0.01]',
                                        )}
                                    >
                                        {/* Checkbox + category */}
                                        <div className="flex items-center gap-2 mb-2">
                                            <button
                                                onClick={() => toggleSelect(i)}
                                                className={cn(
                                                    'w-4 h-4 rounded grid place-items-center border transition-all shrink-0',
                                                    isSelected
                                                        ? 'bg-[#c5f04a] border-[#c5f04a] text-[#0a0b0d]'
                                                        : 'border-white/20 text-transparent',
                                                )}
                                            >
                                                <Check className="w-2.5 h-2.5" />
                                            </button>
                                            <input
                                                type="text"
                                                value={edited_s.category}
                                                onChange={e => updateSuggestion(i, { category: e.target.value })}
                                                className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#c5f04a]/10 text-[#c5f04a] border border-[#c5f04a]/20 focus:outline-none w-32"
                                            />
                                            <span className="text-[9px] text-neutral-600">{edited_s.tags.length} tags</span>
                                        </div>
                                        {/* Question */}
                                        <input
                                            type="text"
                                            value={edited_s.question}
                                            onChange={e => updateSuggestion(i, { question: e.target.value })}
                                            className="w-full bg-transparent text-[12px] font-semibold text-neutral-100 border-b border-white/[0.05] pb-1 mb-2 focus:outline-none focus:border-[#c5f04a]/30 transition-colors"
                                        />
                                        {/* Answer */}
                                        <AutoTextarea
                                            value={edited_s.answer}
                                            onChange={e => updateSuggestion(i, { answer: e.target.value })}
                                            minRows={2}
                                            maxRows={16}
                                            className="w-full bg-transparent text-[11px] text-neutral-400 leading-relaxed focus:outline-none focus:text-neutral-300 transition-colors"
                                        />
                                        {/* Tags */}
                                        <div className="flex items-center gap-1 flex-wrap mt-2">
                                            {edited_s.tags.map((t, ti) => (
                                                <span
                                                    key={ti}
                                                    contentEditable
                                                    suppressContentEditableWarning
                                                    onBlur={e => {
                                                        const newTags = [...edited_s.tags];
                                                        newTags[ti] = e.currentTarget.textContent || '';
                                                        updateSuggestion(i, { tags: newTags.filter(Boolean) });
                                                    }}
                                                    className="text-[9px] font-medium px-1.5 py-0.5 rounded-md bg-white/[0.06] text-neutral-400 cursor-text outline-none focus:bg-white/[0.1]"
                                                >
                                                    {t}
                                                </span>
                                            ))}
                                            <button
                                                onClick={() => updateSuggestion(i, { tags: [...edited_s.tags, 'new-tag'] })}
                                                className="text-[9px] font-bold px-1.5 py-0.5 rounded-md border border-dashed border-white/15 text-neutral-600 hover:text-neutral-400 hover:border-white/25 transition-colors"
                                            >
                                                + tag
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-between gap-3 p-4 border-t border-white/[0.06] shrink-0">
                            <div className="flex items-center gap-1.5 text-[10px] text-neutral-500">
                                <Power className="w-3 h-3" style={{ color: ACCENT }} />
                                Saved entries will be active immediately
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={cancel}
                                    className="text-[12px] font-semibold text-neutral-400 hover:text-white px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={selected.size === 0 || saving}
                                    className="inline-flex items-center gap-1.5 text-[12px] font-bold px-4 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]"
                                    style={{ backgroundColor: ACCENT }}
                                >
                                    {saving ? (
                                        <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...</>
                                    ) : (
                                        <>Save {selected.size > 0 ? `${selected.size} ` : ''}to Brain</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </motion.div>
        </motion.div>
        </ModalPortal>
    );
}
