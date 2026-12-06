/**
 * Studio · Global Drop Overlay
 * ─────────────────────────────────────────────────────────────────────────
 * Listens to window-level dragenter/dragover/dragleave/drop and shows a
 * full-page "drop to upload" overlay while files are being dragged. Calls
 * back with `File[]` once the user releases.
 *
 * Razex Xelite — single responsibility component, render only.
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UploadCloud } from 'lucide-react';

interface GlobalDropOverlayProps {
    onFiles: (files: File[]) => void;
}

export const GlobalDropOverlay = ({ onFiles }: GlobalDropOverlayProps) => {
    const [active, setActive] = useState(false);
    const [counter, setCounter] = useState(0); // dragenter/leave is fragile; counter avoids flicker

    // Razex Xelite — keep a ref to the latest onFiles so the window-level
    // listeners don't get torn down + reattached every parent render.
    // The effect now has no callback dependency.
    const onFilesRef = useRef(onFiles);
    useEffect(() => {
        onFilesRef.current = onFiles;
    }, [onFiles]);

    useEffect(() => {
        function hasFiles(e: DragEvent): boolean {
            return Array.from(e.dataTransfer?.types ?? []).includes('Files');
        }

        const handleDragEnter = (e: DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            setCounter((c) => c + 1);
            setActive(true);
        };

        const handleDragOver = (e: DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        };

        const handleDragLeave = (e: DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            setCounter((c) => {
                const next = Math.max(0, c - 1);
                if (next === 0) setActive(false);
                return next;
            });
        };

        const handleDrop = (e: DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            setCounter(0);
            setActive(false);
            const files = Array.from(e.dataTransfer?.files ?? []);
            if (files.length) onFilesRef.current(files);
        };

        window.addEventListener('dragenter', handleDragEnter);
        window.addEventListener('dragover', handleDragOver);
        window.addEventListener('dragleave', handleDragLeave);
        window.addEventListener('drop', handleDrop);

        return () => {
            window.removeEventListener('dragenter', handleDragEnter);
            window.removeEventListener('dragover', handleDragOver);
            window.removeEventListener('dragleave', handleDragLeave);
            window.removeEventListener('drop', handleDrop);
        };
    }, []);

    return (
        <AnimatePresence>
            {active && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-md pointer-events-none flex items-center justify-center p-8"
                >
                    <motion.div
                        initial={{ scale: 0.96, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.96, opacity: 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="relative max-w-md w-full rounded-3xl border-2 border-dashed border-orange-300/[0.50] bg-orange-300/[0.06] p-10 text-center"
                    >
                        <motion.div
                            animate={{ y: [0, -6, 0] }}
                            transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
                            className="w-14 h-14 rounded-2xl bg-orange-300/[0.16] border border-orange-300/[0.30] flex items-center justify-center mx-auto mb-4"
                        >
                            <UploadCloud className="w-7 h-7 text-orange-100" strokeWidth={1.6} />
                        </motion.div>
                        <h2 className="text-[18px] font-bold text-white mb-1.5">Drop to upload</h2>
                        <p className="text-[13px] text-white/65">
                            Videos, images, audio, PDFs · up to 100 MB each
                        </p>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
