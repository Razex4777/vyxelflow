/**
 * CustomSkillsSection.tsx
 * Drag-and-drop upload zone for skill FOLDERS or Manual Creation Toolbox.
 * Folders strictly accept .md files (max 10), each max 2000 chars.
 * Animated with framer-motion — no page reload.
 */

import { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UploadCloud, Folder, Trash2, Loader2, AlertCircle, FileText, ChevronRight, PenTool } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { createUserCustomSkill, deleteUserCustomSkill } from '../../../../../supabase/agent_skills';
import { Button } from '../../../../../global/components/ui/Button';
import { useToast } from '../../../../../global/contexts/ToastContext';
import type { UserCustomSkill } from '../types';
import { ToolboxEditor } from './ToolboxEditor';

interface CustomSkillsSectionProps {
    customSkills: UserCustomSkill[];
    onRefresh: () => Promise<void>;
    onClickSkill?: (skill: UserCustomSkill) => void;
}

/** Recursively read all files from a FileSystemDirectoryEntry */
async function readDirectoryEntry(dirEntry: FileSystemDirectoryEntry): Promise<{ path: string; file: File }[]> {
    const results: { path: string; file: File }[] = [];

    const readEntries = (reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> =>
        new Promise((resolve, reject) => reader.readEntries(resolve, reject));

    const readFile = (fileEntry: FileSystemFileEntry): Promise<File> =>
        new Promise((resolve, reject) => fileEntry.file(resolve, reject));

    const traverse = async (entry: FileSystemEntry, basePath: string) => {
        if (entry.isFile) {
            // Ignore hidden files and binaries
            const isBinary = /\.(png|jpe?g|gif|ico|webp|zip|tar|gz|pdf)$/i.test(entry.name);
            const isHidden = entry.name.startsWith('.');
            if (!isBinary && !isHidden) {
                const file = await readFile(entry as FileSystemFileEntry);
                results.push({ path: basePath + entry.name, file });
            }
        } else if (entry.isDirectory) {
            const reader = (entry as FileSystemDirectoryEntry).createReader();
            let batch = await readEntries(reader);
            while (batch.length > 0) {
                for (const child of batch) {
                    await traverse(child, basePath + entry.name + '/');
                }
                batch = await readEntries(reader);
            }
        }
    };

    const reader = dirEntry.createReader();
    let batch = await readEntries(reader);
    while (batch.length > 0) {
        for (const entry of batch) {
            await traverse(entry, '');
        }
        batch = await readEntries(reader);
    }

    return results;
}

// ── Animations ──────────────────────────────────────────────────
const itemVariants = {
    hidden: { opacity: 0, y: 12, scale: 0.97 },
    visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.25, ease: 'easeOut' } },
    exit: { opacity: 0, x: -20, scale: 0.95, transition: { duration: 0.2 } },
};

const dropzoneVariants = {
    idle: { scale: 1, borderColor: 'rgba(255,255,255,0.08)' },
    hover: { scale: 1.01, borderColor: 'rgba(255,255,255,0.25)' },
};

export function CustomSkillsSection({ customSkills, onRefresh, onClickSkill }: CustomSkillsSectionProps) {
    const [creationMode, setCreationMode] = useState<'upload' | 'manual'>('upload');
    const [isDragging, setIsDragging] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
    const { toast, error, success } = useToast();

    // ── Helper: limit validation ──
    const analyzeFiles = async (files: { path: string; file: File }[]): Promise<{ path: string; content: string }[] | null> => {
        const textFiles = files.filter(f => {
            const isBinary = /\.(png|jpe?g|gif|ico|webp|zip|tar|gz|pdf)$/i.test(f.file.name);
            const isHidden = f.file.name.startsWith('.');
            return !isBinary && !isHidden;
        });

        if (textFiles.length > 25) {
            error(`Too many files (${textFiles.length}). Maximum allowed is 25.`);
            return null;
        }

        const validFiles: { path: string; content: string }[] = [];
        for (const f of textFiles) {
            const text = await f.file.text();
            if (text.length > 15000) {
                error(`File "${f.file.name}" exceeds the character limit of 15000. (Found ${text.length} chars)`);
                return null;
            }
            validFiles.push({ path: f.path, content: text });
        }

        const hasSkillMd = validFiles.some((f) => f.path.toLowerCase().endsWith('skill.md'));
        if (!hasSkillMd) {
            error('No SKILL.md found in the folder. Each skill folder must contain a SKILL.md file.');
            return null;
        }

        return validFiles;
    };

    // ── Drag handlers ─────────────────────────────────────────────
    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback(() => {
        setIsDragging(false);
    }, []);

    const handleDrop = useCallback(async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        setUploadError(null);
        setUploadedFiles([]);

        const items = Array.from(e.dataTransfer.items);

        for (const item of items) {
            const entry = item.webkitGetAsEntry?.();
            if (!entry) continue;

            if (entry.isDirectory) {
                // Folder drop
                const files = await readDirectoryEntry(entry as FileSystemDirectoryEntry);
                const validFiles = await analyzeFiles(files);
                if (!validFiles) return;

                setUploadedFiles(validFiles.map(f => f.path));
                await handleCreateSkill(entry.name, validFiles);
            } else if (entry.isFile && !/\.(png|jpe?g|gif|ico|webp|zip|tar|gz|pdf)$/i.test(entry.name)) {
                // Single file drop
                const file = e.dataTransfer.files[0];
                const validFiles = await analyzeFiles([{ path: entry.name, file }]);
                if (!validFiles) return;

                setUploadedFiles(validFiles.map(f => f.path));
                await handleCreateSkill(entry.name.replace(/\.[^/.]+$/, ''), validFiles);
            } else {
                error('Please drop a skill folder (containing SKILL.md). Binary and image files are ignored.');
            }
        }
    }, [onRefresh, error]);

    // Folder picker via input
    const handleFolderInput = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const rawFiles = Array.from(e.target.files ?? []);
        if (rawFiles.length === 0) return;

        setUploadError(null);

        // Get folder name from webkitRelativePath
        const firstPath = rawFiles[0]?.webkitRelativePath ?? '';
        const folderName = firstPath.split('/')[0] || 'Uploaded Skill';

        const filesData = rawFiles.map(f => ({ path: f.webkitRelativePath || f.name, file: f }));
        const validFiles = await analyzeFiles(filesData);

        if (!validFiles) {
            e.target.value = '';
            return;
        }

        setUploadedFiles(validFiles.map(f => f.path));
        await handleCreateSkill(folderName, validFiles);
        e.target.value = '';
    }, [onRefresh]);

    const handleCreateSkill = async (defaultName: string, fileList: { path: string; content: string }[]) => {
        setIsUploading(true);
        setUploadError(null);
        try {
            // Auto-extract frontmatter from SKILL.md
            const skillMdFile = fileList.find(f => f.path.toLowerCase().endsWith('skill.md'));

            let name = defaultName;
            let description = `Custom skill with ${fileList.length} file${fileList.length !== 1 ? 's' : ''}`;
            let category = 'General';
            let scope: 'all' | 'dashboard_agent' | 'outside_agent' = 'all';

            if (skillMdFile?.content) {
                const nameMatch = skillMdFile.content.match(/^name:\s*(.+)$/im);
                const descMatch = skillMdFile.content.match(/^description:\s*(.+)$/im);
                const catMatch = skillMdFile.content.match(/^category:\s*(.+)$/im);

                if (nameMatch?.[1]) name = nameMatch[1].trim().substring(0, 100);
                if (descMatch?.[1]) description = descMatch[1].trim().substring(0, 1500);
                if (catMatch?.[1]) {
                    const parsedCat = catMatch[1].trim().substring(0, 50);
                    if (parsedCat) category = parsedCat;
                }
            }

            const totalSize = fileList.reduce((acc, f) => acc + new Blob([f.content]).size, 0);

            const file_manifest = {
                main: fileList.find(f => f.path.toLowerCase().endsWith('skill.md'))?.path || fileList[0]?.path,
                resources: fileList.map(f => f.path),
                file_contents: fileList.reduce((acc, f) => ({ ...acc, [f.path]: f.content }), {})
            };

            await createUserCustomSkill(name, description, file_manifest, totalSize, category);
            await onRefresh();
            setUploadedFiles([]);
            success('Skill uploaded successfully!');
        } catch {
            error('Upload failed. Please try again.');
        } finally {
            setIsUploading(false);
        }
    };

    const handleManualCreate = async (name: string, files: { path: string, content: string }[], description?: string, category?: string) => {
        setIsUploading(true);
        setUploadError(null);
        try {
            const desc = description?.trim() || 'Manually written skill tool';
            const totalSize = files.reduce((acc, f) => acc + new Blob([f.content]).size, 0);

            const file_manifest = {
                main: files.find(f => f.path.toLowerCase() === 'skill.md')?.path || files[0].path,
                resources: files.map(f => f.path),
                file_contents: files.reduce((acc, f) => ({ ...acc, [f.path]: f.content }), {})
            };

            await createUserCustomSkill(name, desc, file_manifest, totalSize, category || 'General');
            await onRefresh();
            setCreationMode('upload'); // Switch back to view
            success('Skill created successfully!');
        } catch {
            error('Failed to save manual skill.');
        } finally {
            setIsUploading(false);
        }
    };

    const handleDelete = async (skillId: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (!window.confirm('Are you sure you want to delete this skill? This action cannot be undone.')) return;
        setDeleteId(skillId);
        try {
            await deleteUserCustomSkill(skillId);
            await onRefresh();
            toast('Skill deleted successfully', { type: 'info' });
        } catch {
            error('Failed to delete skill');
        } finally {
            setDeleteId(null);
        }
    };

    return (
        <section className="space-y-6">
            {/* Section header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-sm font-semibold text-neutral-200 font-orbitron">Custom Skills</h2>
                    <p className="text-xs text-neutral-600 mt-0.5">
                        Build your own skill tool visually or upload a complex architectural folder.
                    </p>
                </div>

                {/* Tab switch */}
                <div className="flex bg-white/[0.04] rounded-lg p-1 border border-white/[0.06]">
                    <button
                        onClick={() => setCreationMode('upload')}
                        className={cn(
                            "px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-200 flex items-center gap-1.5",
                            creationMode === 'upload' ? "bg-white/[0.08] text-neutral-100 shadow-sm" : "text-neutral-500 hover:text-neutral-300"
                        )}
                    >
                        <UploadCloud className="w-3.5 h-3.5" />
                        Upload Folder
                    </button>
                    <button
                        onClick={() => setCreationMode('manual')}
                        className={cn(
                            "px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-200 flex items-center gap-1.5",
                            creationMode === 'manual' ? "bg-white/[0.08] text-neutral-100 shadow-sm" : "text-neutral-500 hover:text-neutral-300"
                        )}
                    >
                        <PenTool className="w-3.5 h-3.5" />
                        Toolbox
                    </button>
                </div>
            </div>

            {/* Creation Area */}
            <AnimatePresence mode="wait">
                {creationMode === 'upload' ? (
                    <motion.div
                        key="upload"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                    >
                        <motion.div
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                            variants={dropzoneVariants}
                            animate={isDragging ? 'hover' : 'idle'}
                            whileHover="hover"
                            transition={{ duration: 0.2 }}
                            className={cn(
                                'relative flex flex-col items-center justify-center gap-3',
                                'rounded-xl border-2 border-dashed py-10 px-6 text-center cursor-pointer',
                                'transition-colors duration-150',
                                isDragging
                                    ? 'border-white/30 bg-white/[0.04]'
                                    : 'border-white/[0.08] bg-white/[0.01]',
                            )}
                        >
                            <motion.div
                                className="flex items-center justify-center w-10 h-10 rounded-xl bg-white/[0.04]"
                                animate={isUploading ? { rotate: 360 } : { rotate: 0 }}
                                transition={isUploading ? { repeat: Infinity, duration: 1.5, ease: 'linear' } : {}}
                            >
                                {isUploading ? (
                                    <Loader2 className="w-5 h-5 text-neutral-500 animate-spin" />
                                ) : (
                                    <UploadCloud className="w-5 h-5 text-neutral-500" />
                                )}
                            </motion.div>

                            <div>
                                <p className="text-sm font-medium text-neutral-300">
                                    {isDragging ? 'Drop your skill folder here' : 'Drag & drop a skill folder'}
                                </p>
                                <p className="text-xs text-neutral-600 mt-0.5">
                                    Folder must contain a SKILL.md file. Max 25 resources (code, scripts, txt, etc).
                                </p>
                            </div>

                            <label className="mt-1 cursor-pointer">
                                <input
                                    type="file"
                                    // @ts-expect-error webkitdirectory is non-standard
                                    webkitdirectory=""
                                    directory=""
                                    className="sr-only"
                                    onChange={handleFolderInput}
                                    disabled={isUploading}
                                />
                                <motion.span
                                    whileHover={{ scale: 1.03 }}
                                    whileTap={{ scale: 0.97 }}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium',
                                        'border border-white/[0.10] text-neutral-400 hover:text-neutral-100 hover:border-white/20',
                                        'transition-colors duration-150',
                                        isUploading && 'opacity-50 pointer-events-none',
                                    )}
                                >
                                    <Folder className="w-3 h-3" />
                                    Browse folder
                                </motion.span>
                            </label>

                            <AnimatePresence>
                                {uploadedFiles.length > 0 && (
                                    <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }}
                                        className="w-full max-w-xs mt-2"
                                    >
                                        <div className="bg-white/[0.03] rounded-lg p-2 space-y-0.5">
                                            {uploadedFiles.map((f) => (
                                                <p key={f} className="text-[10px] text-neutral-600 truncate flex items-center gap-1">
                                                    <FileText className="w-2.5 h-2.5 flex-shrink-0" />
                                                    {f}
                                                </p>
                                            ))}
                                            {uploadedFiles.length >= 8 && (
                                                <p className="text-[10px] text-neutral-700 italic">…and more</p>
                                            )}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            <AnimatePresence>
                                {uploadError && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 4 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -4 }}
                                        className="flex items-center gap-1.5 text-xs text-red-400 mt-1 max-w-sm text-center"
                                    >
                                        <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                                        <span>{uploadError}</span>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </motion.div>
                    </motion.div>
                ) : (
                    <motion.div
                        key="manual"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="bg-white/[0.01] rounded-xl"
                    >
                        <ToolboxEditor
                            onSave={handleManualCreate}
                            isUploading={isUploading}
                            uploadError={uploadError}
                        />
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Custom skill list — animated */}
            {customSkills.length > 0 && (
                <div className="space-y-2 mt-8">
                    <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wider mb-3 px-1 font-orbitron">Your Skills Library</h3>
                    <AnimatePresence mode="popLayout">
                        {customSkills.map((skill) => (
                            <motion.div
                                key={skill.id}
                                layout
                                variants={itemVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                                onClick={() => onClickSkill?.(skill)}
                                className={cn(
                                    "flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-white/[0.06] bg-white/[0.02] group",
                                    onClickSkill ? "cursor-pointer hover:bg-white/[0.04] transition-colors" : ""
                                )}
                            >
                                <div className="flex items-center gap-3 min-w-0 flex-1 pr-4">
                                    <motion.div
                                        whileHover={{ rotate: 5, scale: 1.1 }}
                                        className="flex-shrink-0"
                                    >
                                        <Folder className="w-4 h-4 text-emerald-500/80" />
                                    </motion.div>
                                    <div className="min-w-0 overflow-hidden flex-1">
                                        <p className="text-sm font-medium text-neutral-200 truncate pr-2">{skill.name}</p>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <p className={cn(
                                                'text-[10px] font-medium capitalize truncate block',
                                                skill.status === 'active' ? 'text-emerald-500/80' :
                                                    skill.status === 'error' ? 'text-red-400' :
                                                        'text-neutral-500'
                                            )}>
                                                {skill.status} • {(skill.total_size_bytes / 1024).toFixed(1)} KB
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <ChevronRight className="w-3.5 h-3.5 text-neutral-700 opacity-0 group-hover:opacity-100 transition-opacity" />
                                    <motion.button
                                        whileHover={{ scale: 1.1 }}
                                        whileTap={{ scale: 0.9 }}
                                        onClick={(e) => handleDelete(skill.id, e)}
                                        disabled={deleteId === skill.id}
                                        aria-label={`Delete ${skill.name}`}
                                        className="flex-shrink-0 p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-50"
                                    >
                                        {deleteId === skill.id ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <Trash2 className="w-3.5 h-3.5" />
                                        )}
                                    </motion.button>
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            )}
        </section>
    );
}
