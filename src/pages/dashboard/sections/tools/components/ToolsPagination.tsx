/**
 * ToolsPagination.tsx
 * Skills-style pagination with green accent and chevron nav
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ToolsPaginationProps {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number, direction: number) => void;
}

export function ToolsPagination({ currentPage, totalPages, onPageChange }: ToolsPaginationProps) {
    if (totalPages <= 1) return null;

    const handlePrev = () => {
        if (currentPage > 1) onPageChange(currentPage - 1, -1);
    };

    const handleNext = () => {
        if (currentPage < totalPages) onPageChange(currentPage + 1, 1);
    };

    const handlePage = (page: number) => {
        if (page === currentPage) return;
        onPageChange(page, page > currentPage ? 1 : -1);
    };

    return (
        <div className="flex items-center justify-center gap-2 mt-4">
            <button
                onClick={handlePrev}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-white/5 bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
                <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1 mx-2">
                {Array.from({ length: totalPages }).map((_, i) => (
                    <button
                        key={i}
                        onClick={() => handlePage(i + 1)}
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
                onClick={handleNext}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-white/5 bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
                <ChevronRight className="w-4 h-4" />
            </button>
        </div>
    );
}
