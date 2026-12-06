import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Folder, FileText, Plus, X, UploadCloud, ChevronRight, PenTool, Loader2, Save, AlertCircle } from 'lucide-react';
import { cn } from '../../../../../utils/cn';
import { Button } from '../../../../../global/components/ui/Button';
import { Select } from '../../../../../global/components/ui/Select';
import { useToast } from '../../../../../global/contexts/ToastContext';
import { UnsavedChangesBanner } from '../../../../../global/UnsavedChangesBanner';

interface VirtualFile {
    path: string;
    content: string;
}

interface ToolboxEditorProps {
    onSave: (name: string, files: VirtualFile[], description: string, category: string, scope: 'all' | 'dashboard_agent' | 'outside_agent') => Promise<void>;
    isUploading: boolean;
    uploadError: string | null;
}

export function ToolboxEditor({ onSave, isUploading, uploadError }: ToolboxEditorProps) {
    const [skillName, setSkillName] = useState('');
    const [skillDescription, setSkillDescription] = useState('');
    const [skillCategory, setSkillCategory] = useState('General');
    const [skillScope, setSkillScope] = useState<'all' | 'dashboard_agent' | 'outside_agent'>('all');
    const [files, setFiles] = useState<VirtualFile[]>([{ path: 'SKILL.md', content: '' }]);
    const [activeFileIndex, setActiveFileIndex] = useState(0);
    const [newFilePath, setNewFilePath] = useState('');
    const [isCreatingFile, setIsCreatingFile] = useState(false);
    const { toast, error } = useToast();

    const activeFile = files[activeFileIndex];

    const isDirty = skillName.trim().length > 0 || skillDescription.trim().length > 0 || files.some(f => f.content.trim().length > 0) || files.length > 1;

    const handleContentChange = (content: string) => {
        const newFiles = [...files];
        const file = newFiles[activeFileIndex];
        file.content = content;
        setFiles(newFiles);

        // Auto-extract frontmatter if editing SKILL.md
        if (file.path.toLowerCase() === 'skill.md') {
            const nameMatch = content.match(/^name:\s*(.+)$/im);
            const descMatch = content.match(/^description:\s*(.+)$/im);
            const catMatch = content.match(/^category:\s*(.+)$/im);

            if (nameMatch && !skillName) setSkillName(nameMatch[1].trim().substring(0, 100));
            if (descMatch && !skillDescription) setSkillDescription(descMatch[1].trim().substring(0, 1500));
            if (catMatch) {
                const cat = catMatch[1].trim();
                if (cat && skillCategory === 'General') {
                    setSkillCategory(cat.substring(0, 50));
                }
            }

            // Allow parsing `scope: dashboard_agent` via frontmatter if needed
            const scopeMatch = content.match(/^scope:\s*(all|dashboard_agent|outside_agent)$/im);
            if (scopeMatch) {
                setSkillScope(scopeMatch[1].trim() as 'all' | 'dashboard_agent' | 'outside_agent');
            }
        }
    };

    const handleCreateFile = () => {
        if (!newFilePath.trim()) {
            setIsCreatingFile(false);
            return;
        }

        let cleanPath = newFilePath.trim();
        // They can specify folders using slashes e.g. "folder/filename.md"
        // If there's no extension provided at all, default to .md
        if (!cleanPath.includes('.')) {
            cleanPath += '.md';
        }

        if (files.some(f => f.path.toLowerCase() === cleanPath.toLowerCase())) {
            toast('File already exists in this skill.', { type: 'warning' });
            return;
        }

        if (files.length >= 25) {
            error('You can only have a maximum of 25 files per skill.');
            return;
        }

        setFiles([...files, { path: cleanPath, content: '' }]);
        setActiveFileIndex(files.length); // select the new file
        setNewFilePath('');
        setIsCreatingFile(false);
    };

    const handleDeleteFile = (e: React.MouseEvent, index: number) => {
        e.stopPropagation();
        if (files.length === 1) {
            toast('You must have at least one file (SKILL.md is required).', { type: 'warning' });
            return;
        }

        const fileToDelete = files[index];
        if (fileToDelete.path.toLowerCase() === 'skill.md') {
            toast('SKILL.md is required and cannot be deleted.', { type: 'warning' });
            return;
        }

        const newFiles = files.filter((_, i) => i !== index);
        setFiles(newFiles);
        if (activeFileIndex >= newFiles.length) {
            setActiveFileIndex(newFiles.length - 1);
        } else if (activeFileIndex === index) {
            setActiveFileIndex(Math.max(0, index - 1));
        } else if (activeFileIndex > index) {
            setActiveFileIndex(activeFileIndex - 1);
        }
    };

    const handleSave = () => {
        if (!skillName.trim()) {
            error('Please enter a Skill Name.');
            return;
        }
        const hasSkillMd = files.some(f => f.path.toLowerCase() === 'skill.md');
        if (!hasSkillMd) {
            error('A SKILL.md file is required.');
            return;
        }

        const maxFileExceeded = files.some(f => f.content.length > 15000);
        if (maxFileExceeded) {
            error('One or more files exceed the 15,000 character limit.');
            return;
        }

        const totalLength = files.reduce((acc, f) => acc + f.content.length, 0);
        if (totalLength > 375000) { // max 25 files * 15000 chars = 375000
            error('Total skill size exceeds the allowed system limits.');
            return;
        }

        onSave(skillName, files, skillDescription, skillCategory, skillScope);
    };

    const handleReset = () => {
        setSkillName('');
        setSkillDescription('');
        setSkillCategory('General');
        setSkillScope('all');
        setFiles([{ path: 'SKILL.md', content: '' }]);
        setActiveFileIndex(0);
        setNewFilePath('');
        setIsCreatingFile(false);
    };

    return (
        <div className="flex flex-col md:flex-row border border-white/[0.08] bg-black/20 rounded-xl overflow-hidden min-h-[600px] md:min-h-[500px]">
            {/* Sidebar File Explorer */}
            <div className="w-full md:w-64 bg-[#0b0b0c] border-b md:border-b-0 md:border-r border-white/[0.08] flex flex-col shrink-0">
                <div className="p-4 border-b border-white/[0.08]">
                    <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">Skill Configuration</h3>
                    <div className="space-y-3">
                        <input
                            type="text"
                            maxLength={100}
                            value={skillName}
                            onChange={(e) => setSkillName(e.target.value)}
                            placeholder="Skill Name (e.g. Sales Expert)"
                            className="w-full bg-black/40 border border-white/[0.1] rounded-md px-3 py-1.5 text-xs text-neutral-200 outline-none focus:border-white/[0.2] transition-colors"
                        />
                        <textarea
                            value={skillDescription}
                            maxLength={1500}
                            onChange={(e) => setSkillDescription(e.target.value)}
                            placeholder="Brief description of what this skill does..."
                            rows={3}
                            className="w-full bg-black/40 border border-white/[0.1] rounded-md px-3 py-1.5 text-xs text-neutral-200 outline-none focus:border-white/[0.2] transition-colors resize-none"
                        />
                        <input
                            type="text"
                            maxLength={50}
                            value={skillCategory}
                            onChange={(e) => setSkillCategory(e.target.value)}
                            placeholder="Category (e.g. Sales)"
                            className="w-full bg-black/40 border border-white/[0.1] rounded-md px-3 py-1.5 text-xs text-neutral-200 outline-none focus:border-white/[0.2] transition-colors"
                        />
                        <div className="w-full">
                            <Select
                                value={skillScope}
                                onChange={(v) => setSkillScope(v as 'all' | 'dashboard_agent' | 'outside_agent')}
                                options={[
                                    { value: 'all', label: 'Scope: All Agents' },
                                    { value: 'dashboard_agent', label: 'Scope: Dashboard Only' },
                                    { value: 'outside_agent', label: 'Scope: Messenger/IG Only' }
                                ]}
                                className="w-full text-xs shadow-none"
                            />
                        </div>
                    </div>
                </div>

                <div className="p-4 flex-1 flex flex-col max-h-[250px] md:max-h-none">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] uppercase font-bold text-neutral-500 tracking-wider">Explorer</span>
                        <button
                            onClick={() => setIsCreatingFile(true)}
                            className="p-1 hover:bg-white/[0.08] rounded text-neutral-400 hover:text-neutral-200 transition-colors"
                        >
                            <Plus className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    <div className="space-y-1 flex-1 overflow-y-auto pr-2 custom-scrollbar">
                        {files.map((file, i) => (
                            <div
                                key={i}
                                onClick={() => setActiveFileIndex(i)}
                                className={cn(
                                    "flex items-center justify-between group cursor-pointer px-2 py-1.5 rounded-md text-xs transition-colors",
                                    activeFileIndex === i ? "bg-white/[0.08] text-neutral-200" : "text-neutral-400 hover:bg-white/[0.04] hover:text-neutral-300"
                                )}
                            >
                                <div className="flex items-center gap-2 truncate">
                                    <FileText className="w-3.5 h-3.5 flex-shrink-0 text-emerald-500/70" />
                                    <span className="truncate">{file.path}</span>
                                </div>
                                {file.path.toLowerCase() !== 'skill.md' && (
                                    <button
                                        onClick={(e) => handleDeleteFile(e, i)}
                                        className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-red-500/20 text-neutral-500 hover:text-red-400 rounded transition-all"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                )}
                            </div>
                        ))}

                        {isCreatingFile && (
                            <div className="flex items-center gap-2 px-2 py-1.5 bg-black/40 border border-white/[0.1] rounded-md mt-1">
                                <FileText className="w-3.5 h-3.5 text-neutral-500" />
                                <input
                                    autoFocus
                                    type="text"
                                    value={newFilePath}
                                    onChange={(e) => setNewFilePath(e.target.value)}
                                    onBlur={handleCreateFile}
                                    onKeyDown={(e) => e.key === 'Enter' && handleCreateFile()}
                                    placeholder="folder/filename.md"
                                    className="bg-transparent text-xs text-neutral-200 outline-none w-full"
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Editor Area */}
            <div className="flex-1 flex flex-col bg-[#0b0b0c] min-h-[400px] md:min-h-0">
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] bg-white/[0.01]">
                    <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
                        <FileText className="w-4 h-4 text-emerald-500/70" />
                        {activeFile.path}
                    </div>
                    <div className="flex items-center gap-4">
                        <span className={cn(
                            "text-xs font-mono",
                            activeFile.content.length > 15000 ? "text-red-400" : "text-neutral-500"
                        )}>
                            {activeFile.content.length} / 15000 chars
                        </span>
                    </div>
                </div>

                <div className="flex-1 p-0 relative">
                    <textarea
                        value={activeFile.content}
                        onChange={(e) => handleContentChange(e.target.value)}
                        placeholder="Write your file contents here..."
                        className="absolute inset-0 w-full h-full bg-transparent text-sm text-neutral-300 font-mono p-4 outline-none resize-none custom-scrollbar"
                    />
                </div>

                {uploadError && (
                    <div className="px-4 py-2 bg-red-500/10 border-t border-red-500/20 text-xs text-red-400 flex items-center gap-2">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {uploadError}
                    </div>
                )}
            </div>

            <UnsavedChangesBanner
                isOpen={isDirty}
                isSaving={isUploading}
                onSave={handleSave}
                onReset={handleReset}
            />
        </div>
    );
}
