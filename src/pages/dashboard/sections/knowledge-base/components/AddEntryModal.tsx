/**
 * AddEntryModal — manual "Add to Knowledge Base" form.
 * Question + Answer (auto-growing), plus Category (autocomplete) and Tags.
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, X, Power } from 'lucide-react';
import { AutoTextarea } from './AutoTextarea';
import { ModalPortal } from './ModalPortal';
import { ACCENT } from './shared';

export function AddEntryModal({
    onClose,
    onCreate,
    existingCategories,
}: {
    onClose: () => void;
    onCreate: (entry: { question: string; answer: string; category: string; tags: string }) => Promise<boolean>;
    existingCategories: string[];
}) {
    const [question, setQuestion] = useState('');
    const [answer, setAnswer] = useState('');
    const [category, setCategory] = useState('');
    const [tags, setTags] = useState('');
    const [saving, setSaving] = useState(false);

    const canSave = question.trim() && answer.trim() && !saving;

    const handleSave = async () => {
        if (!canSave) return;
        setSaving(true);
        const ok = await onCreate({
            question: question.trim(),
            answer: answer.trim(),
            category: category.trim(),
            tags: tags.trim(),
        });
        setSaving(false);
        if (ok) onClose();
    };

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
                className="w-full max-w-lg rounded-2xl bg-[#1a1b23] border border-white/[0.08] shadow-2xl overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-[#c5f04a]/10 text-[#c5f04a]">
                            <Plus className="w-4 h-4" />
                        </div>
                        <h3 className="text-sm font-bold text-neutral-100">Add to Knowledge Base</h3>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-4 space-y-4">
                    <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5 block">
                            Question / Trigger <span className="text-[#f0564a]">*</span>
                        </label>
                        <AutoTextarea
                            value={question}
                            onChange={e => setQuestion(e.target.value)}
                            placeholder="What the customer might ask (e.g. 'How much does a website cost?')"
                            minRows={2}
                            maxRows={12}
                            autoFocus
                            className="w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2.5 text-[13px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5 block">
                            Answer <span className="text-[#f0564a]">*</span>
                        </label>
                        <AutoTextarea
                            value={answer}
                            onChange={e => setAnswer(e.target.value)}
                            placeholder="The answer the AI should give (e.g. 'We're open Sunday–Thursday, 9am to 6pm, and take walk-ins.')"
                            minRows={4}
                            maxRows={20}
                            className="w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2.5 text-[13px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                        />
                        <p className="text-[10px] text-neutral-600 mt-1">
                            The AI uses this as ground truth. It will paraphrase naturally in the customer's language.
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5 block">Category</label>
                            <input
                                type="text"
                                value={category}
                                onChange={e => setCategory(e.target.value)}
                                list="kb-categories"
                                placeholder="e.g. Pricing"
                                className="w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                            />
                            <datalist id="kb-categories">
                                {existingCategories.map(c => <option key={c} value={c} />)}
                            </datalist>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5 block">Tags</label>
                            <input
                                type="text"
                                value={tags}
                                onChange={e => setTags(e.target.value)}
                                placeholder="services, hours, booking"
                                className="w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                            />
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between gap-3 p-4 border-t border-white/[0.06]">
                    <div className="flex items-center gap-1.5 text-[10px] text-neutral-500">
                        <Power className="w-3 h-3" style={{ color: ACCENT }} />
                        Will be active immediately
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={onClose}
                            className="text-[12px] font-semibold text-neutral-400 hover:text-white px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={!canSave}
                            className="inline-flex items-center gap-1.5 text-[12px] font-bold px-4 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]"
                            style={{ backgroundColor: ACCENT }}
                        >
                            {saving ? 'Adding...' : 'Add to Brain'}
                        </button>
                    </div>
                </div>
            </motion.div>
        </motion.div>
        </ModalPortal>
    );
}
