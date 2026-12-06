/**
 * ProtocolsPagination.tsx
 * Clean pagination controls for protocols
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../../../../utils/cn';

interface ProtocolsPaginationProps {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
}

export function ProtocolsPagination({ currentPage, totalPages, onPageChange }: ProtocolsPaginationProps) {
    if (totalPages <= 1) return null;

    const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

    // Show max 7 page buttons
    let visiblePages = pages;
    if (totalPages > 7) {
        if (currentPage <= 4) {
            visiblePages = [...pages.slice(0, 5), -1, totalPages];
        } else if (currentPage >= totalPages - 3) {
            visiblePages = [1, -1, ...pages.slice(totalPages - 5)];
        } else {
            visiblePages = [1, -1, currentPage - 1, currentPage, currentPage + 1, -1, totalPages];
        }
    }

    return (
        <div className="flex items-center justify-center gap-2 mt-8">
            {/* Previous */}
            <button
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1}
                aria-label="Previous Page"
                className={cn(
                    'p-2 rounded-lg border transition-all duration-150',
                    currentPage === 1
                        ? 'border-white/[0.04] bg-white/[0.02] text-neutral-600 cursor-not-allowed'
                        : 'border-white/[0.06] bg-white/[0.02] text-neutral-300 hover:bg-white/[0.04] hover:border-white/[0.10]',
                )}
            >
                <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Page numbers */}
            {visiblePages.map((page, idx) => {
                if (page === -1) {
                    return (
                        <span key={`ellipsis-${idx}`} className="px-2 text-neutral-600">
                            ...
                        </span>
                    );
                }

                return (
                    <button
                        key={page}
                        onClick={() => onPageChange(page)}
                        aria-label={`Page ${page}`}
                        aria-current={page === currentPage ? 'page' : undefined}
                        className={cn(
                            'min-w-[36px] h-9 px-3 rounded-lg border text-sm font-medium transition-all duration-150',
                            page === currentPage
                                ? 'border-white/[0.12] bg-white/[0.08] text-white'
                                : 'border-white/[0.06] bg-white/[0.02] text-neutral-400 hover:bg-white/[0.04] hover:border-white/[0.10]',
                        )}
                    >
                        {page}
                    </button>
                );
            })}

            {/* Next */}
            <button
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                aria-label="Next Page"
                className={cn(
                    'p-2 rounded-lg border transition-all duration-150',
                    currentPage === totalPages
                        ? 'border-white/[0.04] bg-white/[0.02] text-neutral-600 cursor-not-allowed'
                        : 'border-white/[0.06] bg-white/[0.02] text-neutral-300 hover:bg-white/[0.04] hover:border-white/[0.10]',
                )}
            >
                <ChevronRight className="w-4 h-4" />
            </button>
        </div>
    );
}
