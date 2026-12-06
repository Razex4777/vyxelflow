/**
 * ArchitectureViewer.tsx
 * Two-pane file viewer for the skill detail page.
 * Shows a file sidebar + content/editor area for custom skills,
 * and a read-only prompt block for platform skills.
 */

import { motion, AnimatePresence } from 'framer-motion';
import { FileText, FolderOpen, Maximize2, Minimize2 } from 'lucide-react';
import type { AgentSkill, UserCustomSkill } from '../types';
import { cn } from '../../../../../utils/cn';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useState } from 'react';

// ─── Constants ────────────────────────────────────────────────────────────────
const MAX_FILE_CHARS = 15_000;

// ─── Props ────────────────────────────────────────────────────────────────────
export interface ArchitectureViewerProps {
    isCustom: boolean;
    customSkill: UserCustomSkill | null;
    platformSkill: AgentSkill | null;
    customSkillFiles: string[];
    customContentMap: Record<string, string> | null;
    currentFileToView: string | null;
    setActiveFile: (f: string) => void;
    isEditing: boolean;
    getFileContent: (f: string) => string;
    onContentChange: (f: string, v: string) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────
export function ArchitectureViewer({
    isCustom, customSkill, platformSkill, customSkillFiles,
    customContentMap, currentFileToView, setActiveFile,
    isEditing, getFileContent, onContentChange,
}: ArchitectureViewerProps) {
    const [isExpanded, setIsExpanded] = useState(false);

    const hasFiles = customContentMap && Object.keys(customContentMap).length > 0;
    const skillName = customSkill?.name || platformSkill?.display_name || 'Skill';
    const filesList = customSkillFiles && customSkillFiles.length > 0 ? customSkillFiles : (customContentMap ? Object.keys(customContentMap) : []);

    if (hasFiles) {
        return (
            <div className={cn(
                "bg-[#0b0b0c] border border-white/[0.08] rounded-xl overflow-hidden shadow-2xl transition-all duration-300",
                isExpanded ? "fixed inset-4 z-50 flex flex-col" : "relative"
            )}>
                <div className={cn(
                    "flex flex-col md:flex-row",
                    isExpanded ? "flex-1 min-h-0" : "min-h-[420px]"
                )}>
                    {/* File Sidebar */}
                    <div className="md:w-56 bg-white/[0.02] border-b md:border-b-0 md:border-r border-white/[0.06] p-3 flex flex-col gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-neutral-300 pb-2 border-b border-white/[0.06]">
                            <FolderOpen className="w-4 h-4 text-emerald-500" />
                            <span className="truncate">{skillName}</span>
                        </div>
                        <div className="space-y-0.5 flex-1 overflow-y-auto custom-scrollbar">
                            {filesList.length > 0 ? (
                                filesList.map((file, i) => {
                                    const isSelected = currentFileToView === file;
                                    return (
                                        <button
                                            key={i}
                                            onClick={() => setActiveFile(file)}
                                            className={cn(
                                                "w-full flex items-center gap-2 text-xs px-2 py-1.5 rounded-md transition-colors text-left truncate",
                                                isSelected
                                                    ? "bg-white/[0.08] text-neutral-200"
                                                    : "text-neutral-500 hover:text-neutral-300 hover:bg-white/[0.04]"
                                            )}
                                        >
                                            <FileText className={cn(
                                                "w-3.5 h-3.5 flex-shrink-0",
                                                isSelected ? "text-emerald-500/70" : "text-neutral-600"
                                            )} />
                                            <span className="truncate">{file}</span>
                                        </button>
                                    );
                                })
                            ) : (
                                <p className="text-xs text-neutral-500 italic px-2">No files provided.</p>
                            )}
                        </div>
                    </div>

                    {/* Content / Editor Area */}
                    <div className="flex-1 flex flex-col bg-[#0b0b0c] relative">
                        {currentFileToView && customContentMap ? (
                            <>
                                {/* Tab bar */}
                                <div className="flex items-center justify-between px-4 py-2 border-b border-white/[0.06] bg-white/[0.01]">
                                    <div className="flex items-center gap-2">
                                        <FileText className="w-3.5 h-3.5 text-emerald-500/60" />
                                        <span className="text-[10px] text-neutral-500 font-mono uppercase tracking-widest">
                                            {currentFileToView}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        {isEditing && (
                                            <span className={cn(
                                                "text-[10px] font-mono tabular-nums",
                                                getFileContent(currentFileToView).length > MAX_FILE_CHARS
                                                    ? "text-red-400"
                                                    : "text-neutral-600"
                                            )}>
                                                {getFileContent(currentFileToView).length.toLocaleString()} / {MAX_FILE_CHARS.toLocaleString()}
                                            </span>
                                        )}
                                        <button
                                            onClick={() => setIsExpanded(!isExpanded)}
                                            className="p-1 rounded bg-white/[0.04] hover:bg-white/[0.08] text-neutral-400 hover:text-neutral-200 transition-colors"
                                            title={isExpanded ? "Collapse" : "Expand"}
                                        >
                                            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                                        </button>
                                    </div>
                                </div>

                                {/* Content body */}
                                <AnimatePresence mode="wait">
                                    {isEditing ? (
                                        <motion.div
                                            key="editor"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            transition={{ duration: 0.15 }}
                                            className="flex-1 relative"
                                        >
                                            <textarea
                                                value={getFileContent(currentFileToView)}
                                                onChange={(e) => onContentChange(currentFileToView, e.target.value)}
                                                spellCheck={false}
                                                className="absolute inset-0 w-full h-full bg-transparent text-xs text-neutral-300 font-mono p-4 outline-none resize-none leading-relaxed custom-scrollbar placeholder:text-neutral-700"
                                                placeholder="Write your file content here…"
                                            />
                                        </motion.div>
                                    ) : (
                                        <motion.div
                                            key="preview"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            transition={{ duration: 0.15 }}
                                            className="p-4 flex-1 overflow-auto custom-scrollbar"
                                        >
                                            {currentFileToView.endsWith('.md') && getFileContent(currentFileToView).trim() ? (
                                                <div className="prose prose-invert prose-sm max-w-none prose-headings:font-medium prose-p:text-neutral-300 prose-a:text-blue-400 hover:prose-a:text-blue-300 prose-code:text-emerald-400 prose-code:bg-emerald-400/10 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-pre:bg-white/[0.03] prose-pre:border prose-pre:border-white/[0.05]">
                                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                        {getFileContent(currentFileToView)}
                                                    </ReactMarkdown>
                                                </div>
                                            ) : (
                                                <pre className="text-xs text-neutral-300 leading-relaxed font-mono whitespace-pre-wrap">
                                                    {getFileContent(currentFileToView) || <span className="text-neutral-600 italic">Empty file</span>}
                                                </pre>
                                            )}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </>
                        ) : (
                            <div className="flex items-center justify-center flex-1 text-sm text-neutral-600 italic">
                                Select a file to view its contents
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    if (platformSkill) {
        return (
            <div className="bg-[#0b0b0c] border border-white/[0.08] rounded-xl overflow-hidden p-5 space-y-4">
                <div className="bg-white/[0.02] border border-white/[0.05] rounded-xl p-4">
                    <p className="text-[10px] text-neutral-500 font-mono uppercase tracking-widest mb-2">System Prompt Extension</p>
                    <p className="text-xs text-neutral-300 leading-relaxed font-mono whitespace-pre-wrap">
                        {platformSkill.file_manifest?.file_contents?.["SKILL.md"] || "No main skill file available."}
                    </p>
                </div>
            </div>
        );
    }

    return null;
}
