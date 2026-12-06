/**
 * Skills Section — index.tsx
 * Main layout for /dashboard/skills.
 * Toggle between Library (public) and Custom (user uploaded) skills.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Brain, AlertCircle } from 'lucide-react';
import { NoPagesState } from '../ai-settings/components/NoPagesState';
import { usePage } from '../../../../global/contexts/PageContext';
import CrystalLoader from '../../../../global/components/ui/CrystalLoader';
import { useSkills } from './hooks/useSkills';
import { CategoryTabs } from './components/CategoryTabs';
import { SkillsGrid } from './components/SkillsGrid';
import { CustomSkillsSection } from './components/CustomSkillsSection';
import { usePlanLimits } from '../../../../services/billing/hooks/usePlanLimits';
import { UnsavedChangesBanner } from '../../../../global/UnsavedChangesBanner';
import { ViewToggle, type SkillView } from './components/ViewToggle';
import type { CategoryFilter } from './types';

const SkillsLayout = () => {
    const { pages, isLoading: pagesLoading } = usePage();
    const { planName } = usePlanLimits();
    const navigate = useNavigate();

    const [activeCategory, setActiveCategory] = useState<CategoryFilter>('All');
    const [activeView, setActiveView] = useState<SkillView>('library');

    const {
        platformSkills,
        customSkills,
        activeSkillSlugs,
        isLoading,
        isSaving,
        isDirty,
        error,
        toggleSkill,
        saveChanges,
        discardChanges,
        refetchCustomSkills,
    } = useSkills();

    // ── Page gate ─────────────────────────────────────────────────
    if (pagesLoading && pages.length === 0) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <CrystalLoader size={100} />
            </div>
        );
    }

    if (pages.length === 0) {
        return (
            <div className="flex-1 flex flex-col h-full min-h-[calc(100vh-120px)] w-full max-w-5xl mx-auto pt-6 px-4 pb-8">
                <NoPagesState />
            </div>
        );
    }

    return (
        <div className="w-full pb-32 px-4 sm:px-6 lg:px-8" dir="ltr">
            <div className="max-w-[1400px] mx-auto">

                {/* ── Page Header ────────────────────────────────── */}
                <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-6">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-white/[0.06] rounded-xl">
                            <Brain className="w-5 h-5 text-neutral-300" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-neutral-100 tracking-tight font-orbitron">
                                Agent Skills
                            </h1>
                            <p className="text-xs text-neutral-500 mt-0.5">
                                Enable behavioral skills to shape how your AI responds.
                            </p>
                        </div>
                    </div>

                    {/* View toggle: Library / Custom */}
                    <ViewToggle
                        active={activeView}
                        onChange={setActiveView}
                        customCount={customSkills.length}
                    />
                </div>

                {/* Active count pill */}
                {activeSkillSlugs.size > 0 && (
                    <div className="mb-5">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/[0.06] text-neutral-400 border border-white/[0.06]">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                            {activeSkillSlugs.size} skill{activeSkillSlugs.size !== 1 ? 's' : ''} active
                        </span>
                    </div>
                )}

                {/* ── Error state ─────────────────────────────────── */}
                {error && (
                    <div className="flex items-center gap-2 text-xs text-red-400 mb-6 px-3 py-2.5 rounded-xl border border-red-400/20 bg-red-400/5">
                        <AlertCircle className="w-4 h-4 flex-shrink-0" />
                        {error}
                    </div>
                )}

                {/* ── Loading State ────────────────────────────────── */}
                {isLoading ? (
                    <div className="flex items-center justify-center py-24">
                        <CrystalLoader size={80} />
                    </div>
                ) : activeView === 'library' ? (
                    /* ── Library View (Platform Skills) ───────────── */
                    <div className="space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <h2 className="text-sm font-semibold text-neutral-200 font-orbitron">Vyxel Skills Library</h2>
                                <p className="text-xs text-neutral-600 mt-0.5">{platformSkills.length} skills available</p>
                            </div>
                            <CategoryTabs
                                active={activeCategory}
                                onChange={setActiveCategory}
                                skills={platformSkills}
                            />
                        </div>

                        <SkillsGrid
                            skills={platformSkills}
                            activeCategory={activeCategory}
                            activeSkillSlugs={activeSkillSlugs}
                            onToggle={toggleSkill}
                            onClickSkill={(s) => navigate(`/dashboard/skills/${s.skill_slug}`)}
                            planName={planName}
                        />
                    </div>
                ) : (
                    /* ── Custom View (User Uploaded) ──────────────── */
                    <CustomSkillsSection
                        customSkills={customSkills}
                        onRefresh={refetchCustomSkills}
                        onClickSkill={(s) => navigate(`/dashboard/skills/${s.id}`)}
                    />
                )}
            </div>

            {/* ── Unsaved Banner ───────────────────────────────────── */}
            <UnsavedChangesBanner
                isOpen={isDirty}
                isSaving={isSaving}
                onSave={saveChanges}
                onReset={discardChanges}
            />
        </div>
    );
};

export default SkillsLayout;
