/**
 * AddSourceModal — connect a new Auto Learn source.
 *
 * Two tabs matching the owner-facing source kinds:
 *  - Website: a URL Auto Learn will read (SSRF-validated again server-side).
 *  - Document: PDF/image/text upload into the private learning-sources bucket.
 */
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Globe, FileText, Loader2, UploadCloud, ShieldCheck } from 'lucide-react';
import { cn } from '@/utils/cn';
import { supabase } from '@/supabase/core/client';
import {
    learningSourcesService, LEARNING_FILE_MIME_TYPES, LEARNING_FILE_MAX_BYTES,
    type LearningSource,
} from '@/supabase/auto_learn';
import { ModalPortal } from '../ModalPortal';
import { ACCENT } from '../shared';

type Tab = 'website' | 'file';

const TABS: { id: Tab; label: string; icon: typeof Globe }[] = [
    { id: 'website', label: 'Website', icon: Globe },
    { id: 'file', label: 'Document', icon: FileText },
];

const inputCls = 'w-full rounded-xl bg-black/40 border border-white/[0.07] px-3 py-2 text-[12px] text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#c5f04a]/40 transition-colors';

export function AddSourceModal({
    pageId,
    onClose,
    onAdded,
}: {
    pageId: string;
    onClose: () => void;
    onAdded: (created: LearningSource) => void;
}) {
    const [tab, setTab] = useState<Tab>('website');
    const [busy, setBusy] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Website tab
    const [url, setUrl] = useState('');
    const [official, setOfficial] = useState(true);

    // File tab
    const [file, setFile] = useState<File | null>(null);

    /**
     * Closing mid-submit would unmount the modal while the upload is still running:
     * the request keeps going, but `onAdded` fires into a dead component and a
     * failure has nowhere to render, so the owner sees the source silently vanish.
     * Every dismissal path (Escape, backdrop, X, Cancel) goes through this.
     */
    const requestClose = () => { if (!busy) onClose(); };

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') requestClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose, busy]);

    const submit = async () => {
        if (busy) return;
        setErrorMsg(null);
        setBusy(true);
        try {
            let created: LearningSource;
            if (tab === 'website') {
                if (!url.trim()) throw new Error('Enter the website address');
                created = await learningSourcesService.addWebsite(pageId, url, official ? 'official' : 'standard');
            } else {
                if (!file) throw new Error('Choose a document to upload');
                const { data: { user } } = await supabase!.auth.getUser();
                if (!user) throw new Error('Not signed in');
                created = await learningSourcesService.addFile(pageId, user.id, file);
            }
            onAdded(created);
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Could not add the source');
        } finally {
            setBusy(false);
        }
    };

    return (
        <ModalPortal>
            <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-[63] bg-black/60 backdrop-blur-sm grid place-items-center p-4"
                onClick={requestClose}
            >
                <motion.div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Add a learning source"
                    initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
                    className="w-full max-w-md rounded-2xl bg-[#131419] border border-white/[0.06] shadow-2xl overflow-hidden"
                    onClick={e => e.stopPropagation()}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between p-4 border-b border-white/[0.06]">
                        <h3 className="text-sm font-bold text-neutral-100">Add a learning source</h3>
                        <button onClick={requestClose} disabled={busy} aria-label="Close" className="p-1.5 rounded-lg hover:bg-white/[0.06] text-neutral-400 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Tabs */}
                    <div className="flex items-center gap-1 p-3 pb-0">
                        {TABS.map(t => (
                            <button
                                key={t.id}
                                onClick={() => { setTab(t.id); setErrorMsg(null); }}
                                className={cn(
                                    'flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold px-2 py-2 rounded-xl transition-all cursor-pointer',
                                    tab === t.id ? 'text-[#0a0b0d]' : 'text-neutral-400 hover:text-white bg-white/[0.03]',
                                )}
                                style={tab === t.id ? { backgroundColor: ACCENT } : undefined}
                            >
                                <t.icon className="w-3.5 h-3.5" /> {t.label}
                            </button>
                        ))}
                    </div>

                    {/* Body */}
                    <div className="p-4 space-y-3">
                        {tab === 'website' && (
                            <>
                                <div>
                                    <label htmlFor="learn-src-url" className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1 block">Website address</label>
                                    <input
                                        id="learn-src-url"
                                        type="url"
                                        value={url}
                                        onChange={e => setUrl(e.target.value)}
                                        placeholder="https://your-business.com/menu"
                                        className={inputCls}
                                    />
                                </div>
                                <button
                                    onClick={() => setOfficial(v => !v)}
                                    className={cn(
                                        'w-full flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer',
                                        official ? 'border-[#c5f04a]/25 bg-[#c5f04a]/[0.05]' : 'border-white/[0.06] bg-white/[0.02]',
                                    )}
                                >
                                    <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: official ? ACCENT : '#737373' }} />
                                    <span className="min-w-0">
                                        <span className="block text-[11.5px] font-semibold text-neutral-200">This is my official business website</span>
                                        <span className="block text-[9.5px] text-neutral-600">Official sites are trusted more than arbitrary pages</span>
                                    </span>
                                </button>
                                <p className="text-[9.5px] text-neutral-600 leading-relaxed">
                                    Auto Learn reads this page on every pass (JavaScript-rendered pages included) and only re-processes it when the content changes.
                                </p>
                            </>
                        )}

                        {tab === 'file' && (
                            <>
                                <label
                                    htmlFor="learn-src-file"
                                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-6 cursor-pointer hover:border-[#c5f04a]/30 transition-colors"
                                >
                                    <UploadCloud className="w-6 h-6" style={{ color: ACCENT }} />
                                    <span className="text-[11.5px] font-semibold text-neutral-200">
                                        {file ? file.name : 'Choose a document'}
                                    </span>
                                    {/* Keep in step with LEARNING_FILE_MIME_TYPES in auto_learn.ts. */}
                                    <span className="text-[9.5px] text-neutral-600">PDF, PNG, JPEG, WebP, plain text, Markdown, or CSV · max 10 MB</span>
                                    <input
                                        id="learn-src-file"
                                        type="file"
                                        accept={[...LEARNING_FILE_MIME_TYPES].join(',')}
                                        className="sr-only"
                                        onChange={e => {
                                            const f = e.target.files?.[0] || null;
                                            setErrorMsg(null);
                                            if (f && f.size > LEARNING_FILE_MAX_BYTES) {
                                                setErrorMsg('Files must be 10 MB or smaller');
                                                setFile(null);
                                                return;
                                            }
                                            setFile(f);
                                        }}
                                    />
                                </label>
                                <p className="text-[9.5px] text-neutral-600 leading-relaxed">
                                    Menus, price sheets, catalogs, policies, FAQs — Auto Learn extracts the facts and links every card back to this document. Replacing a file keeps the history of what was learned from it.
                                </p>
                            </>
                        )}

                        {errorMsg && (
                            <p className="text-[11px] text-[#f0564a] rounded-lg bg-[#f0564a]/[0.06] border border-[#f0564a]/15 px-3 py-2">{errorMsg}</p>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-2 p-4 pt-0">
                        <button onClick={requestClose} disabled={busy} className="text-[12px] font-semibold text-neutral-400 hover:text-white px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                            Cancel
                        </button>
                        <button
                            onClick={submit}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 text-[12px] font-bold px-4 py-2 rounded-xl text-[#0a0b0d] transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            style={{ backgroundColor: ACCENT }}
                        >
                            {busy ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> {tab === 'file' ? 'Uploading…' : 'Adding…'}</> : 'Add source'}
                        </button>
                    </div>
                </motion.div>
            </motion.div>
        </ModalPortal>
    );
}
