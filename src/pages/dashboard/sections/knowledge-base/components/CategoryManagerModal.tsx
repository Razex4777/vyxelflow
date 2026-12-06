/**
 * CategoryManagerModal — create / rename / delete persistent KB categories.
 * The AI picks from this list when escalating questions, preventing duplicates
 * like "hours" vs "Hours" vs "schedule".
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { FolderPlus, X, Plus, Check, Edit2, Trash2 } from 'lucide-react';
import { useToast } from '@/global/contexts/ToastContext';
import { knowledgeCategoryService } from '@/supabase/knowledge_base';
import type { KnowledgeCategory } from '@/supabase/types';
import { ModalPortal } from './ModalPortal';
import { ACCENT } from './shared';

export function CategoryManagerModal({
    pageId,
    categories,
    onClose,
    onChanged,
}: {
    pageId: string;
    categories: KnowledgeCategory[];
    onClose: () => void;
    onChanged: () => void;
}) {
    const { success, error: toastError } = useToast();
    const [newName, setNewName] = useState('');
    const [creating, setCreating] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const handleCreate = async () => {
        if (!newName.trim() || creating) return;
        setCreating(true);
        try {
            await knowledgeCategoryService.create(pageId, newName.trim());
            setNewName('');
            onChanged();
            success('Category created');
        } catch (err) {
            toastError('Failed to create category');
        } finally {
            setCreating(false);
        }
    };

    const handleRename = async (id: string) => {
        if (!editName.trim()) return;
        try {
            await knowledgeCategoryService.update(id, { name: editName.trim() });
            setEditingId(null);
            onChanged();
            success('Category renamed');
        } catch (err) {
            toastError('Failed to rename category');
        }
    };

    const handleDelete = async (id: string) => {
        try {
            await knowledgeCategoryService.delete(id);
            setDeletingId(null);
            onChanged();
            success('Category deleted — entries keep their label');
        } catch (err) {
            toastError('Failed to delete category');
        }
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
                className="w-full max-w-md rounded-2xl bg-[#1a1b23] border border-white/[0.08] shadow-2xl overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-[#c5f04a]/10 text-[#c5f04a]">
                            <FolderPlus className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-neutral-100">Manage Categories</h3>
                            <p className="text-[10px] text-neutral-500">The AI picks from these when escalating questions.</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Create new */}
                <div className="p-4 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={newName}
                            onChange={e => setNewName(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
                            placeholder="New category name (e.g. Services, Availability, Policies)"
                            autoFocus
                            className="flex-1 rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors"
                        />
                        <button
                            onClick={handleCreate}
                            disabled={!newName.trim() || creating}
                            className="inline-flex items-center gap-1 text-[12px] font-bold px-3 py-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0b0d]"
                            style={{ backgroundColor: ACCENT }}
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Add
                        </button>
                    </div>
                </div>

                {/* List */}
                <div className="max-h-[320px] overflow-y-auto p-2">
                    {categories.length === 0 ? (
                        <div className="text-center py-8 px-4">
                            <p className="text-[12px] text-neutral-500">No categories yet. Create your first one above.</p>
                            <p className="text-[10px] text-neutral-600 mt-1.5">Good examples: Services, Availability, Policies, Hours, Contact</p>
                        </div>
                    ) : (
                        <div className="space-y-1">
                            {categories.map(cat => (
                                <div
                                    key={cat.id}
                                    className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-white/[0.03] transition-colors group"
                                >
                                    {editingId === cat.id ? (
                                        <>
                                            <input
                                                type="text"
                                                value={editName}
                                                onChange={e => setEditName(e.target.value)}
                                                onKeyDown={e => { if (e.key === 'Enter') handleRename(cat.id); if (e.key === 'Escape') setEditingId(null); }}
                                                autoFocus
                                                className="flex-1 rounded-lg bg-black/40 border border-[#c5f04a]/30 px-2.5 py-1.5 text-[12px] text-neutral-100 focus:outline-none"
                                            />
                                            <button
                                                onClick={() => handleRename(cat.id)}
                                                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-[#c5f04a] transition-colors"
                                            >
                                                <Check className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                onClick={() => setEditingId(null)}
                                                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-neutral-400 transition-colors"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </>
                                    ) : deletingId === cat.id ? (
                                        <>
                                            <span className="flex-1 text-[12px] text-neutral-300">Delete "{cat.name}"? Entries keep their label.</span>
                                            <button
                                                onClick={() => handleDelete(cat.id)}
                                                className="p-1.5 rounded-lg hover:bg-red-500/20 text-red-400 transition-colors text-[11px] font-bold"
                                            >
                                                Delete
                                            </button>
                                            <button
                                                onClick={() => setDeletingId(null)}
                                                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-neutral-400 transition-colors text-[11px] font-bold"
                                            >
                                                Cancel
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <div
                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: cat.color || ACCENT }}
                                            />
                                            <span className="flex-1 text-[12px] font-medium text-neutral-200">{cat.name}</span>
                                            <button
                                                onClick={() => { setEditingId(cat.id); setEditName(cat.name); }}
                                                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-neutral-500 hover:text-white opacity-0 group-hover:opacity-100 transition-all"
                                            >
                                                <Edit2 className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                onClick={() => setDeletingId(cat.id)}
                                                className="p-1.5 rounded-lg hover:bg-red-500/20 text-neutral-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Footer hint */}
                <div className="p-3 border-t border-white/[0.06] bg-black/20">
                    <p className="text-[10px] text-neutral-500 leading-relaxed">
                        When the AI escalates a question, it picks from this list. This prevents duplicates like "hours" vs "Hours" vs "schedule".
                    </p>
                </div>
            </motion.div>
        </motion.div>
        </ModalPortal>
    );
}
