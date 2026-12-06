/**
 * Studio · useUploadQueue hook
 * ─────────────────────────────────────────────────────────────────────────
 * Owns the in-memory list of upload jobs and orchestrates the 3-step
 * `studioService.uploadFile` flow per file. Used by both the global drop
 * overlay and the file-picker triggered by the Add menu.
 *
 * Razex Xelite — single responsibility: track + drive uploads.
 */

import { useCallback, useState } from 'react';
import { detectAssetType, studioService } from '../../../../../../supabase/studio';
import type { UploadJob } from '../components/UploadProgressDrawer';

const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB matches bucket limit
const AUTO_DISMISS_MS = 3500;

export function useUploadQueue(opts: {
    pageId: string | null;
    onUploaded: (assetId: string) => void;
    onError?: (msg: string) => void;
}) {
    const { pageId, onUploaded, onError } = opts;
    const [jobs, setJobs] = useState<UploadJob[]>([]);

    const dismiss = useCallback((id: string) => {
        setJobs((prev) => prev.filter((j) => j.id !== id));
    }, []);

    const enqueue = useCallback(
        async (files: File[] | FileList) => {
            if (!pageId) {
                onError?.('Select a page before uploading');
                return;
            }

            const list = Array.from(files);
            for (const file of list) {
                if (file.size > MAX_FILE_BYTES) {
                    onError?.(`${file.name} exceeds 100 MB`);
                    continue;
                }

                const jobId = `${Date.now()}_${file.name}_${Math.random().toString(36).slice(2, 8)}`;
                setJobs((prev) => [...prev, { id: jobId, file, progress: 0, status: 'uploading' }]);

                try {
                    const { assetId } = await studioService.uploadFile({
                        pageId,
                        file,
                        type: detectAssetType(file),
                        onProgress: (pct) =>
                            setJobs((prev) =>
                                prev.map((j) => (j.id === jobId ? { ...j, progress: pct } : j)),
                            ),
                    });

                    setJobs((prev) =>
                        prev.map((j) =>
                            j.id === jobId ? { ...j, status: 'finalizing', progress: 100 } : j,
                        ),
                    );

                    onUploaded(assetId);

                    setTimeout(() => {
                        setJobs((prev) =>
                            prev.map((j) => (j.id === jobId ? { ...j, status: 'done' } : j)),
                        );
                    }, 250);

                    setTimeout(() => {
                        setJobs((prev) => prev.filter((j) => j.id !== jobId));
                    }, AUTO_DISMISS_MS);
                } catch (err) {
                    const msg = err instanceof Error ? err.message : 'upload failed';
                    setJobs((prev) =>
                        prev.map((j) => (j.id === jobId ? { ...j, status: 'error', error: msg } : j)),
                    );
                    onError?.(msg);
                }
            }
        },
        [pageId, onUploaded, onError],
    );

    return { jobs, enqueue, dismiss };
}
