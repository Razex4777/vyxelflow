/**
 * SkillDetail.tsx
 * Route-based detail page for viewing a skill's full architecture and information.
 * Located at /dashboard/skills/:slug
 *
 * For custom skills: allows inline editing of file contents with save/discard.
 * For platform skills: read-only view of the system prompt extension.
 */

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Code2, AlertTriangle, Pencil, Eye, Trash2, Download, Wand2, CheckCircle2, XCircle } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '../../../../global/components/ui/Button';
import { Badge } from '../../../../global/components/ui/Badge';
import CrystalLoader from '../../../../global/components/ui/CrystalLoader';
import { Select } from '../../../../global/components/ui/Select';
import UnsavedChangesBanner from '../../../../global/UnsavedChangesBanner';
import { useToast } from '../../../../global/contexts/ToastContext';
import { useSkills } from './hooks/useSkills';
import { usePlanLimits } from '../../../../services/billing/hooks/usePlanLimits';
import { updateUserCustomSkill, deleteUserCustomSkill } from '../../../../supabase/agent_skills';
import { supabase } from '../../../../supabase/index';
import { generateNonStream } from '../../dashboard_agent/services/gemini-client';
import { ArchitectureViewer } from './components/ArchitectureViewer';
import { COLOR_MAP, CATEGORY_DEFAULTS } from './types';
import type { AgentSkill, UserCustomSkill } from './types';
import { cn } from '../../../../utils/cn';

// Minimal mapped icons
import {
    ShoppingBag, Zap, Heart, Shield, UserCheck,
    MessageSquare, Calendar, Globe, Lock, TrendingUp, Sparkles, FolderOpen
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
    ShoppingBag, Zap, Heart, Shield, UserCheck,
    MessageSquare, Calendar, Globe, Lock, TrendingUp, Sparkles, FolderOpen
};

// ─── Constants ────────────────────────────────────────────────────────────────
const MAX_FILE_CHARS = 15_000;

export default function SkillDetail() {
    const { slug } = useParams<{ slug: string }>();
    const navigate = useNavigate();
    const { toast, error: toastError } = useToast();

    const {
        platformSkills, customSkills, activeSkillSlugs,
        toggleSkill, setSkillScope, isLoading, isInitialized, isDirty, isSaving,
        saveChanges, discardChanges, refetchCustomSkills
    } = useSkills();

    const [platformSkill, setPlatformSkill] = useState<AgentSkill | null>(null);
    const [customSkill, setCustomSkill] = useState<UserCustomSkill | null>(null);
    const [activeFile, setActiveFile] = useState<string | null>(null);
    const [isResolving, setIsResolving] = useState(true);

    const { planName } = usePlanLimits();
    const PLAN_RANK: Record<string, number> = { 
        'Starter': 0, 
        'Lite': 1, 'Lite Annual': 1, 
        'Pro': 2, 'Pro Annual': 2, 
        'Business': 3, 'Business Annual': 3,
        'Enterprise': 3, 'Enterprise Annual': 3 
    };
    const userRank = PLAN_RANK[planName] ?? 0;
    const reqRank = PLAN_RANK[platformSkill?.requires_plan || 'Starter'] ?? 0;
    const isPlatformLocked = !customSkill && reqRank > userRank;

    // ── Edit State ────────────────────────────────────────────────
    const [editedContents, setEditedContents] = useState<Record<string, string>>({});
    const [isEditing, setIsEditing] = useState(false);
    const [isSavingEdit, setIsSavingEdit] = useState(false);

    // Meta edit state
    const [editName, setEditName] = useState('');
    const [editDesc, setEditDesc] = useState('');
    const [editCategory, setEditCategory] = useState('General');
    const [isEditingMeta, setIsEditingMeta] = useState(false);
    const [isSummarizing, setIsSummarizing] = useState(false);
    const [aiSummary, setAiSummary] = useState<string | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const isCustom = !!customSkill;

    // Determine if we found a platform or custom skill
    useEffect(() => {
        if (!slug) {
            setIsResolving(false);
            return;
        }
        if (isLoading) {
            setIsResolving(true);
            return;
        }

        const pSkill = platformSkills.find(s => s.skill_slug === slug);
        if (pSkill) {
            setPlatformSkill(pSkill);
            setCustomSkill(null);
            setIsResolving(false);
            return;
        }

        const cSkill = customSkills.find(s => s.id === slug || s.name.toLowerCase().replace(/\s+/g, '-') === slug);
        if (cSkill) {
            setCustomSkill(cSkill);
            setPlatformSkill(null);
            setIsResolving(false);
            return;
        }

        setPlatformSkill(null);
        setCustomSkill(null);
        setIsResolving(false);
    }, [slug, platformSkills, customSkills, isLoading]);

    // ── Parse skill file data ──────────────────────────────
    const { parsedDescription, skillFiles, skillContentMap, isPublicPlatformSkill } = useMemo(() => {
        const skill = customSkill || platformSkill;
        let desc = skill?.description || '';
        let files: string[] = [];
        let contentMap: Record<string, string> | null = null;
        let isPublic = false;

        if (!skill) return { parsedDescription: desc, skillFiles: files, skillContentMap: contentMap, isPublicPlatformSkill: isPublic };

        if (platformSkill && platformSkill.is_built_in === false) {
            isPublic = true;
        }

        // Old format – description was JSON blob
        try {
            if (desc && desc.startsWith('{')) {
                const data = JSON.parse(desc);
                desc = data.description || desc;
                files = data.files || [];
            }
        } catch { /* ignore */ }

        // Newer format using file_manifest
        const manifest = (skill as any).file_manifest;
        if (manifest) {
            if (manifest.resources) {
                files = manifest.resources;
            }
            if (manifest.file_contents) {
                contentMap = manifest.file_contents;
            }
        }

        return { parsedDescription: desc, skillFiles: files, skillContentMap: contentMap, isPublicPlatformSkill: isPublic };
    }, [customSkill, platformSkill]);

    // Currently viewed file – default to first file when none selected
    const currentFileToView = activeFile || (skillContentMap ? Object.keys(skillContentMap)[0] : null);

    // Reset edit state when switching skill
    useEffect(() => {
        setEditedContents({});
        setIsEditing(false);
        setIsEditingMeta(false);
        setActiveFile(null);
    }, [slug]);

    useEffect(() => {
        if (!isEditingMeta) {
            if (isCustom && customSkill) {
                setEditName(customSkill.name || '');
                setEditDesc(parsedDescription || '');
                setEditCategory(customSkill.category || 'General');
            } else if (isPublicPlatformSkill && platformSkill) {
                // Not allowed to edit platform skills
                setEditName(platformSkill.display_name || '');
                setEditDesc(parsedDescription || '');
                setEditCategory(platformSkill.category || 'General');
            }
        }
    }, [customSkill, platformSkill, parsedDescription, isEditingMeta, isCustom, isPublicPlatformSkill]);

    // ── Edit Helpers ──────────────────────────────────────────────
    const getFileContent = useCallback((fileName: string): string => {
        if (editedContents[fileName] !== undefined) return editedContents[fileName];
        return skillContentMap?.[fileName] ?? '';
    }, [editedContents, skillContentMap]);

    const handleContentChange = useCallback((fileName: string, value: string) => {
        setEditedContents(prev => ({ ...prev, [fileName]: value }));
    }, []);

    const isEditDirty = useMemo(() => {
        if (!skillContentMap) return false;
        
        const safelyTrim = (val: any) => (val || '').toString().trim();

        if (isCustom) {
            const metaChanged = (
                safelyTrim(editName) !== safelyTrim(customSkill?.name) ||
                safelyTrim(editDesc) !== safelyTrim(parsedDescription) ||
                safelyTrim(editCategory) !== safelyTrim(customSkill?.category || 'General')
            );
            const filesChanged = Object.keys(editedContents).some(
                key => editedContents[key] !== (skillContentMap[key] ?? '')
            );
            return metaChanged || filesChanged;
        }
        return false;
    }, [editedContents, skillContentMap, editName, editDesc, editCategory, isCustom, customSkill, parsedDescription]);

    const handleSaveEdits = useCallback(async () => {
        if (!skillContentMap || !isEditDirty) return;

        if (isCustom && customSkill) {
            // Validate character limits
            for (const [key, val] of Object.entries(editedContents)) {
                if (val.length > MAX_FILE_CHARS) {
                    toastError(`File "${key}" exceeds ${MAX_FILE_CHARS.toLocaleString()} character limit.`);
                    return;
                }
            }

            setIsSavingEdit(true);
            try {
                const mergedContents = { ...skillContentMap, ...editedContents };

                const totalBytes = Object.values(mergedContents)
                    .reduce((acc, v) => acc + new Blob([v]).size, 0);

                const updatedManifest = {
                    ...customSkill.file_manifest,
                    file_contents: mergedContents,
                };

                await updateUserCustomSkill(customSkill.id, {
                    file_manifest: updatedManifest,
                    total_size_bytes: totalBytes,
                    name: editName,
                    description: editDesc,
                    category: editCategory
                });

                await refetchCustomSkills();
                setEditedContents({});
                setIsEditingMeta(false);
                toast('Skill saved successfully.', { type: 'success' });
            } catch (err) {
                console.error('[SkillDetail] Save failed:', err);
                toastError('Failed to save file changes. Please try again.');
            } finally {
                setIsSavingEdit(false);
            }
        }
    }, [customSkill, skillContentMap, editedContents, isEditDirty, editName, editDesc, editCategory, refetchCustomSkills, toast, toastError, isCustom]);

    const handleDiscardEdits = useCallback(() => {
        setEditedContents({});
        setIsEditingMeta(false);
        setEditName(customSkill?.name || platformSkill?.display_name || '');
        setEditDesc(parsedDescription || '');
        setEditCategory(customSkill?.category || platformSkill?.category || 'General');
    }, [customSkill, platformSkill, parsedDescription]);

    // ── Actions ───────────────────────────────────────────────────
    const handleDownloadSkill = () => {
        const skillName = customSkill?.name || platformSkill?.display_name || 'Export';
        if (!skillContentMap) return;
        const skillData = {
            name: skillName,
            description: parsedDescription,
            files: skillContentMap
        };
        const blob = new Blob([JSON.stringify(skillData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${skillName.replace(/\s+/g, '_')}_export.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleDeleteSkill = async () => {
        if (!customSkill || !window.confirm('Are you sure you want to delete this custom skill? This action cannot be undone.')) return;
        setIsDeleting(true);
        try {
            await deleteUserCustomSkill(customSkill.id);
            toast('Skill deleted successfully', { type: 'success' });
            navigate('/dashboard/skills');
        } catch (err) {
            console.error(err);
            toastError('Failed to delete skill');
            setIsDeleting(false);
        }
    };

    const handleSummarizeSkill = async () => {
        const skillName = customSkill?.name || platformSkill?.display_name || 'Skill';
        if (!skillContentMap) return;

        setIsSummarizing(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) throw new Error('Not authenticated');

            const response = await fetch('/api/dashboard_agent/summarize-skill', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session.access_token}`
                },
                body: JSON.stringify({
                    name: skillName,
                    description: parsedDescription || 'None',
                    files: skillContentMap
                })
            });

            if (!response.ok) {
                let errText = await response.text().catch(() => '');
                throw new Error(`API Error ${response.status}: ${errText.substring(0, 100)}`);
            }

            const data = await response.json();

            if (data.summary) {
                setAiSummary(data.summary);
            } else if (data.description) {
                setAiSummary(data.description);
            }

            toast('AI Summary generated successfully! Review below.', { type: 'success' });
        } catch (err: any) {
            console.error('[SkillDetail] Summarize failed:', err);
            toastError(err.message || 'Error generating summary');
        } finally {
            setIsSummarizing(false);
        }
    };

    // ── Loading & 404 ─────────────────────────────────────────────
    if (isLoading || isResolving || !isInitialized) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <CrystalLoader size={80} />
            </div>
        );
    }

    if (!platformSkill && !customSkill) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
                <AlertTriangle className="w-12 h-12 text-neutral-500 mb-4" />
                <h2 className="text-xl font-bold font-orbitron text-neutral-200">Skill Not Found</h2>
                <p className="text-sm text-neutral-500 mt-2 mb-6">The skill you're looking for doesn't exist or was removed.</p>
                <Button variant="secondary" onClick={() => navigate('/dashboard/skills')}>
                    Back to Skills
                </Button>
            </div>
        );
    }

    // ── Rendering Data ────────────────────────────────────────────
    const displayName = platformSkill?.display_name || customSkill?.name || 'Unknown Skill';
    const category = platformSkill?.category || customSkill?.category || 'Custom';
    const isActive = isCustom
        ? activeSkillSlugs.has(customSkill?.id || '')
        : activeSkillSlugs.has(platformSkill?.skill_slug || '');

    // Extract readable description — now description is a plain text column
    const description = (() => {
        if (platformSkill?.description) {
            return platformSkill.description;
        }
        return parsedDescription || 'No description available.';
    })();

    const iconName = platformSkill?.ui_metadata?.icon || CATEGORY_DEFAULTS[category]?.icon || 'FolderOpen';
    const colorName = platformSkill?.ui_metadata?.color || CATEGORY_DEFAULTS[category]?.color || 'neutral';
    const colors = COLOR_MAP[colorName] || COLOR_MAP.neutral;
    const IconComponent = ICON_MAP[iconName] || Sparkles;

    return (
        <div className="w-full pb-32 px-4 sm:px-6 lg:px-8" dir="ltr">
            <div className="max-w-[1500px] mx-auto pt-6">

                {/* ── Top Navigation ── */}
                <button
                    onClick={() => navigate('/dashboard/skills')}
                    className="flex items-center gap-2 text-xs font-medium text-neutral-500 hover:text-neutral-300 transition-colors mb-8"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Skills
                </button>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-8"
                >
                    {/* Main Content Column */}
                    <div className="lg:col-span-8 xl:col-span-9 space-y-8">
                        {/* Header Block */}
                        <div className="flex items-start gap-5">
                            <div className={cn(
                                'flex-shrink-0 flex items-center justify-center w-16 h-16 rounded-2xl',
                                colors.badge,
                            )}>
                                <IconComponent className="w-8 h-8" />
                            </div>
                            <div className="flex-1 min-w-0">
                                {(isCustom) && isEditingMeta ? (
                                    <input
                                        type="text"
                                        maxLength={100}
                                        value={editName}
                                        onChange={(e) => setEditName(e.target.value)}
                                        className="text-2xl font-bold font-orbitron text-neutral-100 bg-black/40 border border-white/[0.1] rounded-md px-3 py-1 outline-none focus:border-emerald-500/50 transition-colors w-full"
                                    />
                                ) : (
                                    <h1 className="text-2xl font-bold font-orbitron text-neutral-100 tracking-wide">
                                        {displayName}
                                    </h1>
                                )}
                                <div className="flex flex-wrap items-center gap-2 mt-4">
                                    {(isCustom) && isEditingMeta ? (
                                        <>
                                            <input
                                                type="text"
                                                maxLength={50}
                                                value={editCategory}
                                                onChange={e => setEditCategory(e.target.value)}
                                                placeholder="Category"
                                                className="bg-black/40 border border-white/[0.1] rounded-md px-3 py-1.5 text-xs text-neutral-200 outline-none focus:border-emerald-500/50 transition-colors w-[150px]"
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <Badge variant="default" className="text-xs">
                                                {category}
                                            </Badge>
                                        </>
                                    )}
                                    {isCustom && (
                                        <Badge variant="success" className="text-xs flex items-center gap-1 bg-emerald-500/10 text-emerald-400">
                                            <Code2 className="w-3 h-3" /> User Uploaded
                                        </Badge>
                                    )}
                                    {platformSkill?.requires_plan && platformSkill.requires_plan !== 'Starter' && (
                                        <Badge variant="purple" className="text-xs">
                                            {platformSkill.requires_plan}+
                                        </Badge>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Description */}
                        <section className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6 relative">
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-sm font-semibold font-orbitron text-neutral-200">About this Skill</h2>
                                {(isCustom) && (
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => setIsEditingMeta(!isEditingMeta)}
                                            className={cn(
                                                "text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors",
                                                isEditingMeta
                                                    ? "bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                                                    : "bg-white/[0.04] text-neutral-400 hover:bg-white/[0.08] hover:text-neutral-200"
                                            )}
                                        >
                                            {isEditingMeta ? <Eye className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                                            {isEditingMeta ? 'Preview Metadata' : 'Edit Metadata'}
                                        </button>
                                    </div>
                                )}
                            </div>
                            {(isCustom) && isEditingMeta ? (
                                <textarea
                                    className="text-sm text-neutral-300 leading-relaxed bg-black/40 border border-white/[0.1] rounded-lg px-4 py-3 outline-none w-full min-h-[100px] mt-2 resize-y focus:border-emerald-500/50 transition-colors"
                                    value={editDesc}
                                    maxLength={1500}
                                    onChange={e => setEditDesc(e.target.value)}
                                    placeholder="Enter a brief description for this skill..."
                                />
                            ) : (
                                <p className="text-sm text-neutral-300 leading-relaxed whitespace-pre-wrap">
                                    {description}
                                </p>
                            )}
                        </section>

                        {/* AI Summary Block */}
                        {(isCustom) && (
                            <section className="bg-gradient-to-br from-emerald-500/5 to-emerald-900/10 border border-emerald-500/10 rounded-2xl p-6 relative overflow-hidden">
                                {/* subtle background decoration */}
                                <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                                    <Wand2 className="w-24 h-24 text-emerald-400" />
                                </div>
                                <div className="flex items-center justify-between mb-4 relative z-10">
                                    <h2 className="text-sm font-semibold font-orbitron text-emerald-300 flex items-center gap-2">
                                        <Sparkles className="w-4 h-4" />
                                        AI Skill Analysis
                                    </h2>
                                    <button
                                        onClick={handleSummarizeSkill}
                                        disabled={isSummarizing}
                                        className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 transition-colors disabled:opacity-50 border border-emerald-500/20 shadow-lg shadow-emerald-500/5"
                                    >
                                        {isSummarizing ? <CrystalLoader size={14} /> : <Wand2 className="w-3.5 h-3.5" />}
                                        {isSummarizing ? 'Analyzing Skill...' : 'Generate New Summary'}
                                    </button>
                                </div>

                                <div className="relative z-10">
                                    {aiSummary ? (
                                        <div className="prose prose-sm prose-invert prose-emerald max-w-none text-neutral-300 leading-relaxed marker:text-emerald-500">
                                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                {aiSummary}
                                            </ReactMarkdown>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center py-6 text-center border border-dashed border-emerald-500/20 rounded-xl bg-black/20">
                                            <Wand2 className="w-8 h-8 text-emerald-500/40 mb-3" />
                                            <h3 className="text-sm font-medium text-emerald-200/80 mb-1">No Analysis Available</h3>
                                            <p className="text-xs text-emerald-200/50 max-w-[250px]">
                                                Click the button above to have AI analyze this skill's code and generate a detailed summary.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </section>
                        )}

                        {/* Technical Architecture / File Viewer */}
                        <section className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6">
                            <div className="flex items-center justify-between mb-3">
                                <h2 className="text-sm font-semibold font-orbitron text-neutral-200 flex items-center gap-2">
                                    <Code2 className="w-4 h-4 text-neutral-500" />
                                    Skill Architecture
                                </h2>
                                {isCustom && skillContentMap && (
                                    <button
                                        onClick={() => setIsEditing(!isEditing)}
                                        className={cn(
                                            "flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-all",
                                            isEditing
                                                ? "bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                                                : "bg-white/[0.04] text-neutral-400 hover:bg-white/[0.08] hover:text-neutral-200"
                                        )}
                                    >
                                        {isEditing ? <Eye className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                                        {isEditing ? 'Preview' : 'Edit Files'}
                                    </button>
                                )}
                            </div>
                            <p className="text-xs text-neutral-500 mb-4">
                                {isCustom || isPublicPlatformSkill
                                    ? 'Browse skill files. The AI reads SKILL.md first.'
                                    : 'Internal representation of the skill behavior and instructions.'}
                            </p>

                            <ArchitectureViewer
                                isCustom={isCustom}
                                customSkill={customSkill}
                                platformSkill={platformSkill}
                                customSkillFiles={skillFiles}
                                customContentMap={skillContentMap}
                                currentFileToView={currentFileToView}
                                setActiveFile={setActiveFile}
                                isEditing={isEditing}
                                getFileContent={getFileContent}
                                onContentChange={handleContentChange}
                            />
                        </section>
                    </div>

                    {/* Sidebar Column */}
                    <div className="lg:col-span-4 xl:col-span-3 space-y-6">
                        {/* Status/Toggle block */}
                        <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6">
                            <h3 className="text-xs font-semibold font-orbitron text-neutral-500 uppercase tracking-wider mb-4">
                                Skill Status
                            </h3>

                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-2">
                                    <div className={cn(
                                        'w-2 h-2 rounded-full',
                                        isActive ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]' : 'bg-neutral-600'
                                    )} />
                                    <span className="text-sm font-medium text-neutral-300">
                                        {isActive ? 'Currently Active' : 'Inactive'}
                                    </span>
                                </div>
                            </div>

                            {(isCustom && customSkill) || (!isCustom && platformSkill) ? (
                                <div className="space-y-4">
                                    <Button
                                        variant={isActive ? 'secondary' : 'primary'}
                                        className="w-full"
                                        onClick={() => toggleSkill(isCustom ? customSkill!.id : platformSkill!.skill_slug)}
                                        disabled={isPlatformLocked || (!isCustom && isPlatformLocked)}
                                    >
                                        {isPlatformLocked && !isCustom
                                            ? `Requires ${platformSkill?.requires_plan} Plan`
                                            : isActive ? 'Disable Skill' : 'Enable Skill'}
                                    </Button>

                                    {isActive && (
                                        <div className="pt-2 border-t border-white/[0.04]">
                                            <p className="text-[10px] font-medium text-neutral-500 uppercase tracking-wider mb-2">
                                                Active Scope
                                            </p>
                                            <Select
                                                value={activeSkillSlugs.get(isCustom ? customSkill.id : platformSkill!.skill_slug) || 'all'}
                                                onChange={v => setSkillScope(isCustom ? customSkill.id : platformSkill!.skill_slug, v as any)}
                                                options={[
                                                    { value: 'all', label: 'All Agents' },
                                                    { value: 'dashboard_agent', label: 'Dashboard Agent' },
                                                    { value: 'outside_agent', label: 'Outside Agent' }
                                                ]}
                                                className="w-full text-xs shadow-none border-white/[0.06] bg-black/20"
                                            />
                                        </div>
                                    )}
                                </div>
                            ) : null}

                            <p className="text-xs text-neutral-500 mt-4">
                                {isCustom
                                    ? customSkill?.status === 'processing'
                                        ? 'This skill is currently processing its folder contents.'
                                        : customSkill?.status === 'error'
                                            ? 'There was an error parsing the skill directory.'
                                            : 'Toggle changes are saved via the banner at the bottom.'
                                    : !isActive
                                        ? 'Enabling this skill allows your deployed agents to utilize these instructions instantly.'
                                        : platformSkill?.requires_plan && platformSkill.requires_plan !== 'Starter'
                                            ? `This skill requires a ${platformSkill.requires_plan} subscription or higher.`
                                            : 'Toggle changes are saved via the banner at the bottom.'
                                }
                            </p>
                        </div>

                        {/* Metadata Block */}
                        <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6 space-y-4">
                            <h3 className="text-xs font-semibold font-orbitron text-neutral-500 uppercase tracking-wider mb-2">
                                Information
                            </h3>
                            {isCustom ? (
                                <>
                                    <MetaRow label="File ID" value={customSkill.id.split('-')[0] + '...'} />
                                    <MetaRow label="Size" value={`${(customSkill.total_size_bytes / 1024).toFixed(2)} KB`} />
                                    <MetaRow label="Files" value={`${skillFiles.length} file${skillFiles.length !== 1 ? 's' : ''}`} />
                                    <MetaRow label="Created" value={new Date(customSkill.created_at).toLocaleDateString()} />
                                    <MetaRow label="Last Edited" value={new Date(customSkill.updated_at).toLocaleDateString()} />

                                    <div className="flex items-center justify-between text-xs pt-2 mt-2 border-t border-white/[0.04]">
                                        <span className="text-neutral-500">Validation Status</span>
                                        {skillContentMap && skillContentMap['SKILL.md'] ? (
                                            <Badge variant="success" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-none font-medium px-2 py-0.5"><CheckCircle2 className="w-3 h-3 mr-1" /> Valid Skill</Badge>
                                        ) : (
                                            <Badge variant="danger" className="text-[10px] bg-red-400/10 text-red-400 border-none font-medium px-2 py-0.5"><XCircle className="w-3 h-3 mr-1" /> Missing SKILL.md</Badge>
                                        )}
                                    </div>

                                    <div className="mt-4 pt-4 border-t border-white/[0.06] flex flex-col gap-2">
                                        <Button variant="secondary" className="w-full justify-start text-xs text-neutral-400 bg-white/[0.03] hover:bg-white/[0.06] border-white/[0.05]" onClick={handleDownloadSkill}>
                                            <Download className="w-3.5 h-3.5 mr-2" />
                                            Export JSON
                                        </Button>
                                        <Button variant="ghost" className="w-full justify-start text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10" onClick={handleDeleteSkill} disabled={isDeleting}>
                                            <Trash2 className="w-3.5 h-3.5 mr-2" />
                                            {isDeleting ? 'Deleting...' : 'Delete Skill'}
                                        </Button>
                                    </div>
                                </>
                            ) : platformSkill ? (
                                <>
                                    <MetaRow label="Slug" value={platformSkill.skill_slug} />
                                    <MetaRow label="Requires" value={platformSkill.requires_plan} />
                                    {isPublicPlatformSkill && (
                                        <>
                                            <MetaRow label="Files" value={`${skillFiles.length} file${skillFiles.length !== 1 ? 's' : ''}`} />
                                            <div className="flex items-center justify-between text-xs pt-2 mt-2 border-t border-white/[0.04]">
                                                <span className="text-neutral-500">Validation Status</span>
                                                {skillContentMap && skillContentMap['SKILL.md'] ? (
                                                    <Badge variant="success" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-none font-medium px-2 py-0.5"><CheckCircle2 className="w-3 h-3 mr-1" /> Valid Skill</Badge>
                                                ) : (
                                                    <Badge variant="danger" className="text-[10px] bg-red-400/10 text-red-400 border-none font-medium px-2 py-0.5"><XCircle className="w-3 h-3 mr-1" /> Missing SKILL.md</Badge>
                                                )}
                                            </div>
                                        </>
                                    )}
                                    <MetaRow label="Released" value={new Date(platformSkill.created_at).toLocaleDateString()} />
                                    {isPublicPlatformSkill && (
                                        <div className="mt-4 pt-4 border-t border-white/[0.06] flex flex-col gap-2">
                                            <Button variant="secondary" className="w-full justify-start text-xs text-neutral-400 bg-white/[0.03] hover:bg-white/[0.06] border-white/[0.05]" onClick={handleDownloadSkill}>
                                                <Download className="w-3.5 h-3.5 mr-2" />
                                                Export JSON
                                            </Button>
                                        </div>
                                    )}
                                </>
                            ) : null}
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* ── Toggle changes banner (enable/disable skill) ── */}
            <UnsavedChangesBanner
                isOpen={isDirty}
                isSaving={isSaving}
                onSave={saveChanges}
                onReset={discardChanges}
            />

            {/* ── File edit banner (separate from toggle banner) ── */}
            <UnsavedChangesBanner
                isOpen={isEditDirty && !isDirty}
                isSaving={isSavingEdit}
                onSave={handleSaveEdits}
                onReset={handleDiscardEdits}
            />
        </div>
    );
}

// ─── MetaRow helper ───────────────────────────────────────────────────────────

function MetaRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between text-xs pb-3 border-b border-white/[0.04] last:border-0 last:pb-0">
            <span className="text-neutral-500">{label}</span>
            <span className="text-neutral-300 font-medium">{value}</span>
        </div>
    );
}
