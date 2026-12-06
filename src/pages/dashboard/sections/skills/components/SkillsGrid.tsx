import { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SkillCard } from './SkillCard';
import { EmptySkills } from './EmptySkills';
import type { AgentSkill, CategoryFilter } from '../types';

interface SkillsGridProps {
    skills: AgentSkill[];
    activeCategory: CategoryFilter;
    activeSkillSlugs: Map<string, 'all' | 'dashboard_agent' | 'outside_agent'>;
    onToggle: (slug: string, scope?: 'all' | 'dashboard_agent' | 'outside_agent') => void;
    onClickSkill?: (skill: AgentSkill) => void;
    planName?: string;
}

const ITEMS_PER_PAGE = 12;

export function SkillsGrid({
    skills,
    activeCategory,
    activeSkillSlugs,
    onToggle,
    onClickSkill,
    planName,
}: SkillsGridProps) {
    const [currentPage, setCurrentPage] = useState(1);
    const [direction, setDirection] = useState(1);

    const handlePageChange = (newPage: number) => {
        if (newPage === currentPage) return;
        setDirection(newPage > currentPage ? 1 : -1);
        setCurrentPage(newPage);
    };

    // Reset pagination when category changes
    useEffect(() => {
        setCurrentPage(1);
        setDirection(1);
    }, [activeCategory]);

    const filtered = useMemo(() => {
        if (activeCategory === 'All') return skills;
        return skills.filter((s) => s.category === activeCategory);
    }, [skills, activeCategory]);

    // Pagination logic
    const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
    const paginatedSkills = useMemo(() => {
        const start = (currentPage - 1) * ITEMS_PER_PAGE;
        return filtered.slice(start, start + ITEMS_PER_PAGE);
    }, [filtered, currentPage]);

    if (filtered.length === 0) {
        return <EmptySkills category={activeCategory} />;
    }

    return (
        <div className="flex flex-col gap-6">
            {/* Wrapper with overflow hidden to prevent horizontal scrollbars during swipe */}
            <div className="overflow-hidden w-full min-h-[400px]">
                <AnimatePresence mode="wait" custom={direction}>
                    <motion.div
                        key={currentPage + activeCategory}
                        custom={direction}
                        variants={{
                            enter: (d: number) => ({
                                opacity: 0,
                                x: d > 0 ? 60 : -60,
                            }),
                            center: {
                                opacity: 1,
                                x: 0,
                            },
                            exit: (d: number) => ({
                                opacity: 0,
                                x: d > 0 ? -60 : 60,
                            }),
                        }}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{ duration: 0.25, ease: 'easeOut' }}
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 w-full"
                    >
                        {paginatedSkills.map((skill) => (
                            <SkillCard
                                key={skill.skill_slug}
                                skill={skill}
                                isEnabled={activeSkillSlugs.has(skill.skill_slug)}
                                activeScope={activeSkillSlugs.get(skill.skill_slug)}
                                onToggle={(slug, scope) => onToggle(slug, scope || 'all')}
                                onClick={onClickSkill}
                                planName={planName}
                            />
                        ))}
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-4">
                    <button
                        onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="p-1.5 rounded-lg border border-white/5 bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>

                    <div className="flex items-center gap-1 mx-2">
                        {Array.from({ length: totalPages }).map((_, i) => (
                            <button
                                key={i}
                                onClick={() => handlePageChange(i + 1)}
                                className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-semibold transition-all ${currentPage === i + 1
                                    ? "bg-[#c5f04a] text-black shadow-[0_0_12px_rgba(197,240,74,0.3)]"
                                    : "text-neutral-500 hover:text-white hover:bg-white/5"
                                    }`}
                            >
                                {i + 1}
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="p-1.5 rounded-lg border border-white/5 bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        <ChevronRight className="w-4 h-4" />
                    </button>
                </div>
            )}
        </div>
    );
}
